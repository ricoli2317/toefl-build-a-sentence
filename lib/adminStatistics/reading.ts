import { RDL_MATERIAL_TYPE_INSTRUCTIONS } from "../reading/materialTypes.ts";
import { toCount, toFiniteNumber } from "./format.ts";
import type { GroupActivityRow } from "./ranking.ts";
import type {
  ReadingCategoryDimension,
  ReadingCategoryRankingItem,
  ReadingFullSetRankingItem,
  ReadingFullSetTypePerformance,
  ReadingMaterialCategory,
  ReadingMaterialTab,
  ReadingQuestionCategory,
  ReadingQuestionRankingItem,
  ReadingRankingItem,
  ReadingSampleState,
  ReadingSpecialtySummary,
  ReadingTab
} from "./readingTypes.ts";

export const READING_TAB_META: Record<
  ReadingTab,
  {
    label: string;
    name: string;
    categoryLabel: string;
    categoryHint: string;
    defaultDimension: ReadingCategoryDimension | null;
  }
> = {
  ctw: {
    label: "CTW",
    name: "Complete the Words",
    categoryLabel: "主题分类",
    categoryHint: "按材料主题汇总首次练习；点击进入该主题的材料难度排行。",
    defaultDimension: "theme"
  },
  rdl: {
    label: "RDL",
    name: "Read in Daily Life",
    categoryLabel: "材料类型",
    categoryHint: "按现有 RDL 材料类型汇总首次练习；点击进入该类型的材料难度排行。",
    defaultDimension: "material_type"
  },
  rap: {
    label: "RAP",
    name: "Read an Academic Passage",
    categoryLabel: "题型分类",
    categoryHint: "单题口径按当前题型标签统计；主题口径按完整材料首次练习统计。",
    defaultDimension: "question_category"
  },
  "full-set": {
    label: "Full Set",
    name: "完整套题",
    categoryLabel: "子题型表现",
    categoryHint: "使用每名学生历史首次完整 Full Set 内各子题组的实际成绩。",
    defaultDimension: null
  }
};

export const READING_MIN_STUDENTS = 5;

export function isReadingTab(value: unknown): value is ReadingTab {
  return value === "ctw" || value === "rdl" || value === "rap" || value === "full-set";
}

export function isReadingMaterialTab(value: unknown): value is ReadingMaterialTab {
  return value === "ctw" || value === "rdl" || value === "rap";
}

export function isReadingCategoryDimension(
  value: unknown
): value is ReadingCategoryDimension {
  return value === "theme" || value === "material_type" || value === "question_category";
}

export function readingMaterialTypeInstruction(materialType: string | null | undefined) {
  const value = String(materialType ?? "").trim();
  if (!value) return null;
  return Object.prototype.hasOwnProperty.call(RDL_MATERIAL_TYPE_INSTRUCTIONS, value)
    ? RDL_MATERIAL_TYPE_INSTRUCTIONS[
        value as keyof typeof RDL_MATERIAL_TYPE_INSTRUCTIONS
      ]
    : null;
}

export function readingSampleState(input: {
  rank: number | null;
  practiceCount: number;
  firstValidStudents: number;
}): ReadingSampleState {
  if (input.rank !== null) return "ranked";
  if (input.firstValidStudents > 0) return "insufficient";
  if (input.practiceCount > 0) return "no-scores";
  return "no-records";
}

export type ReadingCatalogLookup = {
  displayNumber: string;
  title: string;
  firstSeenDate: string | null;
  category: string;
  materialType: string | null;
};

export function mapReadingRankingRow(
  row: GroupActivityRow,
  tab: ReadingMaterialTab,
  lookup: ReadingCatalogLookup | undefined
): ReadingRankingItem {
  const rankValue = toFiniteNumber(row.accuracy_rank);
  const rank = rankValue === null ? null : Math.max(1, Math.round(rankValue));
  const practiceCount = toCount(row.group_attempt_count);
  const firstValidStudents = toCount(row.first_valid_students);
  return {
    itemId: row.item_id,
    tab,
    displayNumber: lookup?.displayNumber ?? "—",
    title: lookup?.title?.trim() || row.item_id,
    firstSeenDate: lookup?.firstSeenDate ?? null,
    category: lookup?.category ?? "",
    materialType: lookup?.materialType ?? null,
    rank,
    participantCount: toCount(row.participant_count),
    practiceCount,
    firstSampleStudents: toCount(row.first_sample_students),
    firstValidStudents,
    firstAccuracy: toFiniteNumber(row.first_accuracy),
    sampleState: readingSampleState({ rank, practiceCount, firstValidStudents })
  };
}

export type ReadingFullSetRankingRpcRow = {
  full_set_id: string;
  first_sample_students: number | string | null;
  first_valid_students: number | string | null;
  first_correct: number | string | null;
  first_total: number | string | null;
  first_accuracy: number | string | null;
  participant_count: number | string | null;
  practice_count: number | string | null;
  accuracy_rank: number | string | null;
  total_count: number | string | null;
};

export type ReadingFullSetCatalogLookup = {
  title: string;
  occurrenceDate: string | null;
  sourceLabel: string | null;
};

export function mapReadingFullSetRankingRow(
  row: ReadingFullSetRankingRpcRow,
  lookup: ReadingFullSetCatalogLookup | undefined
): ReadingFullSetRankingItem {
  const rankValue = toFiniteNumber(row.accuracy_rank);
  const rank = rankValue === null ? null : Math.max(1, Math.round(rankValue));
  const practiceCount = toCount(row.practice_count);
  const firstValidStudents = toCount(row.first_valid_students);
  return {
    fullSetId: row.full_set_id,
    title: lookup?.title?.trim() || row.full_set_id,
    occurrenceDate: lookup?.occurrenceDate ?? null,
    sourceLabel: lookup?.sourceLabel ?? null,
    rank,
    participantCount: toCount(row.participant_count),
    practiceCount,
    firstSampleStudents: toCount(row.first_sample_students),
    firstValidStudents,
    firstAccuracy: toFiniteNumber(row.first_accuracy),
    sampleState: readingSampleState({ rank, practiceCount, firstValidStudents })
  };
}

export type ReadingMaterialCategoryRpcRow = {
  category: string;
  dimension?: string | null;
  first_attempt_rows: number | string | null;
  correct_points: number | string | null;
  total_points: number | string | null;
  student_count: number | string | null;
  sampled_item_count: number | string | null;
  bank_item_count: number | string | null;
  accuracy: number | string | null;
  accuracy_rank: number | string | null;
};

export function mapReadingMaterialCategoryRow(
  row: ReadingMaterialCategoryRpcRow
): ReadingMaterialCategory {
  const rankValue = toFiniteNumber(row.accuracy_rank);
  const rank = rankValue === null ? null : Math.max(1, Math.round(rankValue));
  return {
    category: row.category,
    rank,
    studentCount: toCount(row.student_count),
    firstAttemptCount: toCount(row.first_attempt_rows),
    sampledItemCount: toCount(row.sampled_item_count),
    bankItemCount: toCount(row.bank_item_count),
    correctPoints: toCount(row.correct_points),
    totalPoints: toCount(row.total_points),
    accuracy: toFiniteNumber(row.accuracy),
    sampleState: rank === null ? "insufficient" : "ranked"
  };
}

export type ReadingQuestionCategoryRpcRow = {
  category: string;
  valid_answers: number | string | null;
  correct_answers: number | string | null;
  student_count: number | string | null;
  bank_question_count: number | string | null;
  sampled_question_count: number | string | null;
  accuracy: number | string | null;
  accuracy_rank: number | string | null;
};

export function mapReadingQuestionCategoryRow(
  row: ReadingQuestionCategoryRpcRow
): ReadingQuestionCategory {
  const rankValue = toFiniteNumber(row.accuracy_rank);
  const rank = rankValue === null ? null : Math.max(1, Math.round(rankValue));
  return {
    category: row.category,
    rank,
    studentCount: toCount(row.student_count),
    validAnswers: toCount(row.valid_answers),
    correctAnswers: toCount(row.correct_answers),
    sampledQuestionCount: toCount(row.sampled_question_count),
    bankQuestionCount: toCount(row.bank_question_count),
    accuracy: toFiniteNumber(row.accuracy),
    sampleState: rank === null ? "insufficient" : "ranked"
  };
}

export type ReadingSpecialtyRpcRow = {
  specialty_kind: string;
  practice_count: number | string | null;
  total_correct: number | string | null;
  total_points: number | string | null;
  total_elapsed_seconds: number | string | null;
};

export function summarizeReadingSpecialty(
  rows: ReadingSpecialtyRpcRow[]
): ReadingSpecialtySummary {
  let practiceCount = 0;
  let elapsedSeconds = 0;
  let correctPoints = 0;
  let totalPoints = 0;
  for (const row of rows) {
    if (row.specialty_kind !== "rap_category") continue;
    practiceCount += toCount(row.practice_count);
    elapsedSeconds += toCount(row.total_elapsed_seconds);
    correctPoints += toCount(row.total_correct);
    totalPoints += toCount(row.total_points);
  }
  return {
    practiceCount,
    elapsedSeconds,
    correctPoints,
    totalPoints,
    accuracy: totalPoints > 0 ? correctPoints / totalPoints : null
  };
}

export type ReadingFullSetTypeRpcRow = {
  practice_type: string;
  student_count: number | string | null;
  full_set_count: number | string | null;
  correct_points: number | string | null;
  total_points: number | string | null;
  accuracy: number | string | null;
};

export function mapReadingFullSetTypeRow(
  row: ReadingFullSetTypeRpcRow,
  minStudents: number
): ReadingFullSetTypePerformance | null {
  if (!isReadingMaterialTab(row.practice_type)) return null;
  const studentCount = toCount(row.student_count);
  return {
    practiceType: row.practice_type,
    studentCount,
    fullSetCount: toCount(row.full_set_count),
    correctPoints: toCount(row.correct_points),
    totalPoints: toCount(row.total_points),
    accuracy: toFiniteNumber(row.accuracy),
    sampleState: studentCount >= minStudents ? "ranked" : "insufficient"
  };
}

export type ReadingCategoryRankingRpcRow = {
  item_id: string;
  category: string;
  first_sample_students: number | string | null;
  first_valid_students: number | string | null;
  first_correct: number | string | null;
  first_total: number | string | null;
  first_accuracy: number | string | null;
  accuracy_rank: number | string | null;
  total_count: number | string | null;
};

export function mapReadingCategoryRankingRow(
  row: ReadingCategoryRankingRpcRow,
  lookup: ReadingCatalogLookup | undefined
): ReadingCategoryRankingItem {
  const rankValue = toFiniteNumber(row.accuracy_rank);
  return {
    itemId: row.item_id,
    displayNumber: lookup?.displayNumber ?? "—",
    title: lookup?.title?.trim() || row.item_id,
    firstSeenDate: lookup?.firstSeenDate ?? null,
    category: row.category,
    rank: rankValue === null ? null : Math.max(1, Math.round(rankValue)),
    firstSampleStudents: toCount(row.first_sample_students),
    firstValidStudents: toCount(row.first_valid_students),
    firstAccuracy: toFiniteNumber(row.first_accuracy)
  };
}

export type ReadingQuestionRankingRpcRow = {
  item_id: string;
  question_id: string;
  question_order: number | string | null;
  prompt: string | null;
  valid_answers: number | string | null;
  correct_answers: number | string | null;
  student_count: number | string | null;
  accuracy: number | string | null;
  accuracy_rank: number | string | null;
  total_count: number | string | null;
};

export function mapReadingQuestionRankingRow(
  row: ReadingQuestionRankingRpcRow,
  lookup: ReadingCatalogLookup | undefined
): ReadingQuestionRankingItem {
  const rankValue = toFiniteNumber(row.accuracy_rank);
  return {
    itemId: row.item_id,
    displayNumber: lookup?.displayNumber ?? "—",
    itemTitle: lookup?.title?.trim() || row.item_id,
    questionId: row.question_id,
    pointIdentity: `q:${row.question_id}`,
    questionOrder: toCount(row.question_order),
    prompt: String(row.prompt ?? "").replace(/\s+/g, " ").trim(),
    rank: rankValue === null ? null : Math.max(1, Math.round(rankValue)),
    validAnswers: toCount(row.valid_answers),
    correctAnswers: toCount(row.correct_answers),
    studentCount: toCount(row.student_count),
    accuracy: toFiniteNumber(row.accuracy)
  };
}

export function clampReadingPages(value: number | undefined) {
  if (!value || !Number.isFinite(value)) return 1;
  return Math.min(Math.max(Math.round(value), 1), 20);
}
