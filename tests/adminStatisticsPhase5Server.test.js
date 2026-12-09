const assert = require("node:assert/strict");
const test = require("node:test");

const {
  loadReadingMaterialDetail,
  loadReadingQuestionDetail,
  loadReadingErrorAnswers,
  loadReadingErrorAnswerStudents,
  loadReadingFullSetDetail
} = require("../lib/adminStatistics/readingDetail.server.ts");
const {
  formatReadingErrorAnswerLabel,
  mapReadingErrorAnswerGroup,
  normalizeReadingPointIdentity,
  readingCtwPointIdentity,
  readingPointSampleState
} = require("../lib/adminStatistics/readingDetail.ts");
const {
  readingCategoryHref,
  readingFullSetDetailApiPath,
  readingFullSetDetailHref,
  readingMaterialDetailApiPath,
  readingMaterialDetailHref,
  readingQuestionDetailApiPath,
  readingQuestionDetailHref,
  readingQuestionErrorApiPath,
  readingQuestionErrorStudentsApiPath
} = require("../lib/adminStatistics/readingRoutes.ts");

const range = { kind: "all", from: null, to: null, label: "全部时间" };
const rangeFebruary = {
  kind: "custom",
  from: "2026-02-01",
  to: "2026-02-28",
  label: "2026-02-01 至 2026-02-28"
};

process.env.READING_ASSET_BASE_URL = "https://assets.example.com";

const CTW_ITEM = "reading-ctw-aaaaaaaaaaaaaaaaaaaaaaaa";
const RDL_ITEM = "reading-rdl-bbbbbbbbbbbbbbbbbbbbbbbb";
const RAP_ITEM = "reading-rap-cccccccccccccccccccccccc";
const FULL_SET_ID = "20260201A";

function tables() {
  const logicalItems = [
    {
      logical_item_id: CTW_ITEM,
      module: "ctw",
      title: "CTW Material",
      first_seen_date: "2026-01-01",
      first_seen_source_label: "1.1A",
      first_seen_source_order: 1,
      catalog_category: "主题甲",
      catalog_search_text: "",
      is_active: true,
      question_count: 1,
      scored_item_count: 2
    },
    {
      logical_item_id: RDL_ITEM,
      module: "rdl",
      title: "RDL Material",
      first_seen_date: "2026-01-02",
      first_seen_source_label: "1.2A",
      first_seen_source_order: 1,
      catalog_category: "通知公告",
      catalog_search_text: "",
      is_active: true,
      question_count: 1,
      scored_item_count: 1
    },
    {
      logical_item_id: RAP_ITEM,
      module: "rap",
      title: "RAP Material",
      first_seen_date: "2026-01-03",
      first_seen_source_label: "1.3A",
      first_seen_source_order: 1,
      catalog_category: "生态环境",
      catalog_search_text: "",
      is_active: true,
      question_count: 3,
      scored_item_count: 3
    },
    {
      logical_item_id: "fs-ctw-1",
      module: "ctw",
      title: "FS CTW One",
      first_seen_date: "2026-02-01",
      first_seen_source_label: "2.1A",
      first_seen_source_order: 1,
      catalog_category: null,
      catalog_search_text: "",
      is_active: true,
      question_count: 1,
      scored_item_count: 10
    },
    {
      logical_item_id: "fs-m2-ctw",
      module: "ctw",
      title: "FS M2 CTW",
      first_seen_date: "2026-02-01",
      first_seen_source_label: "2.1A",
      first_seen_source_order: 8,
      catalog_category: null,
      catalog_search_text: "",
      is_active: true,
      question_count: 1,
      scored_item_count: 10
    }
  ];
  const questions = [
    {
      question_id: "ctw-q1",
      logical_item_id: CTW_ITEM,
      question_order: 1,
      module: "ctw",
      question_type: "ctw",
      stem: "Complete the passage.",
      raw_display_text: null,
      passage_id: null,
      material_id: null,
      correct_option_id: null,
      insert_sentence: null,
      correct_anchor_id: null,
      target_paragraph_id: null,
      correct_sentence_id: null,
      question_category: null
    },
    {
      question_id: "rdl-q1",
      logical_item_id: RDL_ITEM,
      question_order: 1,
      module: "rdl",
      question_type: "rdl",
      stem: "What is the notice about?",
      raw_display_text: null,
      passage_id: null,
      material_id: "RDL-001",
      correct_option_id: "opt-b",
      insert_sentence: null,
      correct_anchor_id: null,
      target_paragraph_id: null,
      correct_sentence_id: null,
      question_category: null
    },
    {
      question_id: "rap-q1",
      logical_item_id: RAP_ITEM,
      question_order: 1,
      module: "rap",
      question_type: "rap_sentence_insertion",
      stem: "Where should the sentence go?",
      raw_display_text: null,
      passage_id: "rap-p1",
      material_id: null,
      correct_option_id: null,
      insert_sentence: "The inserted sentence.",
      correct_anchor_id: "anchor-2",
      target_paragraph_id: null,
      correct_sentence_id: null,
      question_category: "推断题"
    },
    {
      question_id: "rap-q2",
      logical_item_id: RAP_ITEM,
      question_order: 2,
      module: "rap",
      question_type: "rap_sentence_selection",
      stem: "Which sentence best supports the claim?",
      raw_display_text: null,
      passage_id: "rap-p1",
      material_id: null,
      correct_option_id: null,
      insert_sentence: null,
      correct_anchor_id: null,
      target_paragraph_id: "rap-p1-para",
      correct_sentence_id: "rap-p1-s2",
      question_category: "推断题"
    },
    {
      question_id: "rap-q3",
      logical_item_id: RAP_ITEM,
      question_order: 3,
      module: "rap",
      question_type: "rap_multiple_choice",
      stem: "What is the main idea?",
      raw_display_text: null,
      passage_id: "rap-p1",
      material_id: null,
      correct_option_id: "rap-opt-b",
      insert_sentence: null,
      correct_anchor_id: null,
      target_paragraph_id: null,
      correct_sentence_id: null,
      question_category: "主旨题"
    }
  ];
  const options = [
    { question_id: "rdl-q1", option_id: "opt-a", option_order: 1, option_text: "Closed Monday" },
    { question_id: "rdl-q1", option_id: "opt-b", option_order: 2, option_text: "New opening hours" },
    { question_id: "rdl-q1", option_id: "opt-c", option_order: 3, option_text: "A job opening" },
    { question_id: "rap-q3", option_id: "rap-opt-a", option_order: 1, option_text: "The reef is healthy." },
    { question_id: "rap-q3", option_id: "rap-opt-b", option_order: 2, option_text: "The reef is changing." }
  ];
  const ctwParagraphs = [
    { question_id: "ctw-q1", paragraph_id: "ctw-p1", paragraph_order: 1, raw_text: "The ac____ and res____." }
  ];
  const ctwSlots = [
    {
      question_id: "ctw-q1",
      slot_id: "slot-a",
      slot_order: 1,
      paragraph_id: "ctw-p1",
      answer: "access",
      prefix: "ac",
      display_text: "access",
      missing_text: "cess"
    },
    {
      question_id: "ctw-q1",
      slot_id: "slot-b",
      slot_order: 2,
      paragraph_id: "ctw-p1",
      answer: "resources",
      prefix: "res",
      display_text: "resources",
      missing_text: "ources"
    }
  ];
  const materials = [
    {
      material_id: "RDL-001",
      title: "Library Notice",
      material_type: "notice",
      instruction: "Read a notice.",
      image_asset_path: "reading/rdl/RDL-001/material_final.png",
      hitbox_data_path: "reading/rdl/RDL-001/selection_map.json"
    }
  ];
  const passages = [
    { passage_id: "rap-p1", logical_item_id: RAP_ITEM, title: "Coral Reef" }
  ];
  const paragraphs = [
    {
      passage_id: "rap-p1",
      paragraph_id: "rap-p1-para",
      paragraph_order: 1,
      paragraph_text: "First sentence. Second sentence.",
      raw_text: "First sentence. Second sentence."
    }
  ];
  const sentences = [
    {
      passage_id: "rap-p1",
      paragraph_id: "rap-p1-para",
      sentence_id: "rap-p1-s1",
      sentence_order: 1,
      sentence_text: "First sentence."
    },
    {
      passage_id: "rap-p1",
      paragraph_id: "rap-p1-para",
      sentence_id: "rap-p1-s2",
      sentence_order: 2,
      sentence_text: "Second sentence."
    }
  ];
  const anchors = [
    {
      question_id: "rap-q1",
      passage_id: "rap-p1",
      anchor_id: "anchor-1",
      anchor_order: 1,
      paragraph_id: "rap-p1-para",
      boundary_index: 0,
      after_sentence_id: null
    },
    {
      question_id: "rap-q1",
      passage_id: "rap-p1",
      anchor_id: "anchor-2",
      anchor_order: 2,
      paragraph_id: "rap-p1-para",
      boundary_index: 1,
      after_sentence_id: "rap-p1-s1"
    },
    {
      question_id: "rap-q1",
      passage_id: "rap-p1",
      anchor_id: "anchor-3",
      anchor_order: 3,
      paragraph_id: "rap-p1-para",
      boundary_index: 2,
      after_sentence_id: "rap-p1-s2"
    }
  ];
  return {
    reading_logical_items: logicalItems,
    reading_questions: questions,
    reading_question_options: options,
    reading_ctw_paragraphs: ctwParagraphs,
    reading_ctw_slots: ctwSlots,
    reading_materials: materials,
    reading_passages: passages,
    reading_passage_paragraphs: paragraphs,
    reading_passage_sentences: sentences,
    reading_rap_insertion_anchors: anchors,
    reading_source_occurrences: fullSetOccurrences()
  };
}

function fullSetOccurrences() {
  const specs = [
    ["fs-ctw-1", "ctw", 10, "m1", 1, 1, 10],
    ["fs-rdl-short", "rdl", 2, "m1", 2, 11, 12],
    ["fs-rdl-long", "rdl", 3, "m1", 3, 13, 15],
    ["fs-rap-1", "rap", 5, "m1", 4, 16, 20],
    ["fs-ctw-2", "ctw", 10, "m1", 5, 21, 30],
    ["fs-rap-2", "rap", 5, "m1", 6, 31, 35],
    ["fs-m2-ctw", "ctw", 10, "m2", 1, 1, 10],
    ["fs-m2-rap", "rap", 5, "m2", 2, 11, 15]
  ];
  return specs.map(([itemId, module, score, sourceModule, sourceOrder, start, end], index) => ({
    occurrence_id: `occ-${itemId}`,
    logical_item_id: itemId,
    source_label: "2.1A",
    occurrence_date: "2026-02-01",
    source_module: sourceModule,
    source_order: sourceOrder,
    source_question_start: start,
    source_question_end: end,
    reading_logical_items: [{ module, scored_item_count: score }],
    __index: index
  }));
}

function createDb(rpcHandlers = {}) {
  const calls = [];
  const tableRows = tables();
  function from(table) {
    const filters = [];
    const orders = [];
    function apply() {
      let data = [...(tableRows[table] ?? [])];
      for (const filter of filters) {
        if (filter.kind === "eq") {
          data = data.filter((row) => String(row[filter.column]) === String(filter.value));
        } else {
          data = data.filter((row) => filter.values.has(String(row[filter.column])));
        }
      }
      for (const order of orders) {
        data = [...data].sort((left, right) =>
          String(left[order.column] ?? "").localeCompare(String(right[order.column] ?? ""))
          * (order.descending ? -1 : 1)
        );
      }
      return data;
    }
    const builder = {
      select() {
        return builder;
      },
      eq(column, value) {
        filters.push({ kind: "eq", column, value });
        return builder;
      },
      in(column, values) {
        filters.push({ kind: "in", column, values: new Set((values ?? []).map(String)) });
        return builder;
      },
      order(column, options = {}) {
        orders.push({ column, descending: options.ascending === false });
        return builder;
      },
      range(fromIndex, toIndex) {
        return Promise.resolve({
          data: apply().slice(fromIndex, toIndex + 1),
          error: null
        });
      },
      maybeSingle() {
        return Promise.resolve({ data: apply()[0] ?? null, error: null });
      },
      then(resolve, reject) {
        return Promise.resolve({ data: apply(), error: null }).then(resolve, reject);
      }
    };
    return builder;
  }
  return {
    calls,
    from,
    async rpc(name, params) {
      calls.push({ name, params });
      const handler = rpcHandlers[name];
      return handler ? handler(params) : { data: [], error: null };
    }
  };
}

function materialRpcHandlers() {
  return {
    admin_stats_group_activity: () => ({
      data: [{
        item_id: CTW_ITEM,
        practice_type: "ctw",
        group_attempt_count: 10,
        complete_attempt_count: 9,
        participant_count: 7,
        first_sample_students: 5,
        first_valid_students: 4,
        first_correct: 4,
        first_total: 8,
        first_accuracy: 0.5,
        accuracy_rank: 3,
        total_count: 1
      }],
      error: null
    }),
    admin_stats_question_performance: () => ({
      data: [{
        item_id: CTW_ITEM,
        practice_type: "ctw",
        question_identity: "q:ctw-q1",
        point_identity: "q:ctw-q1:slot-a",
        question_order: 1,
        point_order: 1,
        answer_rows: 4,
        valid_answers: 4,
        correct_answers: 3,
        student_count: 4,
        unanswered_answers: 0,
        ungraded_answers: 0,
        accuracy: 0.75
      }],
      error: null
    }),
    admin_stats_reading_material_first_elapsed: () => ({
      data: [{
        first_timed_students: 4,
        first_elapsed_seconds: 480,
        first_average_elapsed_seconds: 120
      }],
      error: null
    })
  };
}

test("Reading material detail merges every content point and keeps missing samples visible", async () => {
  const db = createDb(materialRpcHandlers());
  const result = await loadReadingMaterialDetail(db, {
    range,
    tab: "ctw",
    itemId: CTW_ITEM
  });
  assert.ok(result);
  assert.equal(result.material.title, "CTW Material");
  assert.equal(result.material.displayNumber, "001");
  assert.equal(result.material.category, "主题甲");
  assert.equal(result.overview.firstSampleStudents, 5);
  assert.equal(result.overview.firstValidStudents, 4);
  assert.equal(result.overview.firstAccuracy, 0.5);
  assert.equal(result.overview.firstAverageElapsedSeconds, 120);
  assert.equal(result.overview.participantCount, 7);
  assert.equal(result.overview.practiceCount, 9);
  assert.equal(result.points.length, 2);

  const slotOne = result.points.find((point) => point.pointIdentity === "q:ctw-q1:slot-a");
  assert.equal(slotOne.label, "第 1 空");
  assert.equal(slotOne.correctAnswerLabel, "access");
  assert.equal(slotOne.validAnswers, 4);
  assert.equal(slotOne.accuracy, 0.75);
  assert.equal(slotOne.sampleState, "scored");

  const slotTwo = result.points.find((point) => point.pointIdentity === "q:ctw-q1:slot-b");
  assert.equal(slotTwo.validAnswers, 0);
  assert.equal(slotTwo.answerRows, 0);
  assert.equal(slotTwo.missingAnswers, 5);
  assert.equal(slotTwo.sampleState, "missing-answers");

  const performanceCall = db.calls.find(
    (call) => call.name === "admin_stats_question_performance"
  );
  assert.deepEqual(
    performanceCall.params.p_source_kinds,
    ["reading_independent", "reading_full_set"]
  );
  assert.equal(performanceCall.params.p_selection, "first");
  assert.equal(performanceCall.params.p_include_specialty, false);
  assert.ok(db.calls.every((call) => !String(call.name).includes("attempt")));
});

test("CTW question detail requires a slot point identity and returns the exact slot content", async () => {
  const db = createDb({
    admin_stats_reading_question_detail: () => ({
      data: [{
        item_id: CTW_ITEM,
        point_identity: "q:ctw-q1:slot-b",
        question_identity: "q:ctw-q1",
        question_order: 1,
        point_order: 2,
        sample_context: "material",
        category: null,
        valid_answers: 4,
        correct_answers: 1,
        wrong_answers: 3,
        student_count: 4,
        accuracy: 0.25,
        accuracy_rank: null,
        answer_rows: 5,
        unanswered_answers: 1,
        ungraded_answers: 0,
        unparseable_wrong_answers: 0,
        first_sample_students: 5
      }],
      error: null
    })
  });

  const invalid = await loadReadingQuestionDetail(db, {
    range,
    tab: "ctw",
    itemId: CTW_ITEM,
    pointIdentity: "q:ctw-q1",
    context: "material",
    category: null
  });
  assert.equal(invalid, null);

  const result = await loadReadingQuestionDetail(db, {
    range,
    tab: "ctw",
    itemId: CTW_ITEM,
    pointIdentity: "q:ctw-q1:slot-b",
    context: "material",
    category: null
  });
  assert.ok(result);
  assert.equal(result.question.pointKind, "ctw-slot");
  assert.equal(result.question.slotId, "slot-b");
  assert.equal(result.question.correctAnswerLabel, "resources");
  assert.equal(result.question.ctwSlots.length, 2);
  assert.equal(result.question.ctwSlots.find((slot) => slot.isTarget).slotOrder, 2);
  assert.equal(result.stats.validAnswers, 4);
  assert.equal(result.stats.accuracy, 0.25);
  assert.equal(result.stats.missingAnswers, 0);
  assert.equal(result.stats.sampleState, "scored");
});

test("RAP question detail renders insertion, sentence selection and choice answers by real identity", async () => {
  const db = createDb({
    admin_stats_reading_question_detail: (params) => ({
      data: [{
        item_id: RAP_ITEM,
        point_identity: params.p_point_identity,
        question_identity: params.p_point_identity,
        question_order: params.p_point_identity === "q:rap-q1" ? 1 : params.p_point_identity === "q:rap-q2" ? 2 : 3,
        point_order: params.p_point_identity === "q:rap-q1" ? 1 : params.p_point_identity === "q:rap-q2" ? 2 : 3,
        sample_context: params.p_context,
        category: params.p_category,
        valid_answers: 5,
        correct_answers: 2,
        wrong_answers: 3,
        student_count: 5,
        accuracy: 0.4,
        accuracy_rank: params.p_context === "rap_category" ? 2 : null,
        answer_rows: 5,
        unanswered_answers: 0,
        ungraded_answers: 0,
        unparseable_wrong_answers: 0,
        first_sample_students: params.p_context === "rap_category" ? null : 5
      }],
      error: null
    })
  });

  const insertion = await loadReadingQuestionDetail(db, {
    range,
    tab: "rap",
    itemId: RAP_ITEM,
    pointIdentity: "q:rap-q1",
    context: "rap-category",
    category: "推断题"
  });
  assert.ok(insertion);
  assert.equal(insertion.context, "rap-category");
  assert.equal(insertion.category, "推断题");
  assert.equal(insertion.question.correctAnswerLabel, "位置 2");
  assert.equal(insertion.question.insertSentence, "The inserted sentence.");
  assert.equal(insertion.question.anchors.length, 3);
  const correctAnchor = insertion.question.anchors.find((anchor) => anchor.isCorrect);
  assert.equal(correctAnchor.anchorOrder, 2);
  assert.match(correctAnchor.label, /第 1 段第 1 句之后/);
  assert.equal(insertion.stats.rank, 2);
  assert.equal(insertion.stats.missingAnswers, 0);
  assert.equal(
    db.calls.find((call) => call.name === "admin_stats_reading_question_detail").params.p_context,
    "rap_category"
  );

  const selection = await loadReadingQuestionDetail(db, {
    range,
    tab: "rap",
    itemId: RAP_ITEM,
    pointIdentity: "q:rap-q2",
    context: "material",
    category: null
  });
  assert.ok(selection);
  assert.equal(selection.question.correctAnswerLabel, "第 2 句");
  assert.equal(selection.question.correctSentenceText, "Second sentence.");
  const correctSentence = selection.question.passage.paragraphs
    .flatMap((paragraph) => paragraph.sentences)
    .find((sentence) => sentence.isCorrect);
  assert.equal(correctSentence.sentenceOrder, 2);

  const choice = await loadReadingQuestionDetail(db, {
    range,
    tab: "rap",
    itemId: RAP_ITEM,
    pointIdentity: "q:rap-q3",
    context: "material",
    category: null
  });
  assert.ok(choice);
  assert.equal(choice.question.questionType, "rap_multiple_choice");
  assert.equal(choice.question.correctAnswerLabel, "B. The reef is changing.");
  assert.equal(choice.question.options.find((option) => option.isCorrect).optionId, "rap-opt-b");
});

test("RDL material detail and question content expose the image and choice answer key", async () => {
  const db = createDb({
    admin_stats_group_activity: () => ({
      data: [{
        group_attempt_count: 2,
        complete_attempt_count: 2,
        participant_count: 2,
        first_sample_students: 2,
        first_valid_students: 2,
        first_accuracy: 0.5,
        accuracy_rank: 1,
        total_count: 1
      }],
      error: null
    }),
    admin_stats_question_performance: () => ({
      data: [{
        item_id: RDL_ITEM,
        point_identity: "q:rdl-q1",
        valid_answers: 2,
        correct_answers: 1,
        student_count: 2,
        answer_rows: 2,
        unanswered_answers: 0,
        ungraded_answers: 0,
        accuracy: 0.5
      }],
      error: null
    }),
    admin_stats_reading_material_first_elapsed: () => ({
      data: [{ first_timed_students: 2, first_average_elapsed_seconds: 100 }],
      error: null
    }),
    admin_stats_reading_question_detail: () => ({
      data: [{
        item_id: RDL_ITEM,
        point_identity: "q:rdl-q1",
        question_identity: "q:rdl-q1",
        question_order: 1,
        point_order: 1,
        sample_context: "material",
        category: null,
        valid_answers: 2,
        correct_answers: 1,
        wrong_answers: 1,
        student_count: 2,
        accuracy: 0.5,
        accuracy_rank: null,
        answer_rows: 2,
        unanswered_answers: 0,
        ungraded_answers: 0,
        unparseable_wrong_answers: 0,
        first_sample_students: 2
      }],
      error: null
    })
  });

  const material = await loadReadingMaterialDetail(db, {
    range,
    tab: "rdl",
    itemId: RDL_ITEM
  });
  assert.ok(material);
  assert.equal(material.material.materialType, "notice");
  assert.equal(material.material.instruction, "Read a notice.");
  assert.equal(material.points.length, 1);

  const question = await loadReadingQuestionDetail(db, {
    range,
    tab: "rdl",
    itemId: RDL_ITEM,
    pointIdentity: "q:rdl-q1",
    context: "material",
    category: null
  });
  assert.ok(question);
  assert.equal(question.question.questionType, "rdl");
  assert.equal(question.question.correctAnswerLabel, "B. New opening hours");
  assert.equal(question.question.material.title, "Library Notice");
  assert.equal(
    question.question.material.imageUrl,
    "https://assets.example.com/reading/rdl/RDL-001/material_final.png"
  );
  assert.equal(question.question.options.length, 3);
  assert.equal(question.question.options.filter((option) => option.isCorrect).length, 1);
});

test("Reading error answers and student lists map exact aggregates and labels", async () => {
  const db = createDb({
    admin_stats_reading_error_answers: () => ({
      data: [{
        answer_group_key: "opt-b",
        answer_kind: "option",
        raw_answer: "opt-b",
        raw_variant_count: 1,
        answer_count: 3,
        student_count: 3,
        participant_count: 5,
        total_count: 1
      }],
      error: null
    }),
    admin_stats_reading_error_answer_students: () => ({
      data: [{
        student_id: "20000000-0000-4000-8000-000000000001",
        display_name: "一学生",
        account: "s1@example.com",
        submit_count: 2,
        total_count: 1
      }],
      error: null
    })
  });
  const errors = await loadReadingErrorAnswers(db, {
    range: rangeFebruary,
    tab: "rap",
    itemId: RAP_ITEM,
    pointIdentity: "q:rap-q3",
    context: "material",
    category: null,
    selection: "first",
    page: 2
  });
  assert.equal(errors.total, 1);
  assert.equal(errors.hasMore, false);
  assert.equal(errors.participantCount, 5);
  assert.equal(errors.groups[0].answerGroupKey, "opt-b");
  assert.equal(errors.groups[0].studentCount, 3);
  const errorCall = db.calls.find((call) => call.name === "admin_stats_reading_error_answers");
  assert.equal(errorCall.params.p_selection, "first");
  assert.equal(errorCall.params.p_page, 2);
  assert.equal(errorCall.params.p_from, "2026-02-01");

  const students = await loadReadingErrorAnswerStudents(db, {
    range: rangeFebruary,
    tab: "rap",
    itemId: RAP_ITEM,
    pointIdentity: "q:rap-q3",
    context: "material",
    category: null,
    selection: "first",
    answerGroupKey: "opt-b",
    page: 1
  });
  assert.equal(students.total, 1);
  assert.equal(students.students[0].displayName, "一学生");
  assert.equal(students.students[0].submitCount, 2);

  const distributionCall = db.calls.find(
    (call) => call.name === "admin_stats_reading_error_answers"
  );
  const studentCall = db.calls.find(
    (call) => call.name === "admin_stats_reading_error_answer_students"
  );
  for (const key of [
    "p_item_id",
    "p_point_identity",
    "p_practice_type",
    "p_context",
    "p_category",
    "p_from",
    "p_to",
    "p_selection",
    "p_include_specialty"
  ]) {
    assert.equal(
      studentCall.params[key],
      distributionCall.params[key],
      `${key} matches between distribution and students`
    );
  }
});

test("Reading error labels use option text, insertion position and sentence identity", () => {
  const question = {
    options: [
      { optionId: "opt-a", optionOrder: 1, label: "A", text: "Alpha", isCorrect: false },
      { optionId: "opt-b", optionOrder: 2, label: "B", text: "Beta", isCorrect: true }
    ],
    anchors: [
      { anchorId: "anchor-2", anchorOrder: 2, label: "位置 2 · 第 1 段第 1 句之后" }
    ],
    passage: {
      paragraphs: [{
        paragraphOrder: 1,
        sentences: [{
          sentenceId: "s2",
          sentenceOrder: 2,
          text: "Second sentence."
        }]
      }]
    }
  };
  const optionGroup = mapReadingErrorAnswerGroup({
    answer_group_key: "opt-b",
    answer_kind: "option",
    raw_answer: "opt-b",
    answer_count: "3",
    student_count: "2",
    raw_variant_count: "1",
    participant_count: "5",
    total_count: "1"
  });
  assert.equal(formatReadingErrorAnswerLabel(optionGroup, question), "B. Beta");

  const insertionGroup = mapReadingErrorAnswerGroup({
    answer_group_key: "anchor-2",
    answer_kind: "insertion_anchor",
    raw_answer: "anchor-2",
    answer_count: "1",
    student_count: "1",
    raw_variant_count: "1",
    participant_count: "5",
    total_count: "1"
  });
  assert.equal(
    formatReadingErrorAnswerLabel(insertionGroup, question),
    "位置 2 · 第 1 段第 1 句之后"
  );

  const sentenceGroup = mapReadingErrorAnswerGroup({
    answer_group_key: "s2",
    answer_kind: "sentence_selection",
    raw_answer: "s2",
    answer_count: "1",
    student_count: "1",
    raw_variant_count: "1",
    participant_count: "5",
    total_count: "1"
  });
  assert.equal(
    formatReadingErrorAnswerLabel(sentenceGroup, question),
    "第 1 段第 2 句：Second sentence."
  );
  assert.equal(normalizeReadingPointIdentity("rap-q1"), "q:rap-q1");
  assert.equal(readingCtwPointIdentity("ctw-q1", "slot-a"), "q:ctw-q1:slot-a");
  assert.equal(
    readingPointSampleState({ validAnswers: 0, answerRows: 1, missingAnswers: 0 }),
    "no-valid-answers"
  );
  assert.equal(
    readingPointSampleState({ validAnswers: 0, answerRows: 0, missingAnswers: 2 }),
    "missing-answers"
  );
});

test("Full Set detail uses catalog metadata, Phase 4 type rows and original module order", async () => {
  const db = createDb({
    admin_stats_full_set_ranking: () => ({
      data: [{
        full_set_id: FULL_SET_ID,
        first_sample_students: 5,
        first_valid_students: 4,
        first_correct: 30,
        first_total: 50,
        first_accuracy: 0.6,
        participant_count: 6,
        practice_count: 7,
        accuracy_rank: 2,
        total_count: 1
      }],
      error: null
    }),
    admin_stats_full_set_type_performance: () => ({
      data: [
        { practice_type: "ctw", student_count: 3, full_set_count: 1, correct_points: 20, total_points: 30, accuracy: 0.666667 },
        { practice_type: "rdl", student_count: 2, full_set_count: 1, correct_points: 4, total_points: 5, accuracy: 0.8 },
        { practice_type: "rap", student_count: 4, full_set_count: 1, correct_points: 12, total_points: 15, accuracy: 0.8 }
      ],
      error: null
    }),
    admin_stats_reading_full_set_groups: () => ({
      data: [
        {
          source_module: "m1",
          source_order: 1,
          occurrence_id: "occ-fs-ctw-1",
          item_id: "fs-ctw-1",
          practice_type: "ctw",
          source_question_start: 1,
          source_question_end: 10,
          expected_points: 10,
          first_set_students: 5,
          type_valid_students: 3,
          valid_students: 3,
          correct_points: 8,
          total_points: 10,
          accuracy: 0.8
        },
        {
          source_module: "m2",
          source_order: 1,
          occurrence_id: "occ-fs-m2-ctw",
          item_id: "fs-m2-ctw",
          practice_type: "ctw",
          source_question_start: 1,
          source_question_end: 10,
          expected_points: 10,
          first_set_students: 5,
          type_valid_students: 3,
          valid_students: 3,
          correct_points: 7,
          total_points: 10,
          accuracy: 0.7
        }
      ],
      error: null
    })
  });
  const result = await loadReadingFullSetDetail(db, {
    range: rangeFebruary,
    fullSetId: FULL_SET_ID
  });
  assert.ok(result);
  assert.equal(result.fullSet.fullSetId, FULL_SET_ID);
  assert.equal(result.fullSet.sourceLabel, "2.1A");
  assert.equal(result.overview.firstAccuracy, 0.6);
  assert.equal(result.overview.participantCount, 6);
  assert.equal(result.overview.practiceCount, 7);
  assert.equal(result.types.length, 3);
  assert.equal(result.groups.length, 2);
  assert.deepEqual(
    result.groups.map((group) => [group.module, group.sourceOrder, group.itemId]),
    [["m1", 1, "fs-ctw-1"], ["m2", 1, "fs-m2-ctw"]]
  );
  assert.equal(result.groups[0].title, "FS CTW One");
  assert.equal(result.groups[0].displayNumber, "002");
  const overviewCall = db.calls.find((call) => call.name === "admin_stats_full_set_ranking");
  assert.deepEqual(overviewCall.params.p_full_set_ids, [FULL_SET_ID]);
});

test("Phase 5 routes preserve range, source, category and loaded pages", () => {
  assert.equal(
    readingMaterialDetailApiPath({
      itemId: CTW_ITEM,
      tab: "ctw",
      range: rangeFebruary
    }),
    `/api/admin/statistics/reading/materials/${CTW_ITEM}?tab=ctw&range=custom&from=2026-02-01&to=2026-02-28`
  );
  assert.match(
    readingQuestionDetailApiPath({
      itemId: RAP_ITEM,
      pointIdentity: "q:rap-q1",
      tab: "rap",
      context: "rap-category",
      category: "推断题",
      range: rangeFebruary
    }),
    /context=rap-category/
  );
  assert.match(
    readingQuestionErrorApiPath({
      itemId: RAP_ITEM,
      pointIdentity: "q:rap-q1",
      tab: "rap",
      context: "rap-category",
      category: "推断题",
      range: rangeFebruary,
      selection: "first",
      page: 2
    }),
    /selection=first/
  );
  assert.match(
    readingQuestionErrorStudentsApiPath({
      itemId: RAP_ITEM,
      pointIdentity: "q:rap-q1",
      tab: "rap",
      context: "material",
      category: null,
      range,
      selection: "all",
      answerGroupKey: "opt-b",
      page: 1
    }),
    /key=opt-b/
  );
  assert.equal(
    readingFullSetDetailApiPath({ fullSetId: FULL_SET_ID, range: rangeFebruary }),
    `/api/admin/statistics/reading/full-sets/${FULL_SET_ID}?range=custom&from=2026-02-01&to=2026-02-28`
  );

  const questionHref = readingQuestionDetailHref(RAP_ITEM, "q:rap-q1", {
    tab: "rap",
    source: "category",
    range: rangeFebruary,
    home: { search: "coral", pages: 3 },
    category: "推断题",
    dimension: "question_category",
    categoryPages: 2
  });
  assert.match(questionHref, /source=category/);
  assert.match(questionHref, /category=%E6%8E%A8%E6%96%AD%E9%A2%98/);
  assert.match(questionHref, /dimension=question_category/);
  assert.match(questionHref, /categoryPages=2/);
  assert.match(questionHref, /search=coral/);
  assert.match(questionHref, /pages=3/);

  const materialHref = readingMaterialDetailHref(CTW_ITEM, {
    tab: "ctw",
    source: "ranking",
    home: { search: "fossil", pages: 2 }
  });
  assert.match(materialHref, /^\/teacher\/reading\/statistics\/materials\//);
  assert.match(materialHref, /source=ranking/);
  assert.match(materialHref, /search=fossil/);

  const fullSetHref = readingFullSetDetailHref(FULL_SET_ID, {
    home: { search: "2026", pages: 2 },
    range: rangeFebruary
  });
  assert.match(fullSetHref, /tab=full-set/);
  assert.match(fullSetHref, /range=custom/);
  assert.match(fullSetHref, /search=2026/);

  const categoryHref = readingCategoryHref({
    tab: "rap",
    dimension: "question_category",
    category: "推断题",
    range: rangeFebruary,
    home: { search: "coral", pages: 2 },
    categoryPages: 3
  });
  assert.match(categoryHref, /categoryPages=3/);
  assert.match(categoryHref, /pages=2/);
});
