import type { SupabaseClient } from "@supabase/supabase-js";
import {
  loadReadingFullSetPickerCatalog,
  loadReadingFullSetPickerCatalogByIds
} from "../reading/fullSets.server.ts";
import { RDL_MATERIAL_TYPE_INSTRUCTIONS } from "../reading/materialTypes.ts";
import { readAllRows } from "./pagination.ts";
import {
  buildReadingCatalog,
  type ReadingCatalog,
  type ReadingCatalogItemSeed
} from "./readingCatalog.ts";

type LogicalItemRow = {
  logical_item_id: string;
  module: string;
  title: string | null;
  first_seen_date: string;
  first_seen_source_label: string;
  first_seen_source_order: number;
  catalog_category: string | null;
  is_active: boolean;
  question_count: number;
  scored_item_count: number;
};

type RdlQuestionRow = {
  logical_item_id: string;
  material_id: string;
};

type MaterialRow = {
  material_id: string;
  material_type: string;
  instruction: string | null;
};

export type ReadingFullSetCatalogEntry = {
  fullSetId: string;
  title: string;
  occurrenceDate: string | null;
  sourceLabel: string | null;
};

export type ReadingCatalogIdentityEntry = {
  logical_item_id: string;
  first_seen_date: string;
  first_seen_source_label: string;
  first_seen_source_order: number;
};

const CATALOG_TTL_MS = 60_000;
const FULL_SET_TTL_MS = 60_000;

type Expiring<T> = { value: T; expiresAt: number };

type ReadingModule = "ctw" | "rdl" | "rap";

type ReadingCatalogCacheStore = {
  catalog: Expiring<ReadingCatalog> | null;
  catalogInFlight: Promise<ReadingCatalog> | null;
  fullSets: Expiring<ReadingFullSetCatalogEntry[]> | null;
  fullSetsInFlight: Promise<ReadingFullSetCatalogEntry[]> | null;
  moduleIdentities: Partial<
    Record<ReadingModule, Expiring<ReadingCatalogIdentityEntry[]>>
  >;
  moduleIdentitiesInFlight: Partial<
    Record<ReadingModule, Promise<ReadingCatalogIdentityEntry[]>>
  >;
};

/**
 * Directory metadata is shared by every Reading tab and API route. It contains
 * no attempt history and no material content. The Full Set cache holds only
 * valid Full Set ids, titles and dates. TTL expiry is the only invalidation
 * mechanism; statistics and search results are never cached.
 */
const globalCacheHost = globalThis as unknown as {
  __tpsAdminStatisticsReadingCatalogCacheV2?: ReadingCatalogCacheStore;
};
const store: ReadingCatalogCacheStore =
  globalCacheHost.__tpsAdminStatisticsReadingCatalogCacheV2 ?? {
    catalog: null,
    catalogInFlight: null,
    fullSets: null,
    fullSetsInFlight: null,
    moduleIdentities: {},
    moduleIdentitiesInFlight: {}
  };
globalCacheHost.__tpsAdminStatisticsReadingCatalogCacheV2 = store;

export async function loadReadingCatalog(db: SupabaseClient): Promise<ReadingCatalog> {
  if (store.catalog && store.catalog.expiresAt > Date.now()) return store.catalog.value;
  if (store.catalogInFlight) return store.catalogInFlight;
  store.catalogInFlight = buildCatalog(db)
    .then((value) => {
      store.catalog = { value, expiresAt: Date.now() + CATALOG_TTL_MS };
      return value;
    })
    .finally(() => {
      store.catalogInFlight = null;
    });
  return store.catalogInFlight;
}

/**
 * The valid Full Set catalogue, built from the same occurrence validation the
 * student catalogue uses. The cache holds only ids, titles and dates (a few
 * tens of KB), never attempts, questions or assets.
 */
export async function loadReadingFullSetCatalog(
  db: SupabaseClient
): Promise<ReadingFullSetCatalogEntry[]> {
  if (store.fullSets && store.fullSets.expiresAt > Date.now()) return store.fullSets.value;
  if (store.fullSetsInFlight) return store.fullSetsInFlight;
  store.fullSetsInFlight = loadReadingFullSetPickerCatalog(db)
    .then((items) => {
      const value = items.map((item) => ({
        fullSetId: item.fullSetId,
        title: item.title,
        occurrenceDate: item.occurrenceDate,
        sourceLabel: item.sourceLabel
      }));
      store.fullSets = { value, expiresAt: Date.now() + FULL_SET_TTL_MS };
      return value;
    })
    .finally(() => {
      store.fullSetsInFlight = null;
    });
  return store.fullSetsInFlight;
}

/**
 * Per-module identity rows used only to derive a display number on a detail
 * page. This is a small subset of the full catalogue and follows the same 60s
 * TTL / in-flight dedupe, so a detail page never has to load every module.
 */
export async function loadReadingModuleIdentities(
  db: SupabaseClient,
  module: ReadingModule
): Promise<ReadingCatalogIdentityEntry[]> {
  const cached = store.moduleIdentities?.[module];
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const inFlight = store.moduleIdentitiesInFlight?.[module];
  if (inFlight) return inFlight;
  const promise = readAllRows<ReadingCatalogIdentityEntry>((from, to) =>
    db
      .from("reading_logical_items")
      .select("logical_item_id,first_seen_date,first_seen_source_label,first_seen_source_order")
      .eq("module", module)
      .order("logical_item_id", { ascending: true })
      .range(from, to)
  )
    .then((result) => {
      if (result.error) {
        throw new Error(`reading_logical_items: ${result.error.message}`);
      }
      const value = result.data ?? [];
      store.moduleIdentities ??= {};
      store.moduleIdentities[module] = {
        value,
        expiresAt: Date.now() + CATALOG_TTL_MS
      };
      return value;
    })
    .finally(() => {
      if (store.moduleIdentitiesInFlight) {
        delete store.moduleIdentitiesInFlight[module];
      }
    });
  store.moduleIdentitiesInFlight ??= {};
  store.moduleIdentitiesInFlight[module] = promise;
  return promise;
}

/**
 * Targeted Full Set validation for paged history. Only the requested ids'
 * occurrence dates are read; the full catalogue cache is not touched.
 */
export async function loadReadingFullSetCatalogByIds(
  db: SupabaseClient,
  fullSetIds: string[]
): Promise<ReadingFullSetCatalogEntry[]> {
  const items = await loadReadingFullSetPickerCatalogByIds(db, fullSetIds);
  return items.map((item) => ({
    fullSetId: item.fullSetId,
    title: item.title,
    occurrenceDate: item.occurrenceDate,
    sourceLabel: item.sourceLabel
  }));
}

async function buildCatalog(db: SupabaseClient): Promise<ReadingCatalog> {
  const [itemResult, rdlQuestionResult, materialResult] = await Promise.all([
    readAllRows<LogicalItemRow>((from, to) =>
      db
        .from("reading_logical_items")
        .select("logical_item_id,module,title,first_seen_date,first_seen_source_label,first_seen_source_order,catalog_category,is_active,question_count,scored_item_count")
        .order("logical_item_id", { ascending: true })
        .range(from, to)
    ),
    readAllRows<RdlQuestionRow>((from, to) =>
      db
        .from("reading_questions")
        .select("logical_item_id,material_id")
        .eq("module", "rdl")
        .order("logical_item_id", { ascending: true })
        .order("material_id", { ascending: true })
        .range(from, to)
    ),
    readAllRows<MaterialRow>((from, to) =>
      db
        .from("reading_materials")
        .select("material_id,material_type,instruction")
        .order("material_id", { ascending: true })
        .range(from, to)
    )
  ]);

  assertRead(itemResult.error, "reading_logical_items");
  assertRead(rdlQuestionResult.error, "reading_questions");
  assertRead(materialResult.error, "reading_materials");

  const materialById = new Map(
    (materialResult.data ?? []).map((row) => [row.material_id, row])
  );
  const materialByItem = new Map<string, MaterialRow>();
  for (const row of rdlQuestionResult.data ?? []) {
    if (!row.material_id) continue;
    const existing = materialByItem.get(row.logical_item_id);
    if (!existing || row.material_id < existing.material_id) {
      const material = materialById.get(row.material_id);
      if (material) materialByItem.set(row.logical_item_id, material);
    }
  }

  const seeds: ReadingCatalogItemSeed[] = [];
  for (const row of itemResult.data ?? []) {
    if (row.module !== "ctw" && row.module !== "rdl" && row.module !== "rap") continue;
    const material = row.module === "rdl" ? materialByItem.get(row.logical_item_id) : null;
    const materialType = material?.material_type?.trim() || null;
    const knownInstruction = materialType && Object.prototype.hasOwnProperty.call(
      RDL_MATERIAL_TYPE_INSTRUCTIONS,
      materialType
    )
      ? RDL_MATERIAL_TYPE_INSTRUCTIONS[
          materialType as keyof typeof RDL_MATERIAL_TYPE_INSTRUCTIONS
        ]
      : null;
    seeds.push({
      itemId: row.logical_item_id,
      module: row.module,
      title: row.title,
      firstSeenDate: row.first_seen_date,
      firstSeenSourceLabel: row.first_seen_source_label,
      firstSeenSourceOrder: Number(row.first_seen_source_order),
      catalogCategory: row.catalog_category,
      isActive: Boolean(row.is_active),
      questionCount: Number(row.question_count),
      scoredItemCount: Number(row.scored_item_count),
      materialType,
      materialInstruction: material?.instruction?.trim() || knownInstruction
    });
  }

  return buildReadingCatalog(seeds);
}

function assertRead(error: { message: string } | null, table: string) {
  if (error) throw new Error(`${table}: ${error.message}`);
}
