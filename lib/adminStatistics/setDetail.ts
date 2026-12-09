/**
 * Pure Phase 3 mapping helpers shared by the set detail, question detail and
 * their tests. Every number comes from a database aggregate; this module only
 * converts PostgREST string/number values and merges the current catalogue
 * content with those aggregates.
 */

import {
  buildSentenceDisplay,
  splitTextItems
} from "../questionText.ts";
import { parseGrammarTags } from "../grammarPractice.ts";
import { toCount, toFiniteNumber } from "./format.ts";
import type {
  BasErrorAnswerGroup,
  BasErrorAnswerStudent,
  BasQuestionContent,
  BasQuestionStats,
  BasSetQuestionItem,
  BasSetQuestionSampleState
} from "./types.ts";

export type BasQuestionPerformanceRow = {
  item_id: string;
  practice_type?: string | null;
  question_identity: string;
  point_identity: string;
  question_order?: number | string | null;
  point_order?: number | string | null;
  expected_points?: number | string | null;
  observed_points?: number | string | null;
  answer_rows: number | string | null;
  valid_answers: number | string | null;
  correct_answers: number | string | null;
  student_count: number | string | null;
  unanswered_answers: number | string | null;
  ungraded_answers: number | string | null;
  accuracy: number | string | null;
  sample_scope?: string | null;
};

export type BasGrammarQuestionDetailRow = {
  item_id: string;
  question_identity: string;
  question_order?: number | string | null;
  prompt?: string | null;
  valid_answers: number | string | null;
  correct_answers: number | string | null;
  student_count: number | string | null;
  accuracy: number | string | null;
  accuracy_rank: number | string | null;
  answer_rows: number | string | null;
  unanswered_answers: number | string | null;
  ungraded_answers: number | string | null;
};

export type BasSetFirstElapsedRow = {
  first_timed_students: number | string | null;
  first_elapsed_seconds: number | string | null;
  first_average_elapsed_seconds: number | string | null;
};

export type BasErrorAnswerRpcRow = {
  answer_group_key: string | null;
  raw_answer?: string | null;
  raw_variant_count: number | string | null;
  answer_count: number | string | null;
  student_count: number | string | null;
  participant_count: number | string | null;
  total_count: number | string | null;
};

export type BasErrorAnswerStudentRpcRow = {
  student_id: string;
  display_name: string | null;
  account: string | null;
  submit_count: number | string | null;
  total_count: number | string | null;
};

export type BasQuestionContentRow = {
  questionId: string;
  questionOrder: number;
  prompt: string | null;
  sentenceTemplate: string | null;
  optionsText: string | null;
  correctOrderText: string | null;
  distractorsText: string | null;
  finalSentence: string | null;
  grammarTagsText: string | null;
};

export function buildBasQuestionContent(input: {
  itemId: string;
  title: string;
  displayNumber: string | null;
  sourceSetId: string | null;
  logicalQuestionOrder: number | null;
  row: BasQuestionContentRow;
}): BasQuestionContent {
  const row = input.row;
  const questionOrder = input.logicalQuestionOrder ?? row.questionOrder;
  const questionIdentity = input.logicalQuestionOrder === null
    ? `q:${row.questionId}`
    : `q:${String(input.logicalQuestionOrder).padStart(2, "0")}`;
  const finalSentence = normalizeInline(row.finalSentence);
  const correctOrderText = normalizeInline(row.correctOrderText);
  const correctSentence = finalSentence || buildSentenceDisplay(
    row.sentenceTemplate,
    row.correctOrderText,
    ""
  );

  return {
    itemId: input.itemId,
    title: input.title,
    displayNumber: input.displayNumber,
    sourceSetId: input.sourceSetId,
    questionIdentity,
    questionOrder,
    prompt: normalizeInline(row.prompt),
    sentenceTemplate: row.sentenceTemplate ?? "",
    options: splitTextItems(row.optionsText),
    distractors: splitTextItems(row.distractorsText),
    correctOrderText,
    correctSentence,
    grammarTags: parseGrammarTags(row.grammarTagsText)
  };
}

export function mapBasSetQuestion(input: {
  content: BasQuestionContent;
  stats: BasQuestionPerformanceRow | undefined;
  firstSampleStudents: number;
}): BasSetQuestionItem {
  const stats = input.stats;
  const validAnswers = toCount(stats?.valid_answers);
  const correctAnswers = toCount(stats?.correct_answers);
  const wrongAnswers = Math.max(0, validAnswers - correctAnswers);
  const answerRows = toCount(stats?.answer_rows);
  const unansweredAnswers = toCount(stats?.unanswered_answers);
  const ungradedAnswers = toCount(stats?.ungraded_answers);
  const missingAnswers = Math.max(0, input.firstSampleStudents - answerRows);

  return {
    questionIdentity: input.content.questionIdentity,
    questionOrder: toCount(stats?.question_order) || input.content.questionOrder,
    prompt: input.content.prompt,
    correctSentence: input.content.correctSentence,
    validAnswers,
    correctAnswers,
    wrongAnswers,
    studentCount: toCount(stats?.student_count),
    answerRows,
    unansweredAnswers,
    ungradedAnswers,
    missingAnswers,
    accuracy: toFiniteNumber(stats?.accuracy),
    sampleState: basQuestionSampleState({
      validAnswers,
      answerRows,
      missingAnswers
    })
  };
}

export function mapFormalQuestionStats(input: {
  row: BasQuestionPerformanceRow | undefined;
  firstSampleStudents: number;
}): BasQuestionStats {
  const row = input.row;
  const validAnswers = toCount(row?.valid_answers);
  const correctAnswers = toCount(row?.correct_answers);
  const answerRows = toCount(row?.answer_rows);
  const missingAnswers = Math.max(0, input.firstSampleStudents - answerRows);

  return {
    context: "set",
    category: null,
    minStudents: null,
    validAnswers,
    correctAnswers,
    wrongAnswers: Math.max(0, validAnswers - correctAnswers),
    studentCount: toCount(row?.student_count),
    accuracy: toFiniteNumber(row?.accuracy),
    rank: null,
    answerRows,
    unansweredAnswers: toCount(row?.unanswered_answers),
    ungradedAnswers: toCount(row?.ungraded_answers),
    missingAnswers,
    sampleState: basQuestionSampleState({
      validAnswers,
      answerRows,
      missingAnswers
    })
  };
}

export function mapGrammarQuestionStats(input: {
  row: BasGrammarQuestionDetailRow | undefined;
  category: string;
  minStudents: number;
}): BasQuestionStats {
  const row = input.row;
  const validAnswers = toCount(row?.valid_answers);
  const correctAnswers = toCount(row?.correct_answers);
  const answerRows = toCount(row?.answer_rows);
  const rankValue = toFiniteNumber(row?.accuracy_rank);

  return {
    context: "grammar",
    category: input.category,
    minStudents: input.minStudents,
    validAnswers,
    correctAnswers,
    wrongAnswers: Math.max(0, validAnswers - correctAnswers),
    studentCount: toCount(row?.student_count),
    accuracy: toFiniteNumber(row?.accuracy),
    rank: rankValue === null ? null : Math.max(1, Math.round(rankValue)),
    answerRows,
    unansweredAnswers: toCount(row?.unanswered_answers),
    ungradedAnswers: toCount(row?.ungraded_answers),
    missingAnswers: 0,
    sampleState: basQuestionSampleState({
      validAnswers,
      answerRows,
      missingAnswers: 0
    })
  };
}

export function basQuestionSampleState(input: {
  validAnswers: number;
  answerRows: number;
  missingAnswers: number;
}): BasSetQuestionSampleState {
  if (input.validAnswers > 0) return "scored";
  if (input.answerRows > 0) return "no-valid-answers";
  if (input.missingAnswers > 0) return "missing-answers";
  return "no-records";
}

export function mapBasErrorAnswerGroup(
  row: BasErrorAnswerRpcRow
): BasErrorAnswerGroup | null {
  const key = row.answer_group_key?.trim();
  if (!key) return null;
  return {
    answerGroupKey: key,
    answerCount: toCount(row.answer_count),
    studentCount: toCount(row.student_count),
    rawVariantCount: toCount(row.raw_variant_count),
    participantCount: toCount(row.participant_count)
  };
}

export function mapBasErrorAnswerStudent(
  row: BasErrorAnswerStudentRpcRow
): BasErrorAnswerStudent {
  return {
    studentId: String(row.student_id),
    displayName: row.display_name?.trim() || row.account?.trim() || "未命名学生",
    account: row.account ?? null,
    submitCount: toCount(row.submit_count)
  };
}

function normalizeInline(value: string | null | undefined) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}
