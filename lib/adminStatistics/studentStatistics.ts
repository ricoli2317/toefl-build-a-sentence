import type { StatisticsTiming } from "./types.ts";

/**
 * Phase 6 unified student statistics contracts.
 *
 * The browser only receives aggregated buckets, category rows, paged weak
 * objects and paged practice history. Attempts and answers are never sent to
 * the browser for client-side aggregation.
 */

export const STUDENT_ABILITY_MODES = ["first", "all", "latest"] as const;
export type StudentAbilityMode = (typeof STUDENT_ABILITY_MODES)[number];

export const STUDENT_WEAK_FILTERS = [
  "all",
  "bas",
  "ctw",
  "rdl",
  "rap",
  "rap_question"
] as const;
export type StudentWeakFilter = (typeof STUDENT_WEAK_FILTERS)[number];

export const STUDENT_HISTORY_FILTERS = [
  "all",
  "bas",
  "ctw",
  "rdl",
  "rap",
  "full_set",
  "specialty"
] as const;
export type StudentHistoryFilter = (typeof STUDENT_HISTORY_FILTERS)[number];

export function isStudentAbilityMode(value: unknown): value is StudentAbilityMode {
  return value === "first" || value === "all" || value === "latest";
}

export function parseStudentAbilityMode(value: unknown): StudentAbilityMode {
  return isStudentAbilityMode(value) ? value : "first";
}

export function isStudentWeakFilter(value: unknown): value is StudentWeakFilter {
  return (
    value === "all" ||
    value === "bas" ||
    value === "ctw" ||
    value === "rdl" ||
    value === "rap" ||
    value === "rap_question"
  );
}

export function parseStudentWeakFilter(value: unknown): StudentWeakFilter {
  return isStudentWeakFilter(value) ? value : "all";
}

export function isStudentHistoryFilter(value: unknown): value is StudentHistoryFilter {
  return (
    value === "all" ||
    value === "bas" ||
    value === "ctw" ||
    value === "rdl" ||
    value === "rap" ||
    value === "full_set" ||
    value === "specialty"
  );
}

export function parseStudentHistoryFilter(value: unknown): StudentHistoryFilter {
  return isStudentHistoryFilter(value) ? value : "all";
}

export function studentAbilityModeLabel(mode: StudentAbilityMode): string {
  if (mode === "all") return "全部练习";
  if (mode === "latest") return "最近一次练习";
  return "首次练习";
}

export const STUDENT_WEAK_FILTER_LABELS: Record<StudentWeakFilter, string> = {
  all: "全部",
  bas: "BAS 单题",
  ctw: "CTW 材料",
  rdl: "RDL 材料",
  rap: "RAP 材料",
  rap_question: "RAP 单题"
};

export const STUDENT_HISTORY_FILTER_LABELS: Record<StudentHistoryFilter, string> = {
  all: "全部",
  bas: "BAS",
  ctw: "CTW",
  rdl: "RDL",
  rap: "RAP",
  full_set: "Full Set",
  specialty: "专项练习"
};

export type StudentIdentity = {
  studentId: string;
  displayName: string;
  account: string | null;
  createdAt: string | null;
};

export type StudentPracticeBucketKind =
  | "group"
  | "full_set"
  | "full_set_internal"
  | "specialty"
  | "total";

export type StudentPracticeBucket = {
  bucket: string;
  kind: StudentPracticeBucketKind;
  practiceCount: number;
  distinctGroupCount: number;
  elapsedSeconds: number;
  timedPracticeCount: number;
  untimedPracticeCount: number;
  lastPracticedAt: string | null;
};

export type StudentPracticeSummary = {
  total: StudentPracticeBucket;
  buckets: StudentPracticeBucket[];
};

export type StudentPracticeSummaryResponse = {
  student: StudentIdentity;
  summary: StudentPracticeSummary;
  timing: StatisticsTiming;
};

export type StudentAbilityType = "bas" | "ctw" | "rdl" | "rap";

export const STUDENT_ABILITY_TYPES: StudentAbilityType[] = ["bas", "ctw", "rdl", "rap"];

export type StudentAbilityItem = {
  practiceType: StudentAbilityType;
  sampleCount: number;
  scoredSampleCount: number;
  correctPoints: number;
  totalPoints: number;
  accuracy: number | null;
  elapsedSeconds: number;
  timedSampleCount: number;
  untimedSampleCount: number;
  firstPracticedAt: string | null;
  lastPracticedAt: string | null;
};

export type StudentFullSetAbilitySet = {
  fullSetId: string;
  sampleCount: number;
  scoredSampleCount: number;
  correctPoints: number;
  totalPoints: number;
  accuracy: number | null;
  elapsedSeconds: number;
  timedSampleCount: number;
  untimedSampleCount: number;
  firstCompletedAt: string | null;
  lastCompletedAt: string | null;
};

export type StudentFullSetAbility = {
  sampleCount: number;
  scoredSampleCount: number;
  correctPoints: number;
  totalPoints: number;
  accuracy: number | null;
  elapsedSeconds: number;
  timedSampleCount: number;
  untimedSampleCount: number;
  fullSetCount: number;
  firstCompletedAt: string | null;
  lastCompletedAt: string | null;
  sets: StudentFullSetAbilitySet[];
};

export type StudentAbilityResponse = {
  mode: StudentAbilityMode;
  abilities: StudentAbilityItem[];
  fullSet: StudentFullSetAbility;
  timing: StatisticsTiming;
};

export type StudentCategoryAbilityItem = {
  category: string;
  sampleCount: number;
  scoredSampleCount: number;
  correctPoints: number;
  totalPoints: number;
  accuracy: number | null;
  elapsedSeconds: number;
  timedSampleCount: number;
};

export type StudentSingleQuestionCategoryItem = {
  category: string;
  validAnswers: number;
  correctAnswers: number;
  sampledItemCount: number;
  sampledQuestionCount: number;
  accuracy: number | null;
};

export type StudentFullSetTypeItem = {
  practiceType: "ctw" | "rdl" | "rap";
  fullSetCount: number;
  validSampleCount: number;
  correctPoints: number;
  totalPoints: number;
  accuracy: number | null;
};

export type StudentModeCategoriesResponse = {
  mode: StudentAbilityMode;
  ctwTheme: StudentCategoryAbilityItem[];
  rdlMaterialType: StudentCategoryAbilityItem[];
  rapTheme: StudentCategoryAbilityItem[];
  timing: StatisticsTiming;
};

export type StudentFixedCategoriesResponse = {
  grammar: StudentSingleQuestionCategoryItem[];
  rapQuestion: StudentSingleQuestionCategoryItem[];
  fullSetTypes: StudentFullSetTypeItem[];
  timing: StatisticsTiming;
};



export type StudentWeakUnitKind =
  | "bas_question"
  | "reading_material"
  | "rap_question";

export type StudentWeakItem = {
  unitKind: StudentWeakUnitKind;
  practiceType: StudentAbilityType;
  itemId: string;
  questionIdentity: string | null;
  pointIdentity: string | null;
  category: string | null;
  displayNumber: string | null;
  title: string;
  prompt: string | null;
  questionOrder: number | null;
  validSamples: number;
  correctPoints: number;
  totalPoints: number;
  accuracy: number | null;
  lastSampledAt: string | null;
};

export type StudentWeakItemsResponse = {
  filter: StudentWeakFilter;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  items: StudentWeakItem[];
  timing: StatisticsTiming;
};

export type StudentHistoryItem = {
  recordId: string;
  recordKind: string;
  practiceType: string;
  itemId: string | null;
  fullSetId: string | null;
  /** True only when the id validates against the Full Set occurrence catalog. */
  fullSetValid: boolean;
  category: string | null;
  title: string;
  displayNumber: string | null;
  correctPoints: number | null;
  totalPoints: number | null;
  accuracy: number | null;
  elapsedSeconds: number | null;
  elapsedReliable: boolean;
  completedAt: string | null;
};

export type StudentHistoryResponse = {
  filter: StudentHistoryFilter;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  items: StudentHistoryItem[];
  timing: StatisticsTiming;
};

export const STUDENT_WEAK_PAGE_SIZE = 10;
export const STUDENT_HISTORY_PAGE_SIZE = 10;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isStudentStatisticsId(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value.trim());
}

