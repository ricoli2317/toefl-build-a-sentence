/**
 * Shared Admin statistics types for the Phase 2 BAS home.
 *
 * Statistics are produced by the Phase 1 PostgreSQL RPCs. The browser only
 * receives paged, aggregated rows; it never receives attempts or answers.
 */

export const STATISTICS_RANGE_KINDS = ["all", "7d", "30d", "90d", "custom"] as const;

export type StatisticsRangeKind = (typeof STATISTICS_RANGE_KINDS)[number];

export type StatisticsRange = {
  kind: StatisticsRangeKind;
  /** Inclusive Beijing calendar date (YYYY-MM-DD), or null for all time. */
  from: string | null;
  /** Inclusive Beijing calendar date (YYYY-MM-DD), or null for all time. */
  to: string | null;
  label: string;
};

export type StatisticsTiming = {
  metadataMs: number;
  rpcMs: number;
  totalMs: number;
};

export type BasRankingSampleState =
  | "ranked"
  | "insufficient"
  | "no-scores"
  | "no-records";

export type BasRankingItem = {
  itemId: string;
  displayNumber: string | null;
  title: string;
  sourceSetId: string | null;
  firstSeenDate: string | null;
  rank: number | null;
  participantCount: number;
  practiceCount: number;
  firstSampleStudents: number;
  firstValidStudents: number;
  firstAccuracy: number | null;
  sampleState: BasRankingSampleState;
};

export type BasRankingResponse = {
  range: StatisticsRange;
  search: string;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  items: BasRankingItem[];
  timing: StatisticsTiming;
};

export type GrammarCategorySampleState = "ranked" | "insufficient";

export type BasGrammarCategory = {
  name: string;
  rank: number | null;
  /** Distinct students with at least one valid answer in this category. */
  studentCount: number;
  validAnswers: number;
  correctAnswers: number;
  accuracy: number | null;
  itemCount: number;
  questionCount: number;
  sampledQuestionCount: number;
  sampleState: GrammarCategorySampleState;
};

export type BasGrammarSpecialtySummary = {
  practiceCount: number;
  sessionPracticeCount: number;
  legacyPracticeCount: number;
  elapsedSeconds: number;
};

export type BasGrammarOverviewResponse = {
  range: StatisticsRange;
  minStudents: number;
  categories: BasGrammarCategory[];
  specialty: BasGrammarSpecialtySummary;
  timing: StatisticsTiming;
};

export type BasGrammarQuestionItem = {
  itemId: string;
  title: string;
  displayNumber: string | null;
  sourceSetId: string | null;
  questionIdentity: string;
  questionOrder: number;
  prompt: string;
  rank: number | null;
  validAnswers: number;
  correctAnswers: number;
  accuracy: number | null;
  studentCount: number;
};

export type BasGrammarCategoryResponse = {
  range: StatisticsRange;
  minStudents: number;
  /** Null on ranking-only pages; the client keeps the summary from page 1. */
  category: BasGrammarCategory | null;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  questions: BasGrammarQuestionItem[];
  timing: StatisticsTiming;
};

export type AdminStudentSearchItem = {
  studentId: string;
  displayName: string;
  account: string | null;
  createdAt: string | null;
};

export type AdminStudentSearchResponse = {
  search: string;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  items: AdminStudentSearchItem[];
  timing: StatisticsTiming;
};

/* ------------------------------------------------------------------------- */
/* Phase 3 BAS set / question detail                                         */
/* ------------------------------------------------------------------------- */

export type BasSetQuestionSampleState =
  | "scored"
  | "no-valid-answers"
  | "missing-answers"
  | "no-records";

export type BasSetSummary = {
  itemId: string;
  displayNumber: string | null;
  title: string;
  firstSeenDate: string | null;
  canonicalSetId: string | null;
  sourceSetIds: string[];
};

export type BasSetOverview = {
  participantCount: number;
  practiceCount: number;
  firstSampleStudents: number;
  firstValidStudents: number;
  firstAccuracy: number | null;
  firstAverageElapsedSeconds: number | null;
  firstTimedStudents: number;
};

export type BasSetQuestionItem = {
  questionIdentity: string;
  questionOrder: number;
  prompt: string;
  correctSentence: string;
  validAnswers: number;
  correctAnswers: number;
  wrongAnswers: number;
  studentCount: number;
  answerRows: number;
  unansweredAnswers: number;
  ungradedAnswers: number;
  missingAnswers: number;
  accuracy: number | null;
  sampleState: BasSetQuestionSampleState;
};

export type BasSetDetailResponse = {
  range: StatisticsRange;
  set: BasSetSummary;
  overview: BasSetOverview;
  questions: BasSetQuestionItem[];
  timing: StatisticsTiming;
};

export type BasQuestionStatisticsContext = "set" | "grammar";

export type BasItemContentRecord = {
  summary: BasSetSummary;
  sourceIds: string[];
  sourceSetIds: string[];
  questions: BasQuestionContent[];
};

export type BasQuestionContent = {
  itemId: string;
  title: string;
  displayNumber: string | null;
  sourceSetId: string | null;
  questionIdentity: string;
  questionOrder: number;
  prompt: string;
  sentenceTemplate: string;
  options: string[];
  distractors: string[];
  correctOrderText: string;
  correctSentence: string;
  grammarTags: string[];
};

export type BasQuestionStats = {
  context: BasQuestionStatisticsContext;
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
  missingAnswers: number;
  sampleState: BasSetQuestionSampleState;
};

export type BasQuestionDetailResponse = {
  range: StatisticsRange;
  context: BasQuestionStatisticsContext;
  category: string | null;
  question: BasQuestionContent;
  stats: BasQuestionStats;
  timing: StatisticsTiming;
};

export type BasErrorAnswerSelection = "all" | "first";

export type BasErrorAnswerGroup = {
  answerGroupKey: string;
  answerCount: number;
  studentCount: number;
  rawVariantCount: number;
  /** Distinct valid students for this question/range/selection. */
  participantCount: number;
};

export type BasErrorAnswersResponse = {
  range: StatisticsRange;
  selection: BasErrorAnswerSelection;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  /** Zero when the page has no wrong groups; see the note in the response. */
  participantCount: number;
  groups: BasErrorAnswerGroup[];
  timing: StatisticsTiming;
};

export type BasErrorAnswerStudent = {
  studentId: string;
  displayName: string;
  account: string | null;
  submitCount: number;
};

export type BasErrorAnswerStudentsResponse = {
  range: StatisticsRange;
  selection: BasErrorAnswerSelection;
  answerGroupKey: string;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  students: BasErrorAnswerStudent[];
  timing: StatisticsTiming;
};
