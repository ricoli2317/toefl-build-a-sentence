import type { SupabaseClient } from "@supabase/supabase-js";
import { toCount } from "./format.ts";
import { roundMilliseconds } from "./query.ts";
import {
  mapReadingCategoryRankingRow,
  mapReadingFullSetTypeRow,
  mapReadingMaterialCategoryRow,
  mapReadingQuestionCategoryRow,
  mapReadingQuestionRankingRow,
  summarizeReadingSpecialty
} from "./reading.ts";
import {
  loadReadingCatalog,
  loadReadingFullSetCatalog
} from "./readingCatalog.server.ts";
import type {
  ReadingAnalysisResponse,
  ReadingCategoryDetailResponse,
  ReadingMaterialTab,
  ReadingMaterialCategoryAnalysis,
  ReadingMaterialCategoryDetailResponse,
  ReadingQuestionCategoryAnalysis,
  ReadingQuestionCategoryDetailResponse,
  ReadingTab,
  ReadingFullSetTypeAnalysis
} from "./readingTypes.ts";
import type { StatisticsRange } from "./types.ts";

export const READING_MIN_STUDENTS = 5;
export const READING_CATEGORY_PAGE_SIZE = 10;

export async function loadReadingAnalysis(
  db: SupabaseClient,
  input: {
    tab: ReadingTab;
    dimension: "theme" | "material_type" | "question_category";
    range: StatisticsRange;
  }
): Promise<ReadingAnalysisResponse> {
  if (input.tab === "full-set") {
    return loadReadingFullSetTypes(db, input.range);
  }
  if (input.tab === "rap" && input.dimension === "question_category") {
    return loadReadingQuestionCategories(db, input.range);
  }
  return loadReadingMaterialCategories(db, {
    tab: input.tab,
    dimension: input.dimension === "material_type" ? "material_type" : "theme",
    range: input.range
  });
}

export async function loadReadingMaterialCategories(
  db: SupabaseClient,
  input: {
    tab: ReadingMaterialTab;
    dimension: "theme" | "material_type";
    range: StatisticsRange;
  }
): Promise<ReadingMaterialCategoryAnalysis> {
  const totalStart = now();
  const rpcStart = now();
  const { data, error } = await db.rpc("admin_stats_reading_material_categories", {
    p_practice_type: input.tab,
    p_dimension: input.dimension,
    p_from: input.range.from,
    p_to: input.range.to,
    p_min_students: READING_MIN_STUDENTS
  });
  if (error) {
    throw new Error(`admin_stats_reading_material_categories: ${error.message}`);
  }
  return {
    kind: "material-categories",
    tab: input.tab,
    dimension: input.dimension,
    minStudents: READING_MIN_STUDENTS,
    categories: (data ?? []).map(mapReadingMaterialCategoryRow),
    timing: {
      metadataMs: 0,
      rpcMs: roundMilliseconds(now() - rpcStart),
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadReadingQuestionCategories(
  db: SupabaseClient,
  range: StatisticsRange
): Promise<ReadingQuestionCategoryAnalysis> {
  const totalStart = now();
  const rpcStart = now();
  const [categoryResult, specialtyResult] = await Promise.all([
    db.rpc("admin_stats_rap_question_categories", {
      p_from: range.from,
      p_to: range.to,
      p_include_specialty: true,
      p_min_students: READING_MIN_STUDENTS
    }),
    db.rpc("admin_stats_specialty_summary", {
      p_from: range.from,
      p_to: range.to
    })
  ]);
  if (categoryResult.error) {
    throw new Error(
      `admin_stats_rap_question_categories: ${categoryResult.error.message}`
    );
  }
  if (specialtyResult.error) {
    throw new Error(`admin_stats_specialty_summary: ${specialtyResult.error.message}`);
  }
  return {
    kind: "question-categories",
    tab: "rap",
    dimension: "question_category",
    minStudents: READING_MIN_STUDENTS,
    categories: (categoryResult.data ?? []).map(mapReadingQuestionCategoryRow),
    specialty: summarizeReadingSpecialty(
      (specialtyResult.data ?? []) as Array<Parameters<typeof summarizeReadingSpecialty>[0][number]>
    ),
    timing: {
      metadataMs: 0,
      rpcMs: roundMilliseconds(now() - rpcStart),
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadReadingFullSetTypes(
  db: SupabaseClient,
  range: StatisticsRange,
  preloadedFullSets?: Awaited<ReturnType<typeof loadReadingFullSetCatalog>>
): Promise<ReadingFullSetTypeAnalysis> {
  const totalStart = now();
  const metadataStart = now();
  const fullSets = preloadedFullSets ?? await loadReadingFullSetCatalog(db);
  const metadataMs = preloadedFullSets
    ? 0
    : roundMilliseconds(now() - metadataStart);
  const rpcStart = now();
  const { data, error } = await db.rpc("admin_stats_full_set_type_performance", {
    p_full_set_ids: fullSets.map((item) => item.fullSetId),
    p_from: range.from,
    p_to: range.to
  });
  if (error) {
    throw new Error(`admin_stats_full_set_type_performance: ${error.message}`);
  }
  const types = ((data ?? []) as Array<Parameters<typeof mapReadingFullSetTypeRow>[0]>)
    .map((row) => mapReadingFullSetTypeRow(row, READING_MIN_STUDENTS))
    .filter((row): row is NonNullable<typeof row> => Boolean(row));
  return {
    kind: "full-set-types",
    tab: "full-set",
    minStudents: READING_MIN_STUDENTS,
    validFullSetCount: fullSets.length,
    types,
    timing: {
      metadataMs,
      rpcMs: roundMilliseconds(now() - rpcStart),
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadReadingCategoryDetail(
  db: SupabaseClient,
  input: {
    tab: ReadingMaterialTab;
    dimension: "theme" | "material_type" | "question_category";
    category: string;
    range: StatisticsRange;
    page: number;
    pageSize?: number;
  }
): Promise<ReadingCategoryDetailResponse | null> {
  if (input.tab === "rap" && input.dimension === "question_category") {
    return loadReadingQuestionCategoryDetail(db, {
      category: input.category,
      range: input.range,
      page: input.page,
      pageSize: input.pageSize
    });
  }
  return loadReadingMaterialCategoryDetail(db, {
    tab: input.tab,
    dimension: input.dimension === "material_type" ? "material_type" : "theme",
    category: input.category,
    range: input.range,
    page: input.page,
    pageSize: input.pageSize
  });
}

async function loadReadingMaterialCategoryDetail(
  db: SupabaseClient,
  input: {
    tab: ReadingMaterialTab;
    dimension: "theme" | "material_type";
    category: string;
    range: StatisticsRange;
    page: number;
    pageSize?: number;
  }
): Promise<ReadingMaterialCategoryDetailResponse | null> {
  const totalStart = now();
  const category = input.category.trim();
  if (!category) return null;
  const pageSize = Math.min(
    Math.max(Math.round(input.pageSize ?? READING_CATEGORY_PAGE_SIZE), READING_CATEGORY_PAGE_SIZE),
    200
  );

  let metadataMs = 0;
  let categoryRpcMs = 0;
  let rankingRpcMs = 0;
  const includeCategorySummary = input.page <= 1;
  const metadataStart = now();
  const catalogPromise = loadReadingCatalog(db).then((catalog) => {
    metadataMs = roundMilliseconds(now() - metadataStart);
    return catalog;
  });
  const categoryStart = now();
  const categoryPromise = includeCategorySummary
    ? db.rpc("admin_stats_reading_material_categories", {
        p_practice_type: input.tab,
        p_dimension: input.dimension,
        p_from: input.range.from,
        p_to: input.range.to,
        p_min_students: READING_MIN_STUDENTS
      }).then((result) => {
        categoryRpcMs = roundMilliseconds(now() - categoryStart);
        return result;
      })
    : Promise.resolve({ data: [], error: null });
  const rankingStart = now();
  const rankingPromise = db.rpc("admin_stats_reading_material_category_ranking", {
    p_practice_type: input.tab,
    p_dimension: input.dimension,
    p_category: category,
    p_from: input.range.from,
    p_to: input.range.to,
    p_min_students: READING_MIN_STUDENTS,
    p_page: input.page,
    p_page_size: pageSize
  }).then((result) => {
    rankingRpcMs = roundMilliseconds(now() - rankingStart);
    return result;
  });

  const [catalog, categoryResult, rankingResult] = await Promise.all([
    catalogPromise,
    categoryPromise,
    rankingPromise
  ]);
  if (categoryResult.error) {
    throw new Error(`admin_stats_reading_material_categories: ${categoryResult.error.message}`);
  }
  if (rankingResult.error) {
    throw new Error(
      `admin_stats_reading_material_category_ranking: ${rankingResult.error.message}`
    );
  }

  const summary = includeCategorySummary
    ? ((categoryResult.data ?? []) as Array<
        Parameters<typeof mapReadingMaterialCategoryRow>[0]
      >)
        .map(mapReadingMaterialCategoryRow)
        .find((row) => row.category === category) ?? null
    : null;
  if (includeCategorySummary && !summary) return null;

  const rankingRows = (rankingResult.data ?? []) as Array<
    Parameters<typeof mapReadingCategoryRankingRow>[0]
  >;
  const total = rankingRows.length > 0 ? toCount(rankingRows[0].total_count) : 0;

  return {
    kind: "material-category",
    range: input.range,
    tab: input.tab,
    dimension: input.dimension,
    category: summary,
    page: Math.max(1, input.page),
    pageSize,
    total,
    hasMore: Math.max(1, input.page) * pageSize < total,
    items: rankingRows.map((row) =>
      mapReadingCategoryRankingRow(row, catalog.byItemId.get(row.item_id))
    ),
    timing: {
      metadataMs,
      rpcMs: Math.max(categoryRpcMs, rankingRpcMs),
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

async function loadReadingQuestionCategoryDetail(
  db: SupabaseClient,
  input: {
    category: string;
    range: StatisticsRange;
    page: number;
    pageSize?: number;
  }
): Promise<ReadingQuestionCategoryDetailResponse | null> {
  const totalStart = now();
  const category = input.category.trim();
  if (!category) return null;
  const pageSize = Math.min(
    Math.max(Math.round(input.pageSize ?? READING_CATEGORY_PAGE_SIZE), READING_CATEGORY_PAGE_SIZE),
    200
  );

  let metadataMs = 0;
  let categoryRpcMs = 0;
  let rankingRpcMs = 0;
  const includeCategorySummary = input.page <= 1;
  const metadataStart = now();
  const catalogPromise = loadReadingCatalog(db).then((catalog) => {
    metadataMs = roundMilliseconds(now() - metadataStart);
    return catalog;
  });
  const categoryStart = now();
  const categoryPromise = includeCategorySummary
    ? db.rpc("admin_stats_rap_question_categories", {
        p_from: input.range.from,
        p_to: input.range.to,
        p_include_specialty: true,
        p_min_students: READING_MIN_STUDENTS
      }).then((result) => {
        categoryRpcMs = roundMilliseconds(now() - categoryStart);
        return result;
      })
    : Promise.resolve({ data: [], error: null });
  const rankingStart = now();
  const rankingPromise = db.rpc("admin_stats_rap_question_ranking", {
    p_category: category,
    p_from: input.range.from,
    p_to: input.range.to,
    p_include_specialty: true,
    p_min_students: READING_MIN_STUDENTS,
    p_page: input.page,
    p_page_size: pageSize
  }).then((result) => {
    rankingRpcMs = roundMilliseconds(now() - rankingStart);
    return result;
  });

  const [catalog, categoryResult, rankingResult] = await Promise.all([
    catalogPromise,
    categoryPromise,
    rankingPromise
  ]);
  if (categoryResult.error) {
    throw new Error(
      `admin_stats_rap_question_categories: ${categoryResult.error.message}`
    );
  }
  if (rankingResult.error) {
    throw new Error(`admin_stats_rap_question_ranking: ${rankingResult.error.message}`);
  }

  const summary = includeCategorySummary
    ? ((categoryResult.data ?? []) as Array<
        Parameters<typeof mapReadingQuestionCategoryRow>[0]
      >)
        .map(mapReadingQuestionCategoryRow)
        .find((row) => row.category === category) ?? null
    : null;
  if (includeCategorySummary && !summary) return null;

  const rankingRows = (rankingResult.data ?? []) as Array<
    Parameters<typeof mapReadingQuestionRankingRow>[0]
  >;
  const total = rankingRows.length > 0 ? toCount(rankingRows[0].total_count) : 0;

  return {
    kind: "question-category",
    range: input.range,
    tab: "rap",
    dimension: "question_category",
    category: summary,
    page: Math.max(1, input.page),
    pageSize,
    total,
    hasMore: Math.max(1, input.page) * pageSize < total,
    items: rankingRows.map((row) =>
      mapReadingQuestionRankingRow(row, catalog.byItemId.get(row.item_id))
    ),
    timing: {
      metadataMs,
      rpcMs: Math.max(categoryRpcMs, rankingRpcMs),
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}
