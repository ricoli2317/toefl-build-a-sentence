import type { SupabaseClient } from "@supabase/supabase-js";
import { BAS_GRAMMAR_MIN_STUDENTS } from "./basGrammar.server.ts";
import { roundMilliseconds } from "./query.ts";
import { toCount, toFiniteNumber } from "./format.ts";
import { mapBasRankingRow, type GroupActivityRow } from "./ranking.ts";
import {
  buildBasQuestionContent,
  mapBasErrorAnswerGroup,
  mapBasErrorAnswerStudent,
  mapBasSetQuestion,
  mapFormalQuestionStats,
  mapGrammarQuestionStats,
  type BasErrorAnswerRpcRow,
  type BasErrorAnswerStudentRpcRow,
  type BasGrammarQuestionDetailRow,
  type BasQuestionContentRow,
  type BasQuestionPerformanceRow,
  type BasSetFirstElapsedRow
} from "./setDetail.ts";
import type {
  BasErrorAnswerGroup,
  BasErrorAnswerSelection,
  BasErrorAnswersResponse,
  BasErrorAnswerStudentsResponse,
  BasItemContentRecord,
  BasQuestionContent,
  BasQuestionDetailResponse,
  BasQuestionStatisticsContext,
  BasSetDetailResponse,
  BasSetSummary,
  StatisticsRange
} from "./types.ts";

export const BAS_SET_ERROR_PAGE_SIZE = 10;
export const BAS_ERROR_STUDENT_PAGE_SIZE = 20;

type PracticeItemRow = {
  item_id: string;
  display_number: string | null;
  display_title: string | null;
  first_seen_date: string | null;
};

type PracticeSourceRow = {
  source_id: string;
  source_set_id: string | null;
  is_canonical: boolean | null;
};

type PracticeMapRow = {
  source_question_id: string;
  logical_question_order: number | string | null;
};

type QuestionRow = {
  question_id: string;
  set_id: string | null;
  set_title: string | null;
  question_order: number | string | null;
  prompt: string | null;
  sentence_template: string | null;
  options_text: string | null;
  correct_order_text: string | null;
  distractors_text: string | null;
  final_sentence: string | null;
  grammar_tags_text: string | null;
};

type ItemContentRecord = BasItemContentRecord & {
  sourceIds: string[];
  sourceSetIds: string[];
};

/**
 * Loads only the current logical item's catalogue rows. Set/question detail
 * never reads the whole question bank: one item, its sources, the canonical
 * source mapping and at most that source set's ten questions.
 */
export async function loadBasItemContent(
  db: SupabaseClient,
  itemId: string
): Promise<ItemContentRecord | null> {
  const [itemResult, sourcesResult] = await Promise.all([
    db
      .from("practice_items")
      .select("item_id,display_number,display_title,first_seen_date")
      .eq("item_id", itemId)
      .eq("task_type", "build_sentence")
      .maybeSingle(),
    db
      .from("practice_item_sources")
      .select("source_id,source_set_id,is_canonical")
      .eq("item_id", itemId)
      .eq("task_type", "build_sentence")
      .order("is_canonical", { ascending: false })
      .order("source_id", { ascending: true })
  ]);
  if (itemResult.error) throw new Error(`practice_items: ${itemResult.error.message}`);
  if (sourcesResult.error) {
    throw new Error(`practice_item_sources: ${sourcesResult.error.message}`);
  }
  if (!itemResult.data) return null;

  const item = itemResult.data as PracticeItemRow;
  const sources = (sourcesResult.data ?? []) as PracticeSourceRow[];
  const canonicalSource =
    sources.find((source) => Boolean(source.is_canonical)) ?? sources[0] ?? null;
  const sourceIds = sources.map((source) => source.source_id);
  const sourceSetIds = uniqueSorted(
    sources
      .map((source) => source.source_set_id)
      .filter((value): value is string => Boolean(value))
  );

  let mappingRows: PracticeMapRow[] = [];
  let questionRows: QuestionRow[] = [];
  if (canonicalSource) {
    const [mappingResult, questionResult] = await Promise.all([
      db
        .from("practice_item_question_map")
        .select("source_question_id,logical_question_order")
        .eq("source_id", canonicalSource.source_id)
        .order("logical_question_order", { ascending: true }),
      canonicalSource.source_set_id
        ? db
            .from("questions")
            .select(QUESTION_COLUMNS)
            .eq("set_id", canonicalSource.source_set_id)
            .order("question_order", { ascending: true })
        : Promise.resolve({ data: [], error: null })
    ]);
    if (mappingResult.error) {
      throw new Error(`practice_item_question_map: ${mappingResult.error.message}`);
    }
    if (questionResult.error) {
      throw new Error(`questions: ${questionResult.error.message}`);
    }
    mappingRows = (mappingResult.data ?? []) as PracticeMapRow[];
    questionRows = (questionResult.data ?? []) as unknown as QuestionRow[];

    if (questionRows.length === 0 && mappingRows.length > 0) {
      const mappedIds = mappingRows.map((row) => row.source_question_id);
      const fallbackResult = await db
        .from("questions")
        .select(QUESTION_COLUMNS)
        .in("question_id", mappedIds)
        .order("question_order", { ascending: true });
      if (fallbackResult.error) {
        throw new Error(`questions: ${fallbackResult.error.message}`);
      }
      questionRows = (fallbackResult.data ?? []) as unknown as QuestionRow[];
    }
  }

  const orderByQuestionId = new Map<string, number>();
  for (const mapping of mappingRows) {
    const order = toFiniteNumber(mapping.logical_question_order);
    if (order !== null) orderByQuestionId.set(mapping.source_question_id, order);
  }

  const title =
    item.display_title?.trim() ||
    questionRows[0]?.set_title?.trim() ||
    canonicalSource?.source_set_id ||
    item.display_number?.trim() ||
    item.item_id;
  const summary: BasSetSummary = {
    itemId: item.item_id,
    displayNumber: item.display_number,
    title,
    firstSeenDate: item.first_seen_date,
    canonicalSetId: canonicalSource?.source_set_id ?? null,
    sourceSetIds
  };

  const byIdentity = new Map<string, BasQuestionContent>();
  for (const row of questionRows) {
    const logicalOrder = orderByQuestionId.get(row.question_id) ?? null;
    const content = buildBasQuestionContent({
      itemId: item.item_id,
      title,
      displayNumber: item.display_number,
      sourceSetId: canonicalSource?.source_set_id ?? null,
      logicalQuestionOrder: logicalOrder,
      row: toQuestionContentRow(row)
    });
    if (!byIdentity.has(content.questionIdentity)) {
      byIdentity.set(content.questionIdentity, content);
    }
  }

  const questions = Array.from(byIdentity.values()).sort((left, right) =>
    left.questionOrder - right.questionOrder ||
    left.questionIdentity.localeCompare(right.questionIdentity)
  );

  return {
    summary,
    sourceIds,
    sourceSetIds,
    questions
  };
}

export async function loadBasQuestionContent(
  db: SupabaseClient,
  itemId: string,
  questionIdentity: string
): Promise<{ record: ItemContentRecord; question: BasQuestionContent } | null> {
  const record = await loadBasItemContent(db, itemId);
  if (!record) return null;

  const direct = record.questions.find(
    (question) => question.questionIdentity === questionIdentity
  );
  if (direct) return { record, question: direct };

  if (!questionIdentity.startsWith("q:")) return null;
  const questionId = questionIdentity.slice(2).trim();
  if (!questionId) return null;

  const questionResult = await db
    .from("questions")
    .select(QUESTION_COLUMNS)
    .eq("question_id", questionId)
    .maybeSingle();
  if (questionResult.error) {
    throw new Error(`questions: ${questionResult.error.message}`);
  }
  if (!questionResult.data) return null;

  const row = questionResult.data as unknown as QuestionRow;
  if (row.set_id && record.sourceSetIds.length > 0) {
    if (!record.sourceSetIds.includes(row.set_id)) return null;
  }

  return {
    record,
    question: buildBasQuestionContent({
      itemId: itemId,
      title: record.summary.title,
      displayNumber: record.summary.displayNumber,
      sourceSetId: row.set_id,
      logicalQuestionOrder: null,
      row: toQuestionContentRow(row)
    })
  };
}

export async function loadBasSetDetail(
  db: SupabaseClient,
  input: { range: StatisticsRange; itemId: string }
): Promise<BasSetDetailResponse | null> {
  const totalStart = now();
  let metadataMs = 0;
  const metadataStart = now();
  const contentPromise = loadBasItemContent(db, input.itemId).then((content) => {
    metadataMs = roundMilliseconds(now() - metadataStart);
    return content;
  });

  const rpcStart = now();
  const [activityResult, questionResult, elapsedResult] = await Promise.all([
    db.rpc("admin_stats_group_activity", {
      p_item_ids: [input.itemId],
      p_practice_types: ["build_sentence"],
      p_source_kinds: ["bas_formal"],
      p_from: input.range.from,
      p_to: input.range.to,
      p_page: 1,
      p_page_size: 1
    }),
    db.rpc("admin_stats_question_performance", {
      p_item_ids: [input.itemId],
      p_practice_types: ["build_sentence"],
      p_source_kinds: ["bas_formal"],
      p_from: input.range.from,
      p_to: input.range.to,
      p_selection: "first",
      p_include_specialty: false
    }),
    db.rpc("admin_stats_bas_set_first_elapsed", {
      p_item_id: input.itemId,
      p_from: input.range.from,
      p_to: input.range.to
    })
  ]);
  const rpcMs = roundMilliseconds(now() - rpcStart);
  const content = await contentPromise;
  if (!content) return null;
  assertRpc(activityResult.error, "admin_stats_group_activity");
  assertRpc(questionResult.error, "admin_stats_question_performance");
  assertRpc(elapsedResult.error, "admin_stats_bas_set_first_elapsed");

  const activity = ((activityResult.data ?? []) as GroupActivityRow[])[0] ?? null;
  const ranking = activity ? mapBasRankingRow(activity, undefined) : null;
  const elapsed = ((elapsedResult.data ?? []) as BasSetFirstElapsedRow[])[0] ?? null;
  const firstSampleStudents = toCount(activity?.first_sample_students);

  const overview = {
    participantCount: ranking?.participantCount ?? 0,
    practiceCount: ranking?.practiceCount ?? 0,
    firstSampleStudents,
    firstValidStudents: ranking?.firstValidStudents ?? 0,
    firstAccuracy: ranking?.firstAccuracy ?? null,
    firstAverageElapsedSeconds: toFiniteNumber(
      elapsed?.first_average_elapsed_seconds
    ),
    firstTimedStudents: toCount(elapsed?.first_timed_students)
  };

  const statsByIdentity = new Map(
    ((questionResult.data ?? []) as BasQuestionPerformanceRow[]).map((row) => [
      row.question_identity,
      row
    ])
  );
  const questions = content.questions.map((question) =>
    mapBasSetQuestion({
      content: question,
      stats: statsByIdentity.get(question.questionIdentity),
      firstSampleStudents
    })
  );

  return {
    range: input.range,
    set: content.summary,
    overview,
    questions,
    timing: {
      metadataMs,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadBasQuestionDetail(
  db: SupabaseClient,
  input: {
    range: StatisticsRange;
    itemId: string;
    questionIdentity: string;
    context: BasQuestionStatisticsContext;
    category?: string | null;
  }
): Promise<BasQuestionDetailResponse | null> {
  const totalStart = now();
  const category = input.category?.trim() || null;
  let metadataMs = 0;
  const metadataStart = now();
  const contentPromise = loadBasQuestionContent(
    db,
    input.itemId,
    input.questionIdentity
  ).then((content) => {
    metadataMs = roundMilliseconds(now() - metadataStart);
    return content;
  });

  const rpcStart = now();
  if (input.context === "grammar") {
    if (!category) return null;
    const detailResult = await db.rpc("admin_stats_bas_grammar_question_detail", {
      p_category: category,
      p_item_id: input.itemId,
      p_question_identity: input.questionIdentity,
      p_from: input.range.from,
      p_to: input.range.to,
      p_include_specialty: true,
      p_min_students: BAS_GRAMMAR_MIN_STUDENTS
    });
    const rpcMs = roundMilliseconds(now() - rpcStart);
    const content = await contentPromise;
    if (!content) return null;
    assertRpc(detailResult.error, "admin_stats_bas_grammar_question_detail");
    const row = ((detailResult.data ?? []) as BasGrammarQuestionDetailRow[])[0];
    return {
      range: input.range,
      context: "grammar",
      category,
      question: content.question,
      stats: mapGrammarQuestionStats({
        row,
        category,
        minStudents: BAS_GRAMMAR_MIN_STUDENTS
      }),
      timing: {
        metadataMs,
        rpcMs,
        totalMs: roundMilliseconds(now() - totalStart)
      }
    };
  }

  const [questionResult, activityResult] = await Promise.all([
    db.rpc("admin_stats_question_performance", {
      p_item_ids: [input.itemId],
      p_practice_types: ["build_sentence"],
      p_source_kinds: ["bas_formal"],
      p_point_ids: [input.questionIdentity],
      p_from: input.range.from,
      p_to: input.range.to,
      p_selection: "first",
      p_include_specialty: false
    }),
    db.rpc("admin_stats_group_activity", {
      p_item_ids: [input.itemId],
      p_practice_types: ["build_sentence"],
      p_source_kinds: ["bas_formal"],
      p_from: input.range.from,
      p_to: input.range.to,
      p_page: 1,
      p_page_size: 1
    })
  ]);
  const rpcMs = roundMilliseconds(now() - rpcStart);
  const content = await contentPromise;
  if (!content) return null;
  assertRpc(questionResult.error, "admin_stats_question_performance");
  assertRpc(activityResult.error, "admin_stats_group_activity");

  const row = ((questionResult.data ?? []) as BasQuestionPerformanceRow[])[0];
  const activity = ((activityResult.data ?? []) as GroupActivityRow[])[0];
  return {
    range: input.range,
    context: "set",
    category: null,
    question: content.question,
    stats: mapFormalQuestionStats({
      row,
      firstSampleStudents: toCount(activity?.first_sample_students)
    }),
    timing: {
      metadataMs,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadBasErrorAnswers(
  db: SupabaseClient,
  input: {
    range: StatisticsRange;
    itemId: string;
    questionIdentity: string;
    selection: BasErrorAnswerSelection;
    page: number;
  }
): Promise<BasErrorAnswersResponse> {
  const totalStart = now();
  const rpcStart = now();
  const { data, error } = await db.rpc("admin_stats_bas_error_answers", {
    p_item_id: input.itemId,
    p_question_identity: input.questionIdentity,
    p_from: input.range.from,
    p_to: input.range.to,
    p_selection: input.selection,
    p_include_specialty: true,
    p_page: Math.max(1, input.page),
    p_page_size: BAS_SET_ERROR_PAGE_SIZE
  });
  if (error) throw new Error(`admin_stats_bas_error_answers: ${error.message}`);
  const rpcMs = roundMilliseconds(now() - rpcStart);

  const rows = (data ?? []) as BasErrorAnswerRpcRow[];
  const total = rows.length > 0 ? toCount(rows[0].total_count) : 0;
  const participantCount = rows.length > 0
    ? toCount(rows[0].participant_count)
    : 0;
  const groups = rows
    .map(mapBasErrorAnswerGroup)
    .filter((group): group is BasErrorAnswerGroup => group !== null);

  return {
    range: input.range,
    selection: input.selection,
    page: Math.max(1, input.page),
    pageSize: BAS_SET_ERROR_PAGE_SIZE,
    total,
    hasMore: Math.max(1, input.page) * BAS_SET_ERROR_PAGE_SIZE < total,
    participantCount,
    groups,
    timing: {
      metadataMs: 0,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadBasErrorAnswerStudents(
  db: SupabaseClient,
  input: {
    range: StatisticsRange;
    itemId: string;
    questionIdentity: string;
    answerGroupKey: string;
    selection: BasErrorAnswerSelection;
    page: number;
  }
): Promise<BasErrorAnswerStudentsResponse> {
  const totalStart = now();
  const rpcStart = now();
  const { data, error } = await db.rpc(
    "admin_stats_bas_error_answer_students",
    {
      p_item_id: input.itemId,
      p_question_identity: input.questionIdentity,
      p_answer_group_key: input.answerGroupKey,
      p_from: input.range.from,
      p_to: input.range.to,
      p_selection: input.selection,
      p_include_specialty: true,
      p_page: Math.max(1, input.page),
      p_page_size: BAS_ERROR_STUDENT_PAGE_SIZE
    }
  );
  if (error) {
    throw new Error(`admin_stats_bas_error_answer_students: ${error.message}`);
  }
  const rpcMs = roundMilliseconds(now() - rpcStart);

  const rows = (data ?? []) as BasErrorAnswerStudentRpcRow[];
  const total = rows.length > 0 ? toCount(rows[0].total_count) : 0;
  return {
    range: input.range,
    selection: input.selection,
    answerGroupKey: input.answerGroupKey,
    page: Math.max(1, input.page),
    pageSize: BAS_ERROR_STUDENT_PAGE_SIZE,
    total,
    hasMore: Math.max(1, input.page) * BAS_ERROR_STUDENT_PAGE_SIZE < total,
    students: rows.map(mapBasErrorAnswerStudent),
    timing: {
      metadataMs: 0,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

const QUESTION_COLUMNS = [
  "question_id",
  "set_id",
  "set_title",
  "question_order",
  "prompt",
  "sentence_template",
  "options_text",
  "correct_order_text",
  "distractors_text",
  "final_sentence",
  "grammar_tags_text"
].join(",");

function toQuestionContentRow(row: QuestionRow): BasQuestionContentRow {
  return {
    questionId: String(row.question_id),
    questionOrder: toCount(row.question_order),
    prompt: row.prompt,
    sentenceTemplate: row.sentence_template,
    optionsText: row.options_text,
    correctOrderText: row.correct_order_text,
    distractorsText: row.distractors_text,
    finalSentence: row.final_sentence,
    grammarTagsText: row.grammar_tags_text
  };
}

function uniqueSorted(values: string[]) {
  return Array.from(new Set(values)).sort((left, right) =>
    left.localeCompare(right)
  );
}

function assertRpc(error: { message: string } | null, name: string) {
  if (error) throw new Error(`${name}: ${error.message}`);
}

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}
