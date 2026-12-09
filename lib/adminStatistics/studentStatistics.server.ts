import type { SupabaseClient } from "@supabase/supabase-js";
import { toCount, toFiniteNumber } from "./format.ts";
import { loadReadingFullSetCatalogByIds } from "./readingCatalog.server.ts";
import { roundMilliseconds } from "./query.ts";
import {
  STUDENT_ABILITY_TYPES,
  STUDENT_HISTORY_PAGE_SIZE,
  STUDENT_WEAK_PAGE_SIZE,
  type StudentAbilityItem,
  type StudentAbilityMode,
  type StudentAbilityResponse,
  type StudentAbilityType,
  type StudentCategoryAbilityItem,
  type StudentFixedCategoriesResponse,
  type StudentFullSetAbility,
  type StudentFullSetAbilitySet,
  type StudentFullSetTypeItem,
  type StudentHistoryFilter,
  type StudentHistoryItem,
  type StudentHistoryResponse,
  type StudentIdentity,
  type StudentModeCategoriesResponse,
  type StudentPracticeBucket,
  type StudentPracticeBucketKind,
  type StudentPracticeSummary,
  type StudentPracticeSummaryResponse,
  type StudentSingleQuestionCategoryItem,
  type StudentWeakFilter,
  type StudentWeakItem,
  type StudentWeakItemsResponse,
  type StudentWeakUnitKind
} from "./studentStatistics.ts";
import type { StatisticsRange } from "./types.ts";

type Numeric = number | string | null;

type StudentIdentityRow = {
  student_id: string;
  full_name: string | null;
  email: string | null;
  created_at: string | null;
};

type SummaryRpcRow = {
  bucket: string;
  bucket_kind: string;
  practice_count: Numeric;
  distinct_group_count: Numeric;
  elapsed_seconds: Numeric;
  timed_practice_count: Numeric;
  untimed_practice_count: Numeric;
  last_practiced_at: string | null;
};

type AbilityRpcRow = {
  practice_type: string;
  sample_count: Numeric;
  scored_sample_count: Numeric;
  correct_points: Numeric;
  total_points: Numeric;
  accuracy: Numeric;
  elapsed_seconds: Numeric;
  timed_sample_count: Numeric;
  untimed_sample_count: Numeric;
  first_practiced_at: string | null;
  last_practiced_at: string | null;
};

type FullSetAbilityRpcRow = {
  full_set_id: string;
  sample_count: Numeric;
  scored_sample_count: Numeric;
  correct_points: Numeric;
  total_points: Numeric;
  accuracy: Numeric;
  elapsed_seconds: Numeric;
  timed_sample_count: Numeric;
  untimed_sample_count: Numeric;
  first_completed_at: string | null;
  last_completed_at: string | null;
};

type CategoryAbilityRpcRow = {
  category: string;
  sample_count: Numeric;
  scored_sample_count: Numeric;
  correct_points: Numeric;
  total_points: Numeric;
  accuracy: Numeric;
  elapsed_seconds: Numeric;
  timed_sample_count: Numeric;
};

type SingleQuestionCategoryRpcRow = {
  category: string;
  valid_answers: Numeric;
  correct_answers: Numeric;
  sampled_item_count: Numeric;
  sampled_question_count: Numeric;
  accuracy: Numeric;
};

type FullSetTypeRpcRow = {
  practice_type: string;
  full_set_count: Numeric;
  valid_sample_count: Numeric;
  correct_points: Numeric;
  total_points: Numeric;
  accuracy: Numeric;
};

type WeakItemRpcRow = {
  unit_kind: string;
  practice_type: string;
  item_id: string;
  question_identity: string | null;
  point_identity: string | null;
  question_id: string | null;
  category: string | null;
  display_number: string | null;
  title: string | null;
  prompt: string | null;
  question_order: Numeric;
  valid_samples: Numeric;
  correct_points: Numeric;
  total_points: Numeric;
  accuracy: Numeric;
  last_sampled_at: string | null;
  total_count: Numeric;
};

type HistoryRpcRow = {
  record_id: string;
  record_kind: string;
  practice_type: string;
  item_id: string | null;
  full_set_id: string | null;
  category: string | null;
  title: string | null;
  display_number: string | null;
  correct_points: Numeric;
  total_points: Numeric;
  accuracy: Numeric;
  elapsed_seconds: Numeric;
  elapsed_reliable: boolean | null;
  completed_at: string | null;
  total_count: Numeric;
};

export async function loadStudentIdentity(
  db: SupabaseClient,
  studentId: string
): Promise<StudentIdentity | null> {
  const result = await db
    .from("admin_statistics_students")
    .select("student_id,full_name,email,created_at")
    .eq("student_id", studentId)
    .maybeSingle();
  if (result.error) {
    throw new Error(`admin_statistics_students: ${result.error.message}`);
  }
  if (!result.data) return null;
  return mapStudentIdentity(result.data as unknown as StudentIdentityRow);
}

export async function loadStudentPracticeSummary(
  db: SupabaseClient,
  input: { studentId: string; range: StatisticsRange }
): Promise<StudentPracticeSummaryResponse | null> {
  const totalStart = now();
  const rpcStart = now();
  const [identity, summaryResult] = await Promise.all([
    loadStudentIdentity(db, input.studentId),
    db.rpc("admin_stats_student_practice_summary_v2", {
      p_student_id: input.studentId,
      p_from: input.range.from,
      p_to: input.range.to
    })
  ]);
  if (summaryResult.error) {
    throw new Error(
      `admin_stats_student_practice_summary_v2: ${summaryResult.error.message}`
    );
  }
  if (!identity) return null;
  const rpcMs = roundMilliseconds(now() - rpcStart);
  return {
    student: identity,
    summary: mapPracticeSummary((summaryResult.data ?? []) as SummaryRpcRow[]),
    timing: {
      metadataMs: 0,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadStudentAbility(
  db: SupabaseClient,
  input: { studentId: string; range: StatisticsRange; mode: StudentAbilityMode }
): Promise<StudentAbilityResponse | null> {
  const totalStart = now();
  const rpcStart = now();
  const [identity, abilityResult, fullSetResult] = await Promise.all([
    loadStudentIdentity(db, input.studentId),
    db.rpc("admin_stats_student_ability_summary_v2", {
      p_student_id: input.studentId,
      p_selection: input.mode,
      p_from: input.range.from,
      p_to: input.range.to
    }),
    db.rpc("admin_stats_student_full_set_ability_v2", {
      p_student_id: input.studentId,
      p_selection: input.mode,
      p_from: input.range.from,
      p_to: input.range.to
    })
  ]);
  if (abilityResult.error) {
    throw new Error(
      `admin_stats_student_ability_summary_v2: ${abilityResult.error.message}`
    );
  }
  if (fullSetResult.error) {
    throw new Error(
      `admin_stats_student_full_set_ability_v2: ${fullSetResult.error.message}`
    );
  }
  if (!identity) return null;
  const rpcMs = roundMilliseconds(now() - rpcStart);
  return {
    mode: input.mode,
    abilities: mapAbilities((abilityResult.data ?? []) as AbilityRpcRow[]),
    fullSet: mapFullSetAbility((fullSetResult.data ?? []) as FullSetAbilityRpcRow[]),
    timing: {
      metadataMs: 0,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

type StudentModeCategoryData = Omit<StudentModeCategoriesResponse, "mode" | "timing">;
type StudentFixedCategoryData = Omit<StudentFixedCategoriesResponse, "timing">;

async function loadStudentModeCategoryData(
  db: SupabaseClient,
  input: { studentId: string; range: StatisticsRange; mode: StudentAbilityMode }
): Promise<{ data: StudentModeCategoryData; rpcMs: number }> {
  const rpcStart = now();
  const categoryArgs = {
    p_student_id: input.studentId,
    p_selection: input.mode,
    p_from: input.range.from,
    p_to: input.range.to
  };
  const [ctwTheme, rdlType, rapTheme] = await Promise.all([
    db.rpc("admin_stats_student_reading_category_ability_v2", {
      ...categoryArgs,
      p_practice_type: "ctw",
      p_dimension: "theme"
    }),
    db.rpc("admin_stats_student_reading_category_ability_v2", {
      ...categoryArgs,
      p_practice_type: "rdl",
      p_dimension: "material_type"
    }),
    db.rpc("admin_stats_student_reading_category_ability_v2", {
      ...categoryArgs,
      p_practice_type: "rap",
      p_dimension: "theme"
    })
  ]);
  assertRpc(ctwTheme.error, "admin_stats_student_reading_category_ability_v2");
  assertRpc(rdlType.error, "admin_stats_student_reading_category_ability_v2");
  assertRpc(rapTheme.error, "admin_stats_student_reading_category_ability_v2");
  return {
    data: {
      ctwTheme: mapCategoryAbilities((ctwTheme.data ?? []) as CategoryAbilityRpcRow[]),
      rdlMaterialType: mapCategoryAbilities((rdlType.data ?? []) as CategoryAbilityRpcRow[]),
      rapTheme: mapCategoryAbilities((rapTheme.data ?? []) as CategoryAbilityRpcRow[])
    },
    rpcMs: roundMilliseconds(now() - rpcStart)
  };
}

async function loadStudentFixedCategoryData(
  db: SupabaseClient,
  input: { studentId: string; range: StatisticsRange }
): Promise<{ data: StudentFixedCategoryData; rpcMs: number }> {
  const rpcStart = now();
  const [grammar, rapQuestion, fullSetTypes] = await Promise.all([
    db.rpc("admin_stats_student_grammar_categories", {
      p_student_id: input.studentId,
      p_from: input.range.from,
      p_to: input.range.to
    }),
    db.rpc("admin_stats_student_rap_question_categories", {
      p_student_id: input.studentId,
      p_from: input.range.from,
      p_to: input.range.to
    }),
    db.rpc("admin_stats_student_full_set_type_ability_v2", {
      p_student_id: input.studentId,
      p_from: input.range.from,
      p_to: input.range.to
    })
  ]);
  assertRpc(grammar.error, "admin_stats_student_grammar_categories");
  assertRpc(rapQuestion.error, "admin_stats_student_rap_question_categories");
  assertRpc(fullSetTypes.error, "admin_stats_student_full_set_type_ability_v2");
  return {
    data: {
      grammar: mapSingleQuestionCategories(
        (grammar.data ?? []) as SingleQuestionCategoryRpcRow[]
      ),
      rapQuestion: mapSingleQuestionCategories(
        (rapQuestion.data ?? []) as SingleQuestionCategoryRpcRow[]
      ),
      fullSetTypes: mapFullSetTypes((fullSetTypes.data ?? []) as FullSetTypeRpcRow[])
    },
    rpcMs: roundMilliseconds(now() - rpcStart)
  };
}

export async function loadStudentModeCategories(
  db: SupabaseClient,
  input: { studentId: string; range: StatisticsRange; mode: StudentAbilityMode }
): Promise<StudentModeCategoriesResponse | null> {
  const totalStart = now();
  const [identity, modeData] = await Promise.all([
    loadStudentIdentity(db, input.studentId),
    loadStudentModeCategoryData(db, input)
  ]);
  if (!identity) return null;
  return {
    mode: input.mode,
    ...modeData.data,
    timing: {
      metadataMs: 0,
      rpcMs: modeData.rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadStudentFixedCategories(
  db: SupabaseClient,
  input: { studentId: string; range: StatisticsRange }
): Promise<StudentFixedCategoriesResponse | null> {
  const totalStart = now();
  const [identity, fixedData] = await Promise.all([
    loadStudentIdentity(db, input.studentId),
    loadStudentFixedCategoryData(db, input)
  ]);
  if (!identity) return null;
  return {
    ...fixedData.data,
    timing: {
      metadataMs: 0,
      rpcMs: fixedData.rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadStudentWeakItems(
  db: SupabaseClient,
  input: {
    studentId: string;
    range: StatisticsRange;
    filter: StudentWeakFilter;
    page: number;
    pageSize?: number;
  }
): Promise<StudentWeakItemsResponse | null> {
  const totalStart = now();
  const rpcStart = now();
  const page = Math.max(1, input.page);
  const pageSize = Math.max(1, Math.min(input.pageSize ?? STUDENT_WEAK_PAGE_SIZE, 50));
  const [identity, result] = await Promise.all([
    loadStudentIdentity(db, input.studentId),
    db.rpc("admin_stats_student_weak_items_v2", {
      p_student_id: input.studentId,
      p_from: input.range.from,
      p_to: input.range.to,
      p_filter: input.filter,
      p_page: page,
      p_page_size: pageSize
    })
  ]);
  if (result.error) {
    throw new Error(
      `admin_stats_student_weak_items_v2: ${result.error.message}`
    );
  }
  if (!identity) return null;
  const rows = (result.data ?? []) as WeakItemRpcRow[];
  const items = rows.map(mapWeakItem);
  const total = rows.length > 0 ? toCount(rows[0].total_count) : 0;
  const rpcMs = roundMilliseconds(now() - rpcStart);
  return {
    filter: input.filter,
    page,
    pageSize,
    total,
    hasMore: page * pageSize < total,
    items,
    timing: {
      metadataMs: 0,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadStudentHistory(
  db: SupabaseClient,
  input: {
    studentId: string;
    range: StatisticsRange;
    filter: StudentHistoryFilter;
    page: number;
    pageSize?: number;
  }
): Promise<StudentHistoryResponse | null> {
  const totalStart = now();
  const page = Math.max(1, input.page);
  const pageSize = Math.max(1, Math.min(input.pageSize ?? STUDENT_HISTORY_PAGE_SIZE, 50));
  const rpcStart = now();
  const [identity, result] = await Promise.all([
    loadStudentIdentity(db, input.studentId),
    db.rpc("admin_stats_student_practice_history_v2", {
      p_student_id: input.studentId,
      p_from: input.range.from,
      p_to: input.range.to,
      p_filter: input.filter,
      p_page: page,
      p_page_size: pageSize
    })
  ]);
  if (result.error) {
    throw new Error(
      `admin_stats_student_practice_history_v2: ${result.error.message}`
    );
  }
  if (!identity) return null;
  const rows = (result.data ?? []) as HistoryRpcRow[];
  const fullSetIds = Array.from(new Set(
    rows
      .filter((row) => row.record_kind === "reading_full_set")
      .map((row) => row.full_set_id?.trim() || "")
      .filter(Boolean)
  ));
  const metadataStart = now();
  const validFullSetEntries = fullSetIds.length > 0
    ? await loadReadingFullSetCatalogByIds(db, fullSetIds)
    : [];
  const metadataMs = roundMilliseconds(now() - metadataStart);
  const validFullSetTitles = new Map(
    validFullSetEntries.map((entry) => [entry.fullSetId, entry.title])
  );
  const items = rows.map((row) => mapHistoryItem(row, validFullSetTitles));
  const total = rows.length > 0 ? toCount(rows[0].total_count) : 0;
  return {
    filter: input.filter,
    page,
    pageSize,
    total,
    hasMore: page * pageSize < total,
    items,
    timing: {
      metadataMs,
      rpcMs: roundMilliseconds(now() - rpcStart),
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

function mapStudentIdentity(row: StudentIdentityRow): StudentIdentity {
  return {
    studentId: String(row.student_id),
    displayName: row.full_name?.trim() || row.email?.trim() || "未命名学生",
    account: row.email?.trim() || null,
    createdAt: row.created_at
  };
}

function emptyBucket(
  bucket: string,
  kind: StudentPracticeBucketKind
): StudentPracticeBucket {
  return {
    bucket,
    kind,
    practiceCount: 0,
    distinctGroupCount: 0,
    elapsedSeconds: 0,
    timedPracticeCount: 0,
    untimedPracticeCount: 0,
    lastPracticedAt: null
  };
}

export function mapPracticeSummary(rows: SummaryRpcRow[]): StudentPracticeSummary {
  const buckets = rows
    .filter((row) => row.bucket !== "total")
    .map((row) => mapPracticeBucket(row));
  const totalRow = rows.find((row) => row.bucket === "total");
  return {
    total: totalRow
      ? mapPracticeBucket(totalRow)
      : emptyBucket("total", "total"),
    buckets
  };
}

function mapPracticeBucket(row: SummaryRpcRow): StudentPracticeBucket {
  const kind = isBucketKind(row.bucket_kind) ? row.bucket_kind : "group";
  return {
    bucket: String(row.bucket),
    kind,
    practiceCount: toCount(row.practice_count),
    distinctGroupCount: toCount(row.distinct_group_count),
    elapsedSeconds: toCount(row.elapsed_seconds),
    timedPracticeCount: toCount(row.timed_practice_count),
    untimedPracticeCount: toCount(row.untimed_practice_count),
    lastPracticedAt: row.last_practiced_at
  };
}

function isBucketKind(value: string): value is StudentPracticeBucketKind {
  return (
    value === "group" ||
    value === "full_set" ||
    value === "full_set_internal" ||
    value === "specialty" ||
    value === "total"
  );
}

function emptyAbility(practiceType: StudentAbilityType): StudentAbilityItem {
  return {
    practiceType,
    sampleCount: 0,
    scoredSampleCount: 0,
    correctPoints: 0,
    totalPoints: 0,
    accuracy: null,
    elapsedSeconds: 0,
    timedSampleCount: 0,
    untimedSampleCount: 0,
    firstPracticedAt: null,
    lastPracticedAt: null
  };
}

export function mapAbilities(rows: AbilityRpcRow[]): StudentAbilityItem[] {
  const byType = new Map<string, StudentAbilityItem>();
  for (const row of rows) {
    const practiceType = row.practice_type.trim();
    if (!isAbilityType(practiceType)) continue;
    byType.set(practiceType, {
      practiceType,
      sampleCount: toCount(row.sample_count),
      scoredSampleCount: toCount(row.scored_sample_count),
      correctPoints: toCount(row.correct_points),
      totalPoints: toCount(row.total_points),
      accuracy: toFiniteNumber(row.accuracy),
      elapsedSeconds: toCount(row.elapsed_seconds),
      timedSampleCount: toCount(row.timed_sample_count),
      untimedSampleCount: toCount(row.untimed_sample_count),
      firstPracticedAt: row.first_practiced_at,
      lastPracticedAt: row.last_practiced_at
    });
  }
  return STUDENT_ABILITY_TYPES.map((type) => byType.get(type) ?? emptyAbility(type));
}

function isAbilityType(value: string): value is StudentAbilityType {
  return value === "bas" || value === "ctw" || value === "rdl" || value === "rap";
}

export function mapFullSetAbility(rows: FullSetAbilityRpcRow[]): StudentFullSetAbility {
  const sets: StudentFullSetAbilitySet[] = rows.map((row) => ({
    fullSetId: String(row.full_set_id),
    sampleCount: toCount(row.sample_count),
    scoredSampleCount: toCount(row.scored_sample_count),
    correctPoints: toCount(row.correct_points),
    totalPoints: toCount(row.total_points),
    accuracy: toFiniteNumber(row.accuracy),
    elapsedSeconds: toCount(row.elapsed_seconds),
    timedSampleCount: toCount(row.timed_sample_count),
    untimedSampleCount: toCount(row.untimed_sample_count),
    firstCompletedAt: row.first_completed_at,
    lastCompletedAt: row.last_completed_at
  }));
  const sampleCount = sum(sets, (row) => row.sampleCount);
  const scoredSampleCount = sum(sets, (row) => row.scoredSampleCount);
  const correctPoints = sum(sets, (row) => row.correctPoints);
  const totalPoints = sum(sets, (row) => row.totalPoints);
  return {
    sampleCount,
    scoredSampleCount,
    correctPoints,
    totalPoints,
    accuracy: totalPoints > 0 ? correctPoints / totalPoints : null,
    elapsedSeconds: sum(sets, (row) => row.elapsedSeconds),
    timedSampleCount: sum(sets, (row) => row.timedSampleCount),
    untimedSampleCount: sum(sets, (row) => row.untimedSampleCount),
    fullSetCount: sets.length,
    firstCompletedAt: earliest(sets.map((row) => row.firstCompletedAt)),
    lastCompletedAt: latest(sets.map((row) => row.lastCompletedAt)),
    sets
  };
}

function mapCategoryAbilities(rows: CategoryAbilityRpcRow[]): StudentCategoryAbilityItem[] {
  return rows
    .map((row) => ({
      category: String(row.category).trim(),
      sampleCount: toCount(row.sample_count),
      scoredSampleCount: toCount(row.scored_sample_count),
      correctPoints: toCount(row.correct_points),
      totalPoints: toCount(row.total_points),
      accuracy: toFiniteNumber(row.accuracy),
      elapsedSeconds: toCount(row.elapsed_seconds),
      timedSampleCount: toCount(row.timed_sample_count)
    }))
    .filter((row) => row.category.length > 0);
}

function mapSingleQuestionCategories(
  rows: SingleQuestionCategoryRpcRow[]
): StudentSingleQuestionCategoryItem[] {
  return rows
    .map((row) => ({
      category: String(row.category).trim(),
      validAnswers: toCount(row.valid_answers),
      correctAnswers: toCount(row.correct_answers),
      sampledItemCount: toCount(row.sampled_item_count),
      sampledQuestionCount: toCount(row.sampled_question_count),
      accuracy: toFiniteNumber(row.accuracy)
    }))
    .filter((row) => row.category.length > 0);
}

function mapFullSetTypes(rows: FullSetTypeRpcRow[]): StudentFullSetTypeItem[] {
  const byType = new Map<string, StudentFullSetTypeItem>();
  for (const row of rows) {
    const practiceType = row.practice_type.trim();
    if (practiceType !== "ctw" && practiceType !== "rdl" && practiceType !== "rap") continue;
    byType.set(practiceType, {
      practiceType,
      fullSetCount: toCount(row.full_set_count),
      validSampleCount: toCount(row.valid_sample_count),
      correctPoints: toCount(row.correct_points),
      totalPoints: toCount(row.total_points),
      accuracy: toFiniteNumber(row.accuracy)
    });
  }
  return (["ctw", "rdl", "rap"] as const).map(
    (practiceType) =>
      byType.get(practiceType) ?? {
        practiceType,
        fullSetCount: 0,
        validSampleCount: 0,
        correctPoints: 0,
        totalPoints: 0,
        accuracy: null
      }
  );
}

function mapWeakItem(row: WeakItemRpcRow): StudentWeakItem {
  const unitKind = isWeakUnitKind(row.unit_kind) ? row.unit_kind : "reading_material";
  const practiceType = isAbilityType(row.practice_type) ? row.practice_type : "bas";
  const itemId = String(row.item_id);
  return {
    unitKind,
    practiceType,
    itemId,
    questionIdentity: row.question_identity?.trim() || null,
    pointIdentity: row.point_identity?.trim() || null,
    category: row.category?.trim() || null,
    displayNumber: row.display_number?.trim() || null,
    title:
      row.title?.trim() ||
      (unitKind === "bas_question" ? `BAS 套题 ${itemId}` : itemId),
    prompt: row.prompt?.trim() || null,
    questionOrder: toFiniteNumber(row.question_order),
    validSamples: toCount(row.valid_samples),
    correctPoints: toCount(row.correct_points),
    totalPoints: toCount(row.total_points),
    accuracy: toFiniteNumber(row.accuracy),
    lastSampledAt: row.last_sampled_at
  };
}

function isWeakUnitKind(value: string): value is StudentWeakUnitKind {
  return (
    value === "bas_question" ||
    value === "reading_material" ||
    value === "rap_question"
  );
}

function mapHistoryItem(
  row: HistoryRpcRow,
  validFullSetTitles: Map<string, string>
): StudentHistoryItem {
  const recordKind = String(row.record_kind);
  const practiceType = String(row.practice_type);
  const category = row.category?.trim() || null;
  const fullSetId = row.full_set_id?.trim() || null;
  const validFullSetTitle =
    recordKind === "reading_full_set" && fullSetId
      ? validFullSetTitles.get(fullSetId) ?? null
      : null;
  return {
    recordId: String(row.record_id),
    recordKind,
    practiceType,
    itemId: row.item_id?.trim() || null,
    fullSetId,
    fullSetValid: Boolean(validFullSetTitle),
    category,
    title: historyTitle(
      row,
      recordKind,
      practiceType,
      category,
      validFullSetTitle
    ),
    displayNumber: row.display_number?.trim() || null,
    correctPoints:
      row.correct_points === null ? null : toCount(row.correct_points),
    totalPoints:
      row.total_points === null ? null : toCount(row.total_points),
    accuracy: toFiniteNumber(row.accuracy),
    elapsedSeconds:
      row.elapsed_seconds === null ? null : toCount(row.elapsed_seconds),
    elapsedReliable: Boolean(row.elapsed_reliable),
    completedAt: row.completed_at
  };
}

function historyTitle(
  row: HistoryRpcRow,
  recordKind: string,
  practiceType: string,
  category: string | null,
  validFullSetTitle: string | null
): string {
  if (recordKind === "reading_full_set") {
    if (validFullSetTitle) return validFullSetTitle;
    const fullSetId = row.full_set_id?.trim() || "";
    return fullSetId ? `Full Set ${fullSetId}` : "Full Set 整套练习";
  }
  if (recordKind === "bas_grammar") {
    return category ? `BAS 语法专项 · ${category}` : "BAS 语法专项";
  }
  if (recordKind === "rap_category") {
    return category ? `RAP 题型专项 · ${category}` : "RAP 题型专项";
  }
  const title = row.title?.trim();
  if (title) return title;
  if (practiceType === "bas") return row.item_id ? `BAS 套题 ${row.item_id}` : "BAS 套题";
  return row.item_id?.trim() || "阅读材料";
}

function assertRpc(error: { message: string } | null, name: string) {
  if (error) throw new Error(`${name}: ${error.message}`);
}

function sum<T>(rows: T[], pick: (row: T) => number): number {
  return rows.reduce((total, row) => total + pick(row), 0);
}

function earliest(values: Array<string | null>): string | null {
  let result: string | null = null;
  for (const value of values) {
    if (!value) continue;
    if (!result || Date.parse(value) < Date.parse(result)) result = value;
  }
  return result;
}

function latest(values: Array<string | null>): string | null {
  let result: string | null = null;
  for (const value of values) {
    if (!value) continue;
    if (!result || Date.parse(value) > Date.parse(result)) result = value;
  }
  return result;
}

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}
