import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveReadingAssetUrl } from "../reading/assets.ts";
import {
  buildReadingAnswerKeyPresentations,
  type ReadingCorrectionAnswerPresentation
} from "../reading/correctionResult.ts";
import { resolveReadingInsertionPosition } from "../reading/reviewPresentation.ts";
import type {
  ReadingInsertionAnchor,
  ReadingPassage
} from "../reading/types.ts";
import { readingCatalogDisplayNumber } from "../reading/catalog.ts";
import { toCount } from "./format.ts";
import { roundMilliseconds } from "./query.ts";
import {
  loadReadingCatalog,
  loadReadingFullSetCatalog,
  loadReadingModuleIdentities
} from "./readingCatalog.server.ts";
import {
  isCtwSlotPointIdentity,
  mapReadingErrorAnswerGroup,
  mapReadingErrorAnswerStudent,
  mapReadingFullSetGroupRow,
  mapReadingMaterialOverview,
  mapReadingMaterialPoint,
  mapReadingQuestionStats,
  normalizeReadingPointIdentity,
  optionLabel,
  readingPointLabel,
  type ReadingErrorAnswerRpcRow,
  type ReadingErrorAnswerStudentRpcRow,
  type ReadingFullSetGroupRpcRow,
  type ReadingPointMetadataRow,
  type ReadingQuestionDetailRpcRow
} from "./readingDetail.ts";
import {
  READING_MIN_STUDENTS
} from "./reading.ts";
import type {
  ReadingDetailContext,
  ReadingErrorAnswerSelection,
  ReadingErrorAnswersResponse,
  ReadingErrorAnswerStudentsResponse,
  ReadingFullSetDetailResponse,
  ReadingMaterialDetailResponse,
  ReadingMaterialSummary,
  ReadingMaterialTab,
  ReadingQuestionContentView,
  ReadingQuestionDetailResponse,
  ReadingQuestionKind
} from "./readingTypes.ts";
import type { ReadingFullSetTypePerformance } from "./readingTypes.ts";
import { mapReadingFullSetTypeRow } from "./reading.ts";
import type { ReadingFullSetRankingRpcRow } from "./reading.ts";
import type { GroupActivityRow } from "./ranking.ts";
import type { StatisticsRange } from "./types.ts";

export const READING_ERROR_PAGE_SIZE = 10;
export const READING_ERROR_STUDENT_PAGE_SIZE = 20;

type ItemRow = {
  logical_item_id: string;
  module: string;
  title: string | null;
  first_seen_date: string | null;
  catalog_category: string | null;
  question_count: number | string | null;
  scored_item_count: number | string | null;
};

type QuestionRow = {
  question_id: string;
  logical_item_id: string;
  question_order: number | string | null;
  module: string;
  question_type: string;
  stem: string | null;
  raw_display_text: string | null;
  passage_id: string | null;
  material_id: string | null;
  correct_option_id: string | null;
  insert_sentence: string | null;
  correct_anchor_id: string | null;
  target_paragraph_id: string | null;
  correct_sentence_id: string | null;
  question_category: string | null;
};

type OptionRow = {
  question_id: string;
  option_id: string;
  option_order: number | string | null;
  option_text: string | null;
};

type CtwParagraphRow = {
  question_id: string;
  paragraph_id: string;
  paragraph_order: number | string | null;
  raw_text: string | null;
};

type CtwSlotRow = {
  question_id: string;
  slot_id: string;
  slot_order: number | string | null;
  paragraph_id: string;
  answer: string | null;
  prefix: string | null;
  display_text: string | null;
  missing_text: string | null;
};

type MaterialRow = {
  material_id: string;
  title: string | null;
  material_type: string | null;
  instruction: string | null;
  image_asset_path: string | null;
  hitbox_data_path: string | null;
};

type PassageRow = {
  passage_id: string;
  logical_item_id: string;
  title: string | null;
};

type PassageParagraphRow = {
  passage_id: string;
  paragraph_id: string;
  paragraph_order: number | string | null;
  paragraph_text: string | null;
  raw_text: string | null;
};

type PassageSentenceRow = {
  passage_id: string;
  paragraph_id: string;
  sentence_id: string;
  sentence_order: number | string | null;
  sentence_text: string | null;
};

type InsertionAnchorRow = {
  question_id: string;
  passage_id: string;
  anchor_id: string;
  anchor_order: number | string | null;
  paragraph_id: string;
  boundary_index: number | string | null;
  after_sentence_id: string | null;
};

export type ReadingItemMetadata = {
  item: ItemRow;
  summary: ReadingMaterialSummary;
  points: ReadingPointMetadataRow[];
  questions: QuestionRow[];
  options: OptionRow[];
  ctwParagraphs: CtwParagraphRow[];
  ctwSlots: CtwSlotRow[];
  material: MaterialRow | null;
  passage: PassageRow | null;
  paragraphs: PassageParagraphRow[];
  sentences: PassageSentenceRow[];
  anchors: InsertionAnchorRow[];
  presentations: Record<string, ReadingCorrectionAnswerPresentation>;
};

/**
 * Loads one logical Reading item's catalogue rows. The queries are bounded by
 * that item's question ids: no full-bank content, attempts or answer history is
 * read here. A material detail page therefore never produces per-question or
 * per-slot N+1 requests.
 */
export async function loadReadingItemMetadata(
  db: SupabaseClient,
  itemId: string,
  tab: ReadingMaterialTab
): Promise<ReadingItemMetadata | null> {
  // Item, module numbering and questions have no dependency on each other.
  // Starting them together removes the old item -> questions serial hop while
  // still keeping every query bounded to one logical item / one module.
  const [itemResult, identityResult, questionResult] = await Promise.all([
    db
      .from("reading_logical_items")
      .select("logical_item_id,module,title,first_seen_date,catalog_category,question_count,scored_item_count")
      .eq("logical_item_id", itemId)
      .maybeSingle(),
    loadReadingModuleIdentities(db, tab),
    db
      .from("reading_questions")
      .select(
        "question_id,logical_item_id,question_order,module,question_type,stem,raw_display_text,passage_id,material_id,correct_option_id,insert_sentence,correct_anchor_id,target_paragraph_id,correct_sentence_id,question_category"
      )
      .eq("logical_item_id", itemId)
      .order("question_order", { ascending: true })
  ]);
  if (itemResult.error) {
    throw new Error(`reading_logical_items: ${itemResult.error.message}`);
  }
  if (questionResult.error) {
    throw new Error(`reading_questions: ${questionResult.error.message}`);
  }
  if (!itemResult.data) return null;
  const item = itemResult.data as unknown as ItemRow;
  if (String(item.module) !== tab) return null;
  const displayNumber =
    readingCatalogDisplayNumber(identityResult, itemId) ?? "—";
  const questions = (questionResult.data ?? []) as unknown as QuestionRow[];
  const questionIds = questions.map((question) => String(question.question_id));
  const materialIds = unique(
    questions
      .map((question) => question.material_id)
      .filter((value): value is string => Boolean(value))
  );
  const passageIds = unique(
    questions
      .map((question) => question.passage_id)
      .filter((value): value is string => Boolean(value))
  );

  const [optionResult, ctwParagraphResult, ctwSlotResult, materialResult, passageResult, paragraphResult, sentenceResult, anchorResult] =
    await Promise.all([
      questionIds.length > 0
        ? db
            .from("reading_question_options")
            .select("question_id,option_id,option_order,option_text")
            .in("question_id", questionIds)
            .order("option_order", { ascending: true })
        : emptyResult<OptionRow>(),
      tab === "ctw" && questionIds.length > 0
        ? db
            .from("reading_ctw_paragraphs")
            .select("question_id,paragraph_id,paragraph_order,raw_text")
            .in("question_id", questionIds)
            .order("paragraph_order", { ascending: true })
        : emptyResult<CtwParagraphRow>(),
      tab === "ctw" && questionIds.length > 0
        ? db
            .from("reading_ctw_slots")
            .select("question_id,slot_id,slot_order,paragraph_id,answer,prefix,display_text,missing_text")
            .in("question_id", questionIds)
            .order("slot_order", { ascending: true })
        : emptyResult<CtwSlotRow>(),
      materialIds.length > 0
        ? db
            .from("reading_materials")
            .select("material_id,title,material_type,instruction,image_asset_path,hitbox_data_path")
            .in("material_id", materialIds)
        : emptyResult<MaterialRow>(),
      passageIds.length > 0
        ? db
            .from("reading_passages")
            .select("passage_id,logical_item_id,title")
            .in("passage_id", passageIds)
        : emptyResult<PassageRow>(),
      passageIds.length > 0
        ? db
            .from("reading_passage_paragraphs")
            .select("passage_id,paragraph_id,paragraph_order,paragraph_text,raw_text")
            .in("passage_id", passageIds)
            .order("paragraph_order", { ascending: true })
        : emptyResult<PassageParagraphRow>(),
      passageIds.length > 0
        ? db
            .from("reading_passage_sentences")
            .select("passage_id,paragraph_id,sentence_id,sentence_order,sentence_text")
            .in("passage_id", passageIds)
            .order("sentence_order", { ascending: true })
        : emptyResult<PassageSentenceRow>(),
      tab === "rap" && questionIds.length > 0
        ? db
            .from("reading_rap_insertion_anchors")
            .select("question_id,passage_id,anchor_id,anchor_order,paragraph_id,boundary_index,after_sentence_id")
            .in("question_id", questionIds)
            .order("anchor_order", { ascending: true })
        : emptyResult<InsertionAnchorRow>()
    ]);

  assertResult(optionResult.error, "reading_question_options");
  assertResult(ctwParagraphResult.error, "reading_ctw_paragraphs");
  assertResult(ctwSlotResult.error, "reading_ctw_slots");
  assertResult(materialResult.error, "reading_materials");
  assertResult(passageResult.error, "reading_passages");
  assertResult(paragraphResult.error, "reading_passage_paragraphs");
  assertResult(sentenceResult.error, "reading_passage_sentences");
  assertResult(anchorResult.error, "reading_rap_insertion_anchors");

  const options = (optionResult.data ?? []) as unknown as OptionRow[];
  const ctwParagraphs = (ctwParagraphResult.data ?? []) as unknown as CtwParagraphRow[];
  const ctwSlots = (ctwSlotResult.data ?? []) as unknown as CtwSlotRow[];
  const materials = (materialResult.data ?? []) as unknown as MaterialRow[];
  const passages = (passageResult.data ?? []) as unknown as PassageRow[];
  const paragraphs = (paragraphResult.data ?? []) as unknown as PassageParagraphRow[];
  const sentences = (sentenceResult.data ?? []) as unknown as PassageSentenceRow[];
  const anchors = (anchorResult.data ?? []) as unknown as InsertionAnchorRow[];
  const material = materials.find(
    (row) => row.material_id === questions.find((question) => question.material_id)?.material_id
  ) ?? materials[0] ?? null;
  const passage = passages.find(
    (row) => row.passage_id === questions.find((question) => question.passage_id)?.passage_id
  ) ?? passages[0] ?? null;

  const presentations = buildPresentations({
    questions,
    options,
    ctwSlots,
    anchors,
    sentences
  });
  const summary = buildMaterialSummary({
    item,
    tab,
    displayNumber,
    material
  });
  const points = buildPoints({
    questions,
    options,
    ctwSlots,
    anchors,
    sentences,
    presentations
  });

  return {
    item,
    summary,
    points,
    questions,
    options,
    ctwParagraphs,
    ctwSlots,
    material,
    passage,
    paragraphs,
    sentences,
    anchors,
    presentations
  };
}

export async function loadReadingMaterialDetail(
  db: SupabaseClient,
  input: { range: StatisticsRange; tab: ReadingMaterialTab; itemId: string }
): Promise<ReadingMaterialDetailResponse | null> {
  const totalStart = now();
  let metadataMs = 0;
  let rpcMs = 0;
  const metadataStart = now();
  const metadataPromise = loadReadingItemMetadata(db, input.itemId, input.tab).then(
    (value) => {
      metadataMs = roundMilliseconds(now() - metadataStart);
      return value;
    }
  );

  const rpcStart = now();
  const rpcPromise = Promise.all([
    db.rpc("admin_stats_group_activity", {
      p_item_ids: [input.itemId],
      p_practice_types: [input.tab],
      p_from: input.range.from,
      p_to: input.range.to,
      p_page: 1,
      p_page_size: 1
    }),
    db.rpc("admin_stats_question_performance", {
      p_item_ids: [input.itemId],
      p_practice_types: [input.tab],
      p_source_kinds: ["reading_independent", "reading_full_set"],
      p_from: input.range.from,
      p_to: input.range.to,
      p_selection: "first",
      p_include_specialty: false
    }),
    db.rpc("admin_stats_reading_material_first_elapsed", {
      p_item_id: input.itemId,
      p_practice_type: input.tab,
      p_from: input.range.from,
      p_to: input.range.to
    })
  ]).then((value) => {
    rpcMs = roundMilliseconds(now() - rpcStart);
    return value;
  });

  const [content, [activityResult, performanceResult, elapsedResult]] =
    await Promise.all([metadataPromise, rpcPromise]);
  if (!content) return null;
  assertRpc(activityResult.error, "admin_stats_group_activity");
  assertRpc(performanceResult.error, "admin_stats_question_performance");
  assertRpc(elapsedResult.error, "admin_stats_reading_material_first_elapsed");

  const summary = content.summary;
  const activity = ((activityResult.data ?? []) as GroupActivityRow[])[0];
  const elapsed = ((elapsedResult.data ?? []) as Array<{
    first_timed_students?: number | string | null;
    first_average_elapsed_seconds?: number | string | null;
  }>)[0];
  const firstSampleStudents = toCount(activity?.first_sample_students);
  const statsByIdentity = new Map(
    ((performanceResult.data ?? []) as Array<{
      point_identity: string;
      valid_answers?: number | string | null;
      correct_answers?: number | string | null;
      student_count?: number | string | null;
      answer_rows?: number | string | null;
      unanswered_answers?: number | string | null;
      ungraded_answers?: number | string | null;
      accuracy?: number | string | null;
    }>).map((row) => [row.point_identity, row])
  );

  return {
    range: input.range,
    tab: input.tab,
    material: summary,
    overview: mapReadingMaterialOverview(activity, elapsed),
    points: content.points.map((point) =>
      mapReadingMaterialPoint({
        content: point,
        stats: statsByIdentity.get(point.pointIdentity),
        firstSampleStudents
      })
    ),
    timing: {
      metadataMs,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadReadingQuestionDetail(
  db: SupabaseClient,
  input: {
    range: StatisticsRange;
    tab: ReadingMaterialTab;
    itemId: string;
    pointIdentity: string;
    context: ReadingDetailContext;
    category: string | null;
  }
): Promise<ReadingQuestionDetailResponse | null> {
  const totalStart = now();
  let metadataMs = 0;
  let rpcMs = 0;
  const pointIdentity = normalizeReadingPointIdentity(input.pointIdentity);
  if (!pointIdentity) return null;
  if (input.tab === "ctw" && !isCtwSlotPointIdentity(pointIdentity)) return null;
  if (input.tab !== "ctw" && isCtwSlotPointIdentity(pointIdentity)) return null;
  if (input.context === "rap-category" && (input.tab !== "rap" || !input.category)) {
    return null;
  }

  const metadataStart = now();
  const metadataPromise = loadReadingItemMetadata(db, input.itemId, input.tab).then(
    (value) => {
      metadataMs = roundMilliseconds(now() - metadataStart);
      return value;
    }
  );

  const rpcStart = now();
  const rpcPromise = db
    .rpc("admin_stats_reading_question_detail", {
      p_item_id: input.itemId,
      p_point_identity: pointIdentity,
      p_practice_type: input.tab,
      p_context: input.context === "rap-category" ? "rap_category" : "material",
      p_category: input.context === "rap-category" ? input.category : null,
      p_from: input.range.from,
      p_to: input.range.to,
      p_min_students: READING_MIN_STUDENTS
    })
    .then((value) => {
      rpcMs = roundMilliseconds(now() - rpcStart);
      return value;
    });

  const [content, detailResult] = await Promise.all([
    metadataPromise,
    rpcPromise
  ]);
  if (!content) return null;
  assertRpc(detailResult.error, "admin_stats_reading_question_detail");
  const point = content.points.find(
    (candidate) => candidate.pointIdentity === pointIdentity
  );
  if (!point) return null;

  const summary = content.summary;
  const row = ((detailResult.data ?? []) as ReadingQuestionDetailRpcRow[])[0];

  return {
    range: input.range,
    tab: input.tab,
    context: input.context,
    category: input.context === "rap-category" ? input.category : null,
    material: summary,
    question: buildQuestionContentView({
      itemId: input.itemId,
      content,
      point,
      summary
    }),
    stats: mapReadingQuestionStats({
      row,
      context: input.context,
      category: input.context === "rap-category" ? input.category : null,
      minStudents: input.context === "rap-category" ? READING_MIN_STUDENTS : null
    }),
    timing: {
      metadataMs,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadReadingErrorAnswers(
  db: SupabaseClient,
  input: {
    range: StatisticsRange;
    tab: ReadingMaterialTab;
    itemId: string;
    pointIdentity: string;
    context: ReadingDetailContext;
    category: string | null;
    selection: ReadingErrorAnswerSelection;
    page: number;
  }
): Promise<ReadingErrorAnswersResponse> {
  const totalStart = now();
  const rpcStart = now();
  const { data, error } = await db.rpc("admin_stats_reading_error_answers", {
    p_item_id: input.itemId,
    p_point_identity: normalizeReadingPointIdentity(input.pointIdentity),
    p_practice_type: input.tab,
    p_context: input.context === "rap-category" ? "rap_category" : "material",
    p_category: input.context === "rap-category" ? input.category : null,
    p_from: input.range.from,
    p_to: input.range.to,
    p_selection: input.selection,
    p_include_specialty: true,
    p_page: Math.max(1, input.page),
    p_page_size: READING_ERROR_PAGE_SIZE
  });
  if (error) throw new Error(`admin_stats_reading_error_answers: ${error.message}`);
  const rpcMs = roundMilliseconds(now() - rpcStart);
  const rows = (data ?? []) as ReadingErrorAnswerRpcRow[];
  const total = rows.length > 0 ? toCount(rows[0].total_count) : 0;
  const participantCount = rows.length > 0 ? toCount(rows[0].participant_count) : 0;
  const groups = rows
    .map(mapReadingErrorAnswerGroup)
    .filter((group): group is NonNullable<typeof group> => Boolean(group));

  return {
    range: input.range,
    selection: input.selection,
    page: Math.max(1, input.page),
    pageSize: READING_ERROR_PAGE_SIZE,
    total,
    hasMore: Math.max(1, input.page) * READING_ERROR_PAGE_SIZE < total,
    participantCount,
    groups,
    timing: {
      metadataMs: 0,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadReadingErrorAnswerStudents(
  db: SupabaseClient,
  input: {
    range: StatisticsRange;
    tab: ReadingMaterialTab;
    itemId: string;
    pointIdentity: string;
    context: ReadingDetailContext;
    category: string | null;
    selection: ReadingErrorAnswerSelection;
    answerGroupKey: string;
    page: number;
  }
): Promise<ReadingErrorAnswerStudentsResponse> {
  const totalStart = now();
  const rpcStart = now();
  const { data, error } = await db.rpc(
    "admin_stats_reading_error_answer_students",
    {
      p_item_id: input.itemId,
      p_point_identity: normalizeReadingPointIdentity(input.pointIdentity),
      p_practice_type: input.tab,
      p_answer_group_key: input.answerGroupKey,
      p_context: input.context === "rap-category" ? "rap_category" : "material",
      p_category: input.context === "rap-category" ? input.category : null,
      p_from: input.range.from,
      p_to: input.range.to,
      p_selection: input.selection,
      p_include_specialty: true,
      p_page: Math.max(1, input.page),
      p_page_size: READING_ERROR_STUDENT_PAGE_SIZE
    }
  );
  if (error) {
    throw new Error(`admin_stats_reading_error_answer_students: ${error.message}`);
  }
  const rpcMs = roundMilliseconds(now() - rpcStart);
  const rows = (data ?? []) as ReadingErrorAnswerStudentRpcRow[];
  const total = rows.length > 0 ? toCount(rows[0].total_count) : 0;
  return {
    range: input.range,
    selection: input.selection,
    answerGroupKey: input.answerGroupKey,
    page: Math.max(1, input.page),
    pageSize: READING_ERROR_STUDENT_PAGE_SIZE,
    total,
    hasMore: Math.max(1, input.page) * READING_ERROR_STUDENT_PAGE_SIZE < total,
    students: rows.map(mapReadingErrorAnswerStudent),
    timing: {
      metadataMs: 0,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadReadingFullSetDetail(
  db: SupabaseClient,
  input: { range: StatisticsRange; fullSetId: string }
): Promise<ReadingFullSetDetailResponse | null> {
  const totalStart = now();
  let metadataMs = 0;
  let rpcMs = 0;
  const metadataStart = now();
  const metadataPromise = Promise.all([
    loadReadingFullSetCatalog(db),
    loadReadingCatalog(db)
  ]).then((value) => {
    metadataMs = roundMilliseconds(now() - metadataStart);
    return value;
  });

  // The RPCs only need the requested fullSetId; starting them together with
  // catalogue metadata removes the old metadata -> statistics serial hop.
  const rpcStart = now();
  const rpcPromise = Promise.all([
    db.rpc("admin_stats_full_set_ranking", {
      p_full_set_ids: [input.fullSetId],
      p_from: input.range.from,
      p_to: input.range.to,
      p_search: null,
      p_include_unranked: true,
      p_min_students: 5,
      p_page: 1,
      p_page_size: 1
    }),
    db.rpc("admin_stats_full_set_type_performance", {
      p_full_set_ids: [input.fullSetId],
      p_from: input.range.from,
      p_to: input.range.to
    }),
    db.rpc("admin_stats_reading_full_set_groups", {
      p_full_set_id: input.fullSetId,
      p_from: input.range.from,
      p_to: input.range.to
    })
  ]).then((value) => {
    rpcMs = roundMilliseconds(now() - rpcStart);
    return value;
  });

  const [[fullSets, catalog], [overviewResult, typesResult, groupsResult]] =
    await Promise.all([metadataPromise, rpcPromise]);
  const fullSet = fullSets.find((item) => item.fullSetId === input.fullSetId);
  if (!fullSet) return null;
  assertRpc(overviewResult.error, "admin_stats_full_set_ranking");
  assertRpc(typesResult.error, "admin_stats_full_set_type_performance");
  assertRpc(groupsResult.error, "admin_stats_reading_full_set_groups");

  const overviewRow = ((overviewResult.data ?? []) as ReadingFullSetRankingRpcRow[])[0];
  const types = ((typesResult.data ?? []) as Array<Parameters<typeof mapReadingFullSetTypeRow>[0]>)
    .map((row) => mapReadingFullSetTypeRow(row, READING_MIN_STUDENTS))
    .filter((row): row is ReadingFullSetTypePerformance => Boolean(row));
  const groups = ((groupsResult.data ?? []) as ReadingFullSetGroupRpcRow[])
    .map((row) => {
      const lookup = catalog.byItemId.get(row.item_id);
      return mapReadingFullSetGroupRow(
        row,
        lookup ? { displayNumber: lookup.displayNumber, title: lookup.title } : undefined
      );
    })
    .filter((group): group is NonNullable<typeof group> => Boolean(group));

  return {
    range: input.range,
    fullSet: {
      fullSetId: fullSet.fullSetId,
      title: fullSet.title,
      occurrenceDate: fullSet.occurrenceDate,
      sourceLabel: fullSet.sourceLabel
    },
    overview: {
      firstSampleStudents: toCount(overviewRow?.first_sample_students),
      firstValidStudents: toCount(overviewRow?.first_valid_students),
      firstAccuracy: toNullableNumber(overviewRow?.first_accuracy),
      participantCount: toCount(overviewRow?.participant_count),
      practiceCount: toCount(overviewRow?.practice_count)
    },
    types,
    groups,
    timing: {
      metadataMs,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

function buildMaterialSummary(input: {
  item: ItemRow;
  tab: ReadingMaterialTab;
  displayNumber: string;
  material: MaterialRow | null;
}): ReadingMaterialSummary {
  const title = input.item.title?.trim() || `题目${input.displayNumber}`;
  return {
    itemId: input.item.logical_item_id,
    tab: input.tab,
    displayNumber: input.displayNumber,
    title,
    firstSeenDate: input.item.first_seen_date,
    category: input.item.catalog_category?.trim() ?? "",
    materialType: input.material?.material_type ?? null,
    instruction: input.material?.instruction?.trim() ?? null,
    questionCount: toCount(input.item.question_count),
    scoringPointCount: toCount(input.item.scored_item_count)
  };
}

function buildPoints(input: {
  questions: QuestionRow[];
  options: OptionRow[];
  ctwSlots: CtwSlotRow[];
  anchors: InsertionAnchorRow[];
  sentences: PassageSentenceRow[];
  presentations: Record<string, ReadingCorrectionAnswerPresentation>;
}): ReadingPointMetadataRow[] {
  const optionsByQuestion = groupBy(input.options, (row) => row.question_id);
  const slotsByQuestion = groupBy(input.ctwSlots, (row) => row.question_id);
  const anchorsByQuestion = groupBy(input.anchors, (row) => row.question_id);
  const sentencesById = new Map(input.sentences.map((row) => [row.sentence_id, row]));
  const points: ReadingPointMetadataRow[] = [];

  for (const question of input.questions) {
    const questionOrder = toCount(question.question_order);
    if (question.question_type === "ctw") {
      for (const slot of slotsByQuestion.get(question.question_id) ?? []) {
        const slotOrder = toCount(slot.slot_order);
        const presentation = input.presentations[`${question.question_id}:${slot.slot_id}`];
        points.push({
          pointIdentity: `q:${question.question_id}:${slot.slot_id}`,
          questionIdentity: `q:${question.question_id}`,
          questionId: question.question_id,
          slotId: slot.slot_id,
          pointKind: "ctw-slot",
          questionType: "ctw",
          label: readingPointLabel({ pointKind: "ctw-slot", pointOrder: slotOrder }),
          questionOrder,
          pointOrder: slotOrder,
          prompt: normalizeInline(question.stem),
          questionCategory: null,
          correctAnswerLabel: presentationLabel(presentation) || slot.answer?.trim() || "—"
        });
      }
      continue;
    }

    points.push({
      pointIdentity: `q:${question.question_id}`,
      questionIdentity: `q:${question.question_id}`,
      questionId: question.question_id,
      slotId: null,
      pointKind: "reading-question",
      questionType: question.question_type as ReadingQuestionKind,
      label: readingPointLabel({
        pointKind: "reading-question",
        pointOrder: questionOrder
      }),
      questionOrder,
      pointOrder: questionOrder,
      prompt: normalizeInline(question.stem),
      questionCategory: question.question_category?.trim() || null,
      correctAnswerLabel: buildQuestionCorrectAnswerLabel({
        question,
        presentation: input.presentations[question.question_id],
        options: optionsByQuestion.get(question.question_id) ?? [],
        anchors: anchorsByQuestion.get(question.question_id) ?? [],
        sentencesById
      })
    });
  }

  return points.sort((left, right) =>
    left.questionOrder - right.questionOrder
    || left.pointOrder - right.pointOrder
    || left.pointIdentity.localeCompare(right.pointIdentity)
  );
}

function buildQuestionContentView(input: {
  itemId: string;
  content: ReadingItemMetadata;
  point: ReadingPointMetadataRow;
  summary: ReadingMaterialSummary;
}): ReadingQuestionContentView {
  const { content, point } = input;
  const question = content.questions.find(
    (candidate) => candidate.question_id === point.questionId
  );
  if (!question) throw new Error("READING_STATISTICS_QUESTION_MISSING");
  const options = (content.options.filter(
    (option) => option.question_id === question.question_id
  ))
    .slice()
    .sort((left, right) => toCount(left.option_order) - toCount(right.option_order))
    .map((option) => ({
      optionId: option.option_id,
      optionOrder: toCount(option.option_order),
      label: optionLabel(toCount(option.option_order)),
      text: normalizeInline(option.option_text),
      isCorrect: option.option_id === question.correct_option_id
    }));
  const ctwSlots = content.ctwSlots
    .filter((slot) => slot.question_id === question.question_id)
    .slice()
    .sort((left, right) => toCount(left.slot_order) - toCount(right.slot_order))
    .map((slot) => ({
      slotId: slot.slot_id,
      slotOrder: toCount(slot.slot_order),
      paragraphId: slot.paragraph_id,
      answer: normalizeInline(slot.answer),
      prefix: String(slot.prefix ?? ""),
      displayText: String(slot.display_text ?? ""),
      missingText: String(slot.missing_text ?? ""),
      isTarget: slot.slot_id === point.slotId
    }));
  const ctwParagraphs = content.ctwParagraphs
    .filter((paragraph) => paragraph.question_id === question.question_id)
    .slice()
    .sort((left, right) => toCount(left.paragraph_order) - toCount(right.paragraph_order))
    .map((paragraph) => ({
      paragraphId: paragraph.paragraph_id,
      paragraphOrder: toCount(paragraph.paragraph_order),
      rawText: String(paragraph.raw_text ?? "")
    }));

  const material = content.material
    ? {
        title: normalizeInline(content.material.title) || input.summary.title,
        materialType: content.material.material_type?.trim() || null,
        instruction: content.material.instruction?.trim() || null,
        imageUrl: safeAssetUrl(content.material.image_asset_path)
      }
    : null;

  const passage = content.passage
    ? buildPassageView({
        content,
        passageId: content.passage.passage_id,
        question,
        point
      })
    : null;
  const correctSentenceText = question.correct_sentence_id
    ? content.sentences.find(
        (sentence) => sentence.sentence_id === question.correct_sentence_id
      )?.sentence_text?.trim() || null
    : null;
  const anchors = buildAnchorViews({
    content,
    question,
    passageId: question.passage_id
  });
  const correctOption = options.find((option) => option.isCorrect) ?? null;
  const correctAnchor = anchors.find((anchor) => anchor.isCorrect) ?? null;
  const correctAnswerLabel = point.correctAnswerLabel;
  const correctAnswerDetail = question.question_type === "rdl"
    || question.question_type === "rap_multiple_choice"
    ? correctOption?.text ?? null
    : question.question_type === "rap_sentence_selection"
      ? correctSentenceText
      : question.question_type === "rap_sentence_insertion"
        ? correctAnchor?.label ?? null
        : null;

  return {
    pointIdentity: point.pointIdentity,
    questionIdentity: point.questionIdentity,
    questionId: point.questionId,
    slotId: point.slotId,
    pointKind: point.pointKind,
    questionType: point.questionType,
    label: point.label,
    questionOrder: point.questionOrder,
    pointOrder: point.pointOrder,
    prompt: point.prompt,
    questionCategory: point.questionCategory,
    correctAnswerLabel,
    correctAnswerDetail,
    options,
    ctwParagraphs,
    ctwSlots,
    material,
    passage,
    insertSentence: normalizeInline(question.insert_sentence) || null,
    anchors,
    targetParagraphId: question.target_paragraph_id,
    correctSentenceText
  };
}

function buildPassageView(input: {
  content: ReadingItemMetadata;
  passageId: string;
  question: QuestionRow;
  point: ReadingPointMetadataRow;
}): ReadingQuestionContentView["passage"] {
  const passageRow = input.content.passage;
  if (!passageRow) return null;
  const paragraphs = input.content.paragraphs
    .filter((paragraph) => paragraph.passage_id === input.passageId)
    .slice()
    .sort((left, right) => toCount(left.paragraph_order) - toCount(right.paragraph_order))
    .map((paragraph) => ({
      paragraphId: paragraph.paragraph_id,
      paragraphOrder: toCount(paragraph.paragraph_order),
      text: normalizeInline(paragraph.paragraph_text),
      isTarget: paragraph.paragraph_id === input.question.target_paragraph_id,
      sentences: input.content.sentences
        .filter(
          (sentence) =>
            sentence.passage_id === input.passageId
            && sentence.paragraph_id === paragraph.paragraph_id
        )
        .slice()
        .sort((left, right) => toCount(left.sentence_order) - toCount(right.sentence_order))
        .map((sentence) => ({
          sentenceId: sentence.sentence_id,
          sentenceOrder: toCount(sentence.sentence_order),
          text: normalizeInline(sentence.sentence_text),
          isCorrect: sentence.sentence_id === input.question.correct_sentence_id
        }))
    }));
  return {
    title: normalizeInline(passageRow.title) || "阅读文章",
    paragraphs
  };
}

function buildAnchorViews(input: {
  content: ReadingItemMetadata;
  question: QuestionRow;
  passageId: string | null;
}): ReadingQuestionContentView["anchors"] {
  if (!input.passageId) return [];
  const passageRow = input.content.passage;
  if (!passageRow) return [];
  const passage = buildReadingPassage(input.content, input.passageId);
  if (!passage) return [];
  return input.content.anchors
    .filter(
      (anchor) =>
        anchor.question_id === input.question.question_id
        && anchor.passage_id === input.passageId
    )
    .slice()
    .sort((left, right) => toCount(left.anchor_order) - toCount(right.anchor_order))
    .map((anchor) => {
      const anchorOrder = toCount(anchor.anchor_order);
      let label = `位置 ${anchorOrder}`;
      let previousSentence: string | null = null;
      let nextSentence: string | null = null;
      try {
        const resolved = resolveReadingInsertionPosition(passage, {
          anchorId: anchor.anchor_id,
          anchorOrder,
          paragraphId: anchor.paragraph_id,
          boundaryIndex: toCount(anchor.boundary_index),
          afterSentenceId: anchor.after_sentence_id
        });
        label = `位置 ${anchorOrder} · ${resolved.label}`;
        previousSentence = formatSentenceContext(resolved.previousSentence);
        nextSentence = formatSentenceContext(resolved.nextSentence);
      } catch {
        // A historical anchor that cannot be resolved still keeps its stable
        // location number; the page never invents a different position.
      }
      return {
        anchorId: anchor.anchor_id,
        anchorOrder,
        label,
        previousSentence,
        nextSentence,
        isCorrect: anchor.anchor_id === input.question.correct_anchor_id
      };
    });
}

function buildReadingPassage(
  content: ReadingItemMetadata,
  passageId: string
): ReadingPassage | null {
  const passageRow = content.passage;
  if (!passageRow || passageRow.passage_id !== passageId) return null;
  return {
    passageId,
    logicalItemId: content.item.logical_item_id,
    title: normalizeInline(passageRow.title),
    paragraphs: content.paragraphs
      .filter((paragraph) => paragraph.passage_id === passageId)
      .slice()
      .sort((left, right) => toCount(left.paragraph_order) - toCount(right.paragraph_order))
      .map((paragraph) => ({
        paragraphId: paragraph.paragraph_id,
        paragraphOrder: toCount(paragraph.paragraph_order),
        text: normalizeInline(paragraph.paragraph_text),
        rawText: String(paragraph.raw_text ?? ""),
        sentences: content.sentences
          .filter(
            (sentence) =>
              sentence.passage_id === passageId
              && sentence.paragraph_id === paragraph.paragraph_id
          )
          .slice()
          .sort((left, right) => toCount(left.sentence_order) - toCount(right.sentence_order))
          .map((sentence) => ({
            sentenceId: sentence.sentence_id,
            sentenceOrder: toCount(sentence.sentence_order),
            text: normalizeInline(sentence.sentence_text)
          }))
      }))
  };
}

function buildPresentations(input: {
  questions: QuestionRow[];
  options: OptionRow[];
  ctwSlots: CtwSlotRow[];
  anchors: InsertionAnchorRow[];
  sentences: PassageSentenceRow[];
}): Record<string, ReadingCorrectionAnswerPresentation> {
  try {
    return buildReadingAnswerKeyPresentations({
      questions: input.questions.map((question) => ({
        question_id: question.question_id,
        question_order: toCount(question.question_order),
        question_type: question.question_type,
        correct_option_id: question.correct_option_id,
        correct_anchor_id: question.correct_anchor_id,
        correct_sentence_id: question.correct_sentence_id
      })),
      options: input.options.map((option) => ({
        question_id: option.question_id,
        option_id: option.option_id,
        option_order: toCount(option.option_order),
        option_text: String(option.option_text ?? "")
      })),
      ctwSlots: input.ctwSlots.map((slot) => ({
        question_id: slot.question_id,
        slot_id: slot.slot_id,
        answer: String(slot.answer ?? ""),
        display_text: String(slot.display_text ?? ""),
        missing_text: String(slot.missing_text ?? ""),
        prefix: String(slot.prefix ?? "")
      })),
      anchors: input.anchors.map((anchor) => ({
        question_id: anchor.question_id,
        anchor_id: anchor.anchor_id,
        anchor_order: toCount(anchor.anchor_order)
      })),
      sentences: input.sentences.map((sentence) => ({
        sentence_id: sentence.sentence_id,
        sentence_order: toCount(sentence.sentence_order),
        sentence_text: String(sentence.sentence_text ?? "")
      }))
    });
  } catch {
    return {};
  }
}

function buildQuestionCorrectAnswerLabel(input: {
  question: QuestionRow;
  presentation: ReadingCorrectionAnswerPresentation | undefined;
  options: OptionRow[];
  anchors: InsertionAnchorRow[];
  sentencesById: Map<string, PassageSentenceRow>;
}) {
  const { question } = input;
  const presentation = input.presentation;
  if (question.question_type === "rdl" || question.question_type === "rap_multiple_choice") {
    const option = input.options.find(
      (candidate) => candidate.option_id === question.correct_option_id
    );
    const letter = option
      ? optionLabel(toCount(option.option_order))
      : presentationLabel(presentation) || "—";
    const text = normalizeInline(option?.option_text);
    return text ? `${letter}. ${text}` : letter;
  }
  if (question.question_type === "rap_sentence_insertion") {
    const anchor = input.anchors.find(
      (candidate) => candidate.anchor_id === question.correct_anchor_id
    );
    return anchor
      ? `位置 ${toCount(anchor.anchor_order)}`
      : presentationLabel(presentation) || "—";
  }
  if (question.question_type === "rap_sentence_selection") {
    const sentence = question.correct_sentence_id
      ? input.sentencesById.get(question.correct_sentence_id)
      : null;
    return sentence
      ? `第 ${toCount(sentence.sentence_order)} 句`
      : presentationLabel(presentation) || "—";
  }
  return presentationLabel(presentation) || "—";
}

function presentationLabel(
  presentation: ReadingCorrectionAnswerPresentation | undefined
) {
  if (!presentation) return "";
  if (presentation.correctAnswer.kind === "text") {
    return presentation.correctAnswer.text.trim();
  }
  return presentation.correctAnswer.parts
    .map((part) => part.text)
    .join("")
    .trim();
}

function formatSentenceContext(
  sentence: { paragraphOrder: number; sentenceOrder: number; text: string } | null
) {
  return sentence
    ? `第 ${sentence.paragraphOrder} 段第 ${sentence.sentenceOrder} 句：${sentence.text}`
    : null;
}

function safeAssetUrl(objectKey: string | null): string | null {
  const key = String(objectKey ?? "").trim();
  if (!key) return null;
  try {
    return resolveReadingAssetUrl(key);
  } catch {
    return null;
  }
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    const groupKey = key(item);
    grouped.set(groupKey, [...(grouped.get(groupKey) ?? []), item]);
  }
  return grouped;
}

function unique(values: string[]) {
  return Array.from(new Set(values));
}

function normalizeInline(value: string | null | undefined) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function toNullableNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function emptyResult<T>(): PromiseLike<{ data: T[]; error: null }> {
  return Promise.resolve({ data: [], error: null });
}

function assertResult(error: { message: string } | null, table: string) {
  if (error) throw new Error(`${table}: ${error.message}`);
}

function assertRpc(error: { message: string } | null, name: string) {
  if (error) throw new Error(`${name}: ${error.message}`);
}

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}
