import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildBasCatalog,
  type BasCatalog,
  type BasCatalogItemSeed,
  type BasCatalogQuestionSeed,
  type BasCatalogSourceSeed
} from "./catalog.ts";
import { readAllRows } from "./pagination.ts";

type PracticeItemRow = {
  item_id: string;
  display_number: string | null;
  display_title: string | null;
  first_seen_date: string | null;
  is_active: boolean | null;
};

type PracticeSourceRow = {
  source_id: string;
  item_id: string;
  source_set_id: string | null;
  is_canonical: boolean | null;
};

type QuestionSetRow = {
  set_id: string;
  set_title: string | null;
};

type QuestionRow = {
  question_id: string;
  set_id: string | null;
  question_order: number | null;
  prompt: string | null;
  final_sentence: string | null;
  sentence_template: string | null;
  grammar_tags_text: string | null;
};

export type BasCatalogContext = {
  catalog: BasCatalog;
  loadedAt: number;
};

type BasCatalogCore = {
  catalog: BasCatalog;
  itemRows: PracticeItemRow[];
  sourceRows: PracticeSourceRow[];
  setTitleBySetId: Map<string, string>;
};

const CATALOG_TTL_MS = 60_000;

type CatalogCacheStore = {
  core: { value: BasCatalogCore; expiresAt: number } | null;
  coreInFlight: Promise<BasCatalogCore> | null;
  catalog: { value: BasCatalogContext; expiresAt: number } | null;
  catalogInFlight: Promise<BasCatalogContext> | null;
};

/**
 * Next compiles each route into its own module bundle. A module-level cache is
 * therefore not shared by the ranking and search routes in one server process.
 * globalThis keeps this short-lived catalogue metadata shared; statistics are
 * never cached here.
 */
const globalCacheHost = globalThis as unknown as {
  __tpsAdminStatisticsBasCatalogCacheV3?: CatalogCacheStore;
};
const store: CatalogCacheStore = globalCacheHost.__tpsAdminStatisticsBasCatalogCacheV3 ?? {
  core: null,
  coreInFlight: null,
  catalog: null,
  catalogInFlight: null
};
globalCacheHost.__tpsAdminStatisticsBasCatalogCacheV3 = store;

export async function loadBasCatalogCore(db: SupabaseClient): Promise<BasCatalogCore> {
  if (store.core && store.core.expiresAt > Date.now()) return store.core.value;
  if (store.coreInFlight) return store.coreInFlight;
  store.coreInFlight = buildCore(db)
    .then((value) => {
      store.core = { value, expiresAt: Date.now() + CATALOG_TTL_MS };
      return value;
    })
    .finally(() => {
      store.coreInFlight = null;
    });
  return store.coreInFlight;
}

export async function loadBasCatalogContext(db: SupabaseClient): Promise<BasCatalogContext> {
  if (store.catalog && store.catalog.expiresAt > Date.now()) return store.catalog.value;
  if (store.catalogInFlight) return store.catalogInFlight;
  store.catalogInFlight = buildContext(db)
    .then((value) => {
      store.catalog = { value, expiresAt: Date.now() + CATALOG_TTL_MS };
      return value;
    })
    .finally(() => {
      store.catalogInFlight = null;
    });
  return store.catalogInFlight;
}

async function buildCore(db: SupabaseClient): Promise<BasCatalogCore> {
  const [itemResult, sourceResult, setResult] = await Promise.all([
    readAllRows<PracticeItemRow>((from, to) =>
      db
        .from("practice_items")
        .select("item_id,display_number,display_title,first_seen_date,is_active")
        .eq("task_type", "build_sentence")
        .range(from, to)
    ),
    readAllRows<PracticeSourceRow>((from, to) =>
      db
        .from("practice_item_sources")
        .select("source_id,item_id,source_set_id,is_canonical")
        .eq("task_type", "build_sentence")
        .range(from, to)
    ),
    readAllRows<QuestionSetRow>((from, to) =>
      db
        .from("question_sets")
        .select("set_id,set_title")
        .range(from, to)
    )
  ]);
  assertRead(itemResult.error, "practice_items");
  assertRead(sourceResult.error, "practice_item_sources");
  assertRead(setResult.error, "question_sets");

  const itemRows = itemResult.data ?? [];
  const sourceRows = sourceResult.data ?? [];
  const setTitleBySetId = new Map<string, string>();
  for (const row of setResult.data ?? []) {
    if (row.set_title) setTitleBySetId.set(row.set_id, row.set_title);
  }

  const catalog = buildBasCatalog({
    items: itemRows.map(toItemSeed),
    sources: sourceRows.map(toSourceSeed),
    questions: [],
    setTitles: setTitleBySetId
  });

  return { catalog, itemRows, sourceRows, setTitleBySetId };
}

async function buildContext(db: SupabaseClient): Promise<BasCatalogContext> {
  const core = await loadBasCatalogCore(db);
  const questionResult = await readAllRows<QuestionRow>((from, to) =>
    db
      .from("questions")
      .select("question_id,set_id,question_order,prompt,final_sentence,sentence_template,grammar_tags_text")
      .range(from, to)
  );
  assertRead(questionResult.error, "questions");

  const knownSetIds = new Set(
    core.sourceRows
      .map((row) => row.source_set_id)
      .filter((value): value is string => Boolean(value))
  );
  const relevantQuestions = (questionResult.data ?? []).filter((row) =>
    knownSetIds.has(row.set_id ?? "")
  );

  const catalog = buildBasCatalog({
    items: core.itemRows.map(toItemSeed),
    sources: core.sourceRows.map(toSourceSeed),
    questions: relevantQuestions.map((row) => ({
      questionId: row.question_id,
      setId: row.set_id,
      questionOrder: row.question_order,
      prompt: row.prompt ?? "",
      finalSentence: row.final_sentence ?? "",
      sentenceTemplate: row.sentence_template ?? "",
      grammarTags: row.grammar_tags_text ?? ""
    })),
    setTitles: core.setTitleBySetId
  });

  return { catalog, loadedAt: Date.now() };
}

function toItemSeed(row: PracticeItemRow): BasCatalogItemSeed {
  return {
    itemId: String(row.item_id),
    displayNumber: row.display_number,
    displayTitle: row.display_title,
    firstSeenDate: row.first_seen_date,
    isActive: Boolean(row.is_active)
  };
}

function toSourceSeed(row: PracticeSourceRow): BasCatalogSourceSeed {
  return {
    itemId: String(row.item_id),
    sourceSetId: row.source_set_id,
    isCanonical: Boolean(row.is_canonical)
  };
}

function assertRead(error: { message: string } | null, table: string) {
  if (error) throw new Error(`${table}: ${error.message}`);
}
