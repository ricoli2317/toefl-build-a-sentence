import type { SupabaseClient } from "@supabase/supabase-js";
import { loadBasCatalogCore } from "./basCatalog.server.ts";
import type { BasCatalog } from "./catalog.ts";
import { toCount, toFiniteNumber } from "./format.ts";
import { summarizeBasGrammarSpecialty } from "./grammar.ts";
import { roundMilliseconds } from "./query.ts";
import type {
  BasGrammarCategory,
  BasGrammarCategoryResponse,
  BasGrammarOverviewResponse,
  BasGrammarQuestionItem,
  StatisticsRange
} from "./types.ts";

export const BAS_GRAMMAR_MIN_STUDENTS = 5;
export const BAS_GRAMMAR_PAGE_SIZE = 10;

type SpecialtyRow = {
  specialty_kind: string;
  practice_count: number | string | null;
  session_practice_count: number | string | null;
  legacy_practice_count: number | string | null;
  total_elapsed_seconds: number | string | null;
};

type GrammarCategoryRpcRow = {
  category: string;
  valid_answers: number | string | null;
  correct_answers: number | string | null;
  student_count: number | string | null;
  item_count: number | string | null;
  question_count: number | string | null;
  sampled_item_count: number | string | null;
  sampled_question_count: number | string | null;
  accuracy: number | string | null;
  accuracy_rank: number | string | null;
};

type GrammarQuestionRpcRow = {
  item_id: string;
  question_identity: string;
  question_order: number | string | null;
  prompt: string | null;
  valid_answers: number | string | null;
  correct_answers: number | string | null;
  student_count: number | string | null;
  accuracy: number | string | null;
  accuracy_rank: number | string | null;
  total_count: number | string | null;
};

/**
 * The Phase 2 grammar RPCs are part of the deployed statistics data layer.
 * There is deliberately no in-memory fallback: if the RPC is unavailable, the
 * API must show an error and retry instead of silently using a different or
 * less precise statistical definition.
 */
export async function loadBasGrammarOverview(
  db: SupabaseClient,
  range: StatisticsRange
): Promise<BasGrammarOverviewResponse> {
  const totalStart = now();
  const rpcStart = now();
  const [categoryResult, specialtyResult] = await Promise.all([
    db.rpc("admin_stats_bas_grammar_categories", {
      p_from: range.from,
      p_to: range.to,
      p_include_specialty: true,
      p_min_students: BAS_GRAMMAR_MIN_STUDENTS
    }),
    db.rpc("admin_stats_specialty_summary", {
      p_from: range.from,
      p_to: range.to
    })
  ]);
  if (categoryResult.error) {
    throw new Error(`admin_stats_bas_grammar_categories: ${categoryResult.error.message}`);
  }
  if (specialtyResult.error) {
    throw new Error(`admin_stats_specialty_summary: ${specialtyResult.error.message}`);
  }

  const categories = ((categoryResult.data ?? []) as GrammarCategoryRpcRow[])
    .map(mapGrammarCategoryRpcRow);
  return {
    range,
    minStudents: BAS_GRAMMAR_MIN_STUDENTS,
    categories,
    specialty: summarizeBasGrammarSpecialty(
      (specialtyResult.data ?? []) as SpecialtyRow[]
    ),
    timing: {
      metadataMs: 0,
      rpcMs: roundMilliseconds(now() - rpcStart),
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadBasGrammarCategory(
  db: SupabaseClient,
  input: {
    range: StatisticsRange;
    category: string;
    page: number;
  }
): Promise<BasGrammarCategoryResponse | null> {
  const totalStart = now();
  const categoryName = input.category.trim();
  if (!categoryName) return null;

  let metadataMs = 0;
  let categoryRpcMs = 0;
  let questionRpcMs = 0;
  const includeCategorySummary = input.page <= 1;
  const coreStart = now();
  const corePromise = loadBasCatalogCore(db).then((core) => {
    metadataMs = roundMilliseconds(now() - coreStart);
    return core;
  });
  const categoryStart = now();
  const categoryPromise = includeCategorySummary
    ? db.rpc("admin_stats_bas_grammar_categories", {
        p_from: input.range.from,
        p_to: input.range.to,
        p_include_specialty: true,
        p_min_students: BAS_GRAMMAR_MIN_STUDENTS
      }).then((result) => {
        categoryRpcMs = roundMilliseconds(now() - categoryStart);
        return result;
      })
    : Promise.resolve({ data: [], error: null });
  const questionStart = now();
  const questionPromise = db.rpc("admin_stats_bas_grammar_questions", {
    p_category: categoryName,
    p_from: input.range.from,
    p_to: input.range.to,
    p_include_specialty: true,
    p_min_students: BAS_GRAMMAR_MIN_STUDENTS,
    p_page: input.page,
    p_page_size: BAS_GRAMMAR_PAGE_SIZE
  }).then((result) => {
    questionRpcMs = roundMilliseconds(now() - questionStart);
    return result;
  });

  const [core, categoryResult, questionResult] = await Promise.all([
    corePromise,
    categoryPromise,
    questionPromise
  ]);
  if (categoryResult.error) {
    throw new Error(`admin_stats_bas_grammar_categories: ${categoryResult.error.message}`);
  }
  if (questionResult.error) {
    throw new Error(`admin_stats_bas_grammar_questions: ${questionResult.error.message}`);
  }

  const categories = ((categoryResult.data ?? []) as GrammarCategoryRpcRow[])
    .map(mapGrammarCategoryRpcRow);
  const category = includeCategorySummary
    ? categories.find((entry) => entry.name === categoryName) ?? null
    : null;
  if (includeCategorySummary && !category) return null;

  const questionRows = (questionResult.data ?? []) as GrammarQuestionRpcRow[];
  const questions = questionRows.map((row) =>
    mapGrammarQuestionRpcRow(row, core.catalog)
  );
  const total = questionRows.length > 0
    ? toCount(questionRows[0].total_count)
    : 0;

  return {
    range: input.range,
    minStudents: BAS_GRAMMAR_MIN_STUDENTS,
    category,
    page: input.page,
    pageSize: BAS_GRAMMAR_PAGE_SIZE,
    total,
    hasMore: input.page * BAS_GRAMMAR_PAGE_SIZE < total,
    questions,
    timing: {
      metadataMs,
      rpcMs: Math.max(categoryRpcMs, questionRpcMs),
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

function mapGrammarCategoryRpcRow(row: GrammarCategoryRpcRow): BasGrammarCategory {
  const rankValue = toFiniteNumber(row.accuracy_rank);
  const rank = rankValue === null ? null : Math.max(1, Math.round(rankValue));
  return {
    name: row.category,
    rank,
    studentCount: toCount(row.student_count),
    validAnswers: toCount(row.valid_answers),
    correctAnswers: toCount(row.correct_answers),
    accuracy: toFiniteNumber(row.accuracy),
    itemCount: toCount(row.item_count),
    questionCount: toCount(row.question_count),
    sampledQuestionCount: toCount(row.sampled_question_count),
    sampleState: rank === null ? "insufficient" : "ranked"
  };
}

function mapGrammarQuestionRpcRow(
  row: GrammarQuestionRpcRow,
  catalog: BasCatalog
): BasGrammarQuestionItem {
  const item = catalog.byItemId.get(row.item_id);
  const rankValue = toFiniteNumber(row.accuracy_rank);
  return {
    itemId: row.item_id,
    title: item?.title ?? row.item_id,
    displayNumber: item?.displayNumber ?? null,
    sourceSetId: item?.canonicalSetId ?? null,
    questionIdentity: row.question_identity,
    questionOrder: toCount(row.question_order),
    prompt: (row.prompt ?? "").replace(/\s+/g, " ").trim(),
    rank: rankValue === null ? null : Math.max(1, Math.round(rankValue)),
    validAnswers: toCount(row.valid_answers),
    correctAnswers: toCount(row.correct_answers),
    accuracy: toFiniteNumber(row.accuracy),
    studentCount: toCount(row.student_count)
  };
}

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}
