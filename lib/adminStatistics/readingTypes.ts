/**
 * Shared Admin Reading statistics types for the Phase 4 home and category
 * pages. The browser only receives paged, aggregated rows; it never receives
 * Reading attempts, answers, catalogue content or RDL assets.
 */

import type {
  AdminStudentSearchItem,
  StatisticsRange,
  StatisticsTiming
} from "./types.ts";

export const READING_TABS = ["ctw", "rdl", "rap", "full-set"] as const;

export type ReadingTab = (typeof READING_TABS)[number];
export type ReadingMaterialTab = "ctw" | "rdl" | "rap";
export type ReadingCategoryDimension =
  | "theme"
  | "material_type"
  | "question_category";
export type ReadingDetailSource = "ranking" | "category";

export type ReadingSampleState =
  | "ranked"
  | "insufficient"
  | "no-scores"
  | "no-records";

export type ReadingRankingItem = {
  itemId: string;
  tab: ReadingMaterialTab;
  displayNumber: string;
  title: string;
  firstSeenDate: string | null;
  category: string;
  materialType: string | null;
  rank: number | null;
  participantCount: number;
  practiceCount: number;
  firstSampleStudents: number;
  firstValidStudents: number;
  firstAccuracy: number | null;
  sampleState: ReadingSampleState;
};

export type ReadingMaterialRankingResponse = {
  kind: "material";
  range: StatisticsRange;
  tab: ReadingMaterialTab;
  search: string;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  items: ReadingRankingItem[];
  timing: StatisticsTiming;
};

export type ReadingFullSetRankingItem = {
  fullSetId: string;
  title: string;
  occurrenceDate: string | null;
  sourceLabel: string | null;
  rank: number | null;
  participantCount: number;
  practiceCount: number;
  firstSampleStudents: number;
  firstValidStudents: number;
  firstAccuracy: number | null;
  sampleState: ReadingSampleState;
};

export type ReadingFullSetRankingResponse = {
  kind: "full-set";
  range: StatisticsRange;
  tab: "full-set";
  search: string;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  validFullSetCount: number;
  items: ReadingFullSetRankingItem[];
  timing: StatisticsTiming;
};

export type ReadingRankingResponse =
  | ReadingMaterialRankingResponse
  | ReadingFullSetRankingResponse;

export type ReadingMaterialCategory = {
  category: string;
  rank: number | null;
  studentCount: number;
  firstAttemptCount: number;
  sampledItemCount: number;
  bankItemCount: number;
  correctPoints: number;
  totalPoints: number;
  accuracy: number | null;
  sampleState: "ranked" | "insufficient";
};

export type ReadingQuestionCategory = {
  category: string;
  rank: number | null;
  studentCount: number;
  validAnswers: number;
  correctAnswers: number;
  sampledQuestionCount: number;
  bankQuestionCount: number;
  accuracy: number | null;
  sampleState: "ranked" | "insufficient";
};

export type ReadingSpecialtySummary = {
  practiceCount: number;
  elapsedSeconds: number;
  correctPoints: number;
  totalPoints: number;
  accuracy: number | null;
};

export type ReadingMaterialCategoryAnalysis = {
  kind: "material-categories";
  tab: "ctw" | "rdl" | "rap";
  dimension: "theme" | "material_type";
  minStudents: number;
  categories: ReadingMaterialCategory[];
  timing: StatisticsTiming;
};

export type ReadingQuestionCategoryAnalysis = {
  kind: "question-categories";
  tab: "rap";
  dimension: "question_category";
  minStudents: number;
  categories: ReadingQuestionCategory[];
  specialty: ReadingSpecialtySummary;
  timing: StatisticsTiming;
};

export type ReadingFullSetTypePerformance = {
  practiceType: ReadingMaterialTab;
  studentCount: number;
  fullSetCount: number;
  correctPoints: number;
  totalPoints: number;
  accuracy: number | null;
  sampleState: "ranked" | "insufficient";
};

export type ReadingFullSetTypeAnalysis = {
  kind: "full-set-types";
  tab: "full-set";
  minStudents: number;
  validFullSetCount: number;
  types: ReadingFullSetTypePerformance[];
  timing: StatisticsTiming;
};

export type ReadingAnalysisResponse =
  | ReadingMaterialCategoryAnalysis
  | ReadingQuestionCategoryAnalysis
  | ReadingFullSetTypeAnalysis;

export type ReadingCategoryRankingItem = {
  itemId: string;
  displayNumber: string;
  title: string;
  firstSeenDate: string | null;
  category: string;
  rank: number | null;
  firstSampleStudents: number;
  firstValidStudents: number;
  firstAccuracy: number | null;
};

export type ReadingQuestionRankingItem = {
  itemId: string;
  displayNumber: string;
  itemTitle: string;
  questionId: string;
  pointIdentity: string;
  questionOrder: number;
  prompt: string;
  rank: number | null;
  validAnswers: number;
  correctAnswers: number;
  studentCount: number;
  accuracy: number | null;
};

export type ReadingMaterialCategoryDetailResponse = {
  kind: "material-category";
  range: StatisticsRange;
  tab: ReadingMaterialTab;
  dimension: "theme" | "material_type";
  /** Null on ranking-only pages; the client keeps the summary from page 1. */
  category: ReadingMaterialCategory | null;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  items: ReadingCategoryRankingItem[];
  timing: StatisticsTiming;
};

export type ReadingQuestionCategoryDetailResponse = {
  kind: "question-category";
  range: StatisticsRange;
  tab: "rap";
  dimension: "question_category";
  /** Null on ranking-only pages; the client keeps the summary from page 1. */
  category: ReadingQuestionCategory | null;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  items: ReadingQuestionRankingItem[];
  timing: StatisticsTiming;
};

export type ReadingCategoryDetailResponse =
  | ReadingMaterialCategoryDetailResponse
  | ReadingQuestionCategoryDetailResponse;

/* ------------------------------------------------------------------------- */
/* Phase 5 material / question / Full Set detail                             */
/* ------------------------------------------------------------------------- */

export type ReadingPointKind = "ctw-slot" | "reading-question";

export type ReadingQuestionKind =
  | "ctw"
  | "rdl"
  | "rap_multiple_choice"
  | "rap_sentence_insertion"
  | "rap_sentence_selection";

export type ReadingDetailContext = "material" | "rap-category";

export type ReadingMaterialDetailSource = "ranking" | "category" | "full-set";

export type ReadingMaterialSummary = {
  itemId: string;
  tab: ReadingMaterialTab;
  displayNumber: string;
  title: string;
  firstSeenDate: string | null;
  category: string;
  materialType: string | null;
  instruction: string | null;
  questionCount: number;
  scoringPointCount: number;
};

export type ReadingMaterialOverview = {
  firstSampleStudents: number;
  firstValidStudents: number;
  firstAccuracy: number | null;
  firstAverageElapsedSeconds: number | null;
  firstTimedStudents: number;
  participantCount: number;
  practiceCount: number;
};

export type ReadingPointSampleState =
  | "scored"
  | "no-valid-answers"
  | "missing-answers"
  | "no-records";

export type ReadingMaterialPointItem = {
  pointIdentity: string;
  questionIdentity: string;
  questionId: string;
  slotId: string | null;
  pointKind: ReadingPointKind;
  questionType: ReadingQuestionKind;
  label: string;
  questionOrder: number;
  pointOrder: number;
  prompt: string;
  questionCategory: string | null;
  correctAnswerLabel: string;
  validAnswers: number;
  correctAnswers: number;
  wrongAnswers: number;
  studentCount: number;
  answerRows: number;
  unansweredAnswers: number;
  ungradedAnswers: number;
  missingAnswers: number;
  accuracy: number | null;
  sampleState: ReadingPointSampleState;
};

export type ReadingMaterialDetailResponse = {
  range: StatisticsRange;
  tab: ReadingMaterialTab;
  material: ReadingMaterialSummary;
  overview: ReadingMaterialOverview;
  points: ReadingMaterialPointItem[];
  timing: StatisticsTiming;
};

export type ReadingOptionView = {
  optionId: string;
  optionOrder: number;
  label: string;
  text: string;
  isCorrect: boolean;
};

export type ReadingCtwSlotView = {
  slotId: string;
  slotOrder: number;
  paragraphId: string;
  answer: string;
  prefix: string;
  displayText: string;
  missingText: string;
  isTarget: boolean;
};

export type ReadingRapAnchorView = {
  anchorId: string;
  anchorOrder: number;
  label: string;
  previousSentence: string | null;
  nextSentence: string | null;
  isCorrect: boolean;
};

export type ReadingRapSentenceView = {
  sentenceId: string;
  sentenceOrder: number;
  text: string;
  isCorrect: boolean;
};

export type ReadingRapParagraphView = {
  paragraphId: string;
  paragraphOrder: number;
  text: string;
  isTarget: boolean;
  sentences: ReadingRapSentenceView[];
};

export type ReadingMaterialContentView = {
  title: string;
  materialType: string | null;
  instruction: string | null;
  imageUrl: string | null;
};

export type ReadingQuestionContentView = {
  pointIdentity: string;
  questionIdentity: string;
  questionId: string;
  slotId: string | null;
  pointKind: ReadingPointKind;
  questionType: ReadingQuestionKind;
  label: string;
  questionOrder: number;
  pointOrder: number;
  prompt: string;
  questionCategory: string | null;
  correctAnswerLabel: string;
  correctAnswerDetail: string | null;
  options: ReadingOptionView[];
  ctwParagraphs: Array<{
    paragraphId: string;
    paragraphOrder: number;
    rawText: string;
  }>;
  ctwSlots: ReadingCtwSlotView[];
  material: ReadingMaterialContentView | null;
  passage: {
    title: string;
    paragraphs: ReadingRapParagraphView[];
  } | null;
  insertSentence: string | null;
  anchors: ReadingRapAnchorView[];
  targetParagraphId: string | null;
  correctSentenceText: string | null;
};

export type ReadingQuestionStats = {
  context: ReadingDetailContext;
  category: string | null;
  minStudents: number | null;
  validAnswers: number;
  correctAnswers: number;
  wrongAnswers: number;
  studentCount: number;
  accuracy: number | null;
  rank: number | null;
  answerRows: number;
  unansweredAnswers: number;
  ungradedAnswers: number;
  unparseableWrongAnswers: number;
  missingAnswers: number;
  sampleState: ReadingPointSampleState;
};

export type ReadingQuestionDetailResponse = {
  range: StatisticsRange;
  tab: ReadingMaterialTab;
  context: ReadingDetailContext;
  category: string | null;
  material: ReadingMaterialSummary;
  question: ReadingQuestionContentView;
  stats: ReadingQuestionStats;
  timing: StatisticsTiming;
};

export type ReadingErrorAnswerSelection = "all" | "first";

export type ReadingErrorAnswerGroup = {
  answerGroupKey: string;
  answerKind: string;
  rawAnswer: string;
  answerCount: number;
  studentCount: number;
  rawVariantCount: number;
  /** Distinct valid students for this point/range/selection. */
  participantCount: number;
};

export type ReadingErrorAnswersResponse = {
  range: StatisticsRange;
  selection: ReadingErrorAnswerSelection;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  participantCount: number;
  groups: ReadingErrorAnswerGroup[];
  timing: StatisticsTiming;
};

export type ReadingErrorAnswerStudent = {
  studentId: string;
  displayName: string;
  account: string | null;
  submitCount: number;
};

export type ReadingErrorAnswerStudentsResponse = {
  range: StatisticsRange;
  selection: ReadingErrorAnswerSelection;
  answerGroupKey: string;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  students: ReadingErrorAnswerStudent[];
  timing: StatisticsTiming;
};

export type ReadingFullSetDetailGroup = {
  module: "m1" | "m2";
  sourceOrder: number;
  occurrenceId: string;
  itemId: string;
  practiceType: ReadingMaterialTab;
  displayNumber: string;
  title: string;
  sourceQuestionStart: number;
  sourceQuestionEnd: number;
  expectedPoints: number;
  firstSetStudents: number;
  typeValidStudents: number;
  validStudents: number;
  correctPoints: number;
  totalPoints: number;
  accuracy: number | null;
};

export type ReadingFullSetDetailResponse = {
  range: StatisticsRange;
  fullSet: {
    fullSetId: string;
    title: string;
    occurrenceDate: string | null;
    sourceLabel: string | null;
  };
  overview: {
    firstSampleStudents: number;
    firstValidStudents: number;
    firstAccuracy: number | null;
    participantCount: number;
    practiceCount: number;
  };
  types: ReadingFullSetTypePerformance[];
  groups: ReadingFullSetDetailGroup[];
  timing: StatisticsTiming;
};

export type { AdminStudentSearchItem };
