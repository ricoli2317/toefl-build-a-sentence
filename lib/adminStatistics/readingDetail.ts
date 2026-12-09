/**
 * Pure Phase 5 mapping helpers for Reading material, question and Full Set
 * detail. Every statistic is a database aggregate; this module only normalizes
 * PostgREST values, joins current content metadata and builds display labels.
 */

import { toCount, toFiniteNumber } from "./format.ts";
import { READING_MIN_STUDENTS } from "./reading.ts";
import type { GroupActivityRow } from "./ranking.ts";
import type { ReadingQuestionType } from "../reading/types.ts";
import type {
  ReadingDetailContext,
  ReadingErrorAnswerGroup,
  ReadingErrorAnswerStudent,
  ReadingFullSetDetailGroup,
  ReadingMaterialDetailResponse,
  ReadingMaterialPointItem,
  ReadingMaterialTab,
  ReadingPointSampleState,
  ReadingQuestionContentView,
  ReadingQuestionKind,
  ReadingQuestionStats
} from "./readingTypes.ts";

const READING_QUESTION_KINDS: ReadingQuestionKind[] = [
  "ctw",
  "rdl",
  "rap_multiple_choice",
  "rap_sentence_insertion",
  "rap_sentence_selection"
];

export type ReadingPointMetadataRow = {
  pointIdentity: string;
  questionIdentity: string;
  questionId: string;
  slotId: string | null;
  pointKind: "ctw-slot" | "reading-question";
  questionType: ReadingQuestionKind;
  label: string;
  questionOrder: number;
  pointOrder: number;
  prompt: string;
  questionCategory: string | null;
  correctAnswerLabel: string;
};

export type ReadingQuestionDetailRpcRow = {
  item_id: string;
  point_identity: string;
  question_identity: string | null;
  question_order: number | string | null;
  point_order: number | string | null;
  sample_context: string;
  category: string | null;
  valid_answers: number | string | null;
  correct_answers: number | string | null;
  wrong_answers: number | string | null;
  student_count: number | string | null;
  accuracy: number | string | null;
  accuracy_rank: number | string | null;
  answer_rows: number | string | null;
  unanswered_answers: number | string | null;
  ungraded_answers: number | string | null;
  unparseable_wrong_answers: number | string | null;
  first_sample_students: number | string | null;
};

export type ReadingErrorAnswerRpcRow = {
  answer_group_key: string | null;
  answer_kind?: string | null;
  raw_answer?: string | null;
  raw_variant_count: number | string | null;
  answer_count: number | string | null;
  student_count: number | string | null;
  participant_count: number | string | null;
  total_count: number | string | null;
};

export type ReadingErrorAnswerStudentRpcRow = {
  student_id: string;
  display_name: string | null;
  account: string | null;
  submit_count: number | string | null;
  total_count: number | string | null;
};

export type ReadingFullSetGroupRpcRow = {
  source_module: string;
  source_order: number | string | null;
  occurrence_id: string;
  item_id: string;
  practice_type: string;
  source_question_start: number | string | null;
  source_question_end: number | string | null;
  expected_points: number | string | null;
  first_set_students: number | string | null;
  type_valid_students: number | string | null;
  valid_students: number | string | null;
  correct_points: number | string | null;
  total_points: number | string | null;
  accuracy: number | string | null;
};

export function isReadingQuestionKind(value: unknown): value is ReadingQuestionKind {
  return typeof value === "string" && READING_QUESTION_KINDS.includes(value as ReadingQuestionKind);
}

export function readingPointIdentityForQuestion(questionId: string): string {
  return `q:${questionId}`;
}

export function readingCtwPointIdentity(questionId: string, slotId: string): string {
  return `q:${questionId}:${slotId}`;
}

export function normalizeReadingPointIdentity(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.startsWith("q:") ? trimmed : `q:${trimmed}`;
}

export function isCtwSlotPointIdentity(value: string): boolean {
  return /^q:[^:]+:.+$/.test(value.trim());
}

export function readingPointSampleState(input: {
  validAnswers: number;
  answerRows: number;
  missingAnswers: number;
}): ReadingPointSampleState {
  if (input.validAnswers > 0) return "scored";
  if (input.answerRows > 0) return "no-valid-answers";
  if (input.missingAnswers > 0) return "missing-answers";
  return "no-records";
}

export function readingQuestionTypeLabel(questionType: ReadingQuestionKind): string {
  switch (questionType) {
    case "ctw":
      return "Complete the Words";
    case "rdl":
      return "Read in Daily Life";
    case "rap_multiple_choice":
      return "RAP 选择题";
    case "rap_sentence_insertion":
      return "RAP 句子插入题";
    case "rap_sentence_selection":
      return "RAP 选句题";
  }
}

export function readingPointLabel(input: {
  pointKind: "ctw-slot" | "reading-question";
  pointOrder: number;
}): string {
  return input.pointKind === "ctw-slot"
    ? `第 ${input.pointOrder} 空`
    : `第 ${input.pointOrder} 题`;
}

export function optionLabel(optionOrder: number): string {
  return optionOrder >= 1 && optionOrder <= 26
    ? String.fromCharCode(64 + optionOrder)
    : String(optionOrder);
}

export function mapReadingMaterialOverview(
  activity: GroupActivityRow | undefined,
  elapsed: {
    first_timed_students?: number | string | null;
    first_average_elapsed_seconds?: number | string | null;
  } | undefined
): ReadingMaterialDetailResponse["overview"] {
  const firstSampleStudents = toCount(activity?.first_sample_students);
  const firstValidStudents = toCount(activity?.first_valid_students);
  return {
    firstSampleStudents,
    firstValidStudents,
    firstAccuracy: toFiniteNumber(activity?.first_accuracy),
    firstAverageElapsedSeconds: toFiniteNumber(
      elapsed?.first_average_elapsed_seconds
    ),
    firstTimedStudents: toCount(elapsed?.first_timed_students),
    participantCount: toCount(activity?.participant_count),
    practiceCount: toCount(activity?.complete_attempt_count)
  };
}

export function mapReadingMaterialPoint(input: {
  content: ReadingPointMetadataRow;
  stats: {
    valid_answers?: number | string | null;
    correct_answers?: number | string | null;
    student_count?: number | string | null;
    answer_rows?: number | string | null;
    unanswered_answers?: number | string | null;
    ungraded_answers?: number | string | null;
    accuracy?: number | string | null;
  } | undefined;
  firstSampleStudents: number;
}): ReadingMaterialPointItem {
  const validAnswers = toCount(input.stats?.valid_answers);
  const correctAnswers = toCount(input.stats?.correct_answers);
  const answerRows = toCount(input.stats?.answer_rows);
  const missingAnswers = Math.max(0, input.firstSampleStudents - answerRows);
  return {
    pointIdentity: input.content.pointIdentity,
    questionIdentity: input.content.questionIdentity,
    questionId: input.content.questionId,
    slotId: input.content.slotId,
    pointKind: input.content.pointKind,
    questionType: input.content.questionType,
    label: input.content.label,
    questionOrder: input.content.questionOrder,
    pointOrder: input.content.pointOrder,
    prompt: input.content.prompt,
    questionCategory: input.content.questionCategory,
    correctAnswerLabel: input.content.correctAnswerLabel,
    validAnswers,
    correctAnswers,
    wrongAnswers: Math.max(0, validAnswers - correctAnswers),
    studentCount: toCount(input.stats?.student_count),
    answerRows,
    unansweredAnswers: toCount(input.stats?.unanswered_answers),
    ungradedAnswers: toCount(input.stats?.ungraded_answers),
    missingAnswers,
    accuracy: toFiniteNumber(input.stats?.accuracy),
    sampleState: readingPointSampleState({
      validAnswers,
      answerRows,
      missingAnswers
    })
  };
}

export function mapReadingQuestionStats(input: {
  row: ReadingQuestionDetailRpcRow | undefined;
  context: ReadingDetailContext;
  category: string | null;
  minStudents: number | null;
}): ReadingQuestionStats {
  const row = input.row;
  const validAnswers = toCount(row?.valid_answers);
  const correctAnswers = toCount(row?.correct_answers);
  const answerRows = toCount(row?.answer_rows);
  const missingAnswers = input.context === "material"
    ? Math.max(0, toCount(row?.first_sample_students) - answerRows)
    : 0;
  const rank = input.context === "rap-category"
    ? toFiniteNumber(row?.accuracy_rank)
    : null;
  return {
    context: input.context,
    category: input.category,
    minStudents: input.minStudents,
    validAnswers,
    correctAnswers,
    wrongAnswers: Math.max(0, validAnswers - correctAnswers),
    studentCount: toCount(row?.student_count),
    accuracy: toFiniteNumber(row?.accuracy),
    rank: rank === null ? null : Math.max(1, Math.round(rank)),
    answerRows,
    unansweredAnswers: toCount(row?.unanswered_answers),
    ungradedAnswers: toCount(row?.ungraded_answers),
    unparseableWrongAnswers: toCount(row?.unparseable_wrong_answers),
    missingAnswers,
    sampleState: readingPointSampleState({
      validAnswers,
      answerRows,
      missingAnswers
    })
  };
}

export function mapReadingErrorAnswerGroup(
  row: ReadingErrorAnswerRpcRow
): ReadingErrorAnswerGroup | null {
  const key = row.answer_group_key?.trim();
  if (!key) return null;
  return {
    answerGroupKey: key,
    answerKind: String(row.answer_kind ?? "").trim(),
    rawAnswer: String(row.raw_answer ?? "").trim(),
    answerCount: toCount(row.answer_count),
    studentCount: toCount(row.student_count),
    rawVariantCount: toCount(row.raw_variant_count),
    participantCount: toCount(row.participant_count)
  };
}

export function mapReadingErrorAnswerStudent(
  row: ReadingErrorAnswerStudentRpcRow
): ReadingErrorAnswerStudent {
  return {
    studentId: String(row.student_id),
    displayName: row.display_name?.trim() || row.account?.trim() || "未命名学生",
    account: row.account ?? null,
    submitCount: toCount(row.submit_count)
  };
}

export function formatReadingErrorAnswerLabel(
  group: ReadingErrorAnswerGroup,
  question: ReadingQuestionContentView | null | undefined
): string {
  if (!question) {
    return group.rawAnswer || group.answerGroupKey;
  }
  if (group.answerKind === "option") {
    const option = question.options.find(
      (candidate) => candidate.optionId === group.answerGroupKey
    );
    return option
      ? `${option.label}. ${option.text}`
      : group.rawAnswer || group.answerGroupKey;
  }
  if (group.answerKind === "insertion_anchor") {
    const anchor = question.anchors.find(
      (candidate) => candidate.anchorId === group.answerGroupKey
    );
    if (!anchor) return group.rawAnswer || group.answerGroupKey;
    return anchor.label.startsWith(`位置 ${anchor.anchorOrder}`)
      ? anchor.label
      : `位置 ${anchor.anchorOrder}${anchor.label ? ` · ${anchor.label}` : ""}`;
  }
  if (group.answerKind === "sentence_selection") {
    const paragraph = question.passage?.paragraphs.find((candidate) =>
      candidate.sentences.some(
        (sentence) => sentence.sentenceId === group.answerGroupKey
      )
    );
    const sentence = paragraph?.sentences.find(
      (candidate) => candidate.sentenceId === group.answerGroupKey
    );
    return sentence
      ? `第 ${paragraph?.paragraphOrder ?? 0} 段第 ${sentence.sentenceOrder} 句：${sentence.text}`
      : group.rawAnswer || group.answerGroupKey;
  }
  return group.rawAnswer || group.answerGroupKey;
}

export function mapReadingFullSetGroupRow(
  row: ReadingFullSetGroupRpcRow,
  lookup: { displayNumber: string; title: string } | undefined
): ReadingFullSetDetailGroup | null {
  if (row.source_module !== "m1" && row.source_module !== "m2") return null;
  if (row.practice_type !== "ctw" && row.practice_type !== "rdl" && row.practice_type !== "rap") {
    return null;
  }
  return {
    module: row.source_module,
    sourceOrder: toCount(row.source_order),
    occurrenceId: row.occurrence_id,
    itemId: row.item_id,
    practiceType: row.practice_type as ReadingMaterialTab,
    displayNumber: lookup?.displayNumber ?? "—",
    title: lookup?.title?.trim() || row.item_id,
    sourceQuestionStart: toCount(row.source_question_start),
    sourceQuestionEnd: toCount(row.source_question_end),
    expectedPoints: toCount(row.expected_points),
    firstSetStudents: toCount(row.first_set_students),
    typeValidStudents: toCount(row.type_valid_students),
    validStudents: toCount(row.valid_students),
    correctPoints: toCount(row.correct_points),
    totalPoints: toCount(row.total_points),
    accuracy: toFiniteNumber(row.accuracy)
  };
}

export function readingDetailMinStudents(context: ReadingDetailContext): number | null {
  return context === "rap-category" ? READING_MIN_STUDENTS : null;
}

export function isReadingQuestionType(
  value: unknown
): value is ReadingQuestionType {
  return value === "ctw"
    || value === "rdl"
    || value === "rap_multiple_choice"
    || value === "rap_sentence_insertion"
    || value === "rap_sentence_selection";
}
