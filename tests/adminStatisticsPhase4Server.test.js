const assert = require("node:assert/strict");
const test = require("node:test");

const {
  buildReadingCatalog,
  readingItemIdsForDisplayNumber
} = require("../lib/adminStatistics/readingCatalog.ts");
const {
  loadReadingMaterialRanking,
  loadReadingFullSetRanking
} = require("../lib/adminStatistics/readingRanking.server.ts");
const {
  loadReadingMaterialCategories,
  loadReadingQuestionCategories,
  loadReadingCategoryDetail,
  loadReadingFullSetTypes
} = require("../lib/adminStatistics/readingAnalysis.server.ts");
const {
  readingHomeHref,
  readingCategoryHref,
  readingMaterialDetailHref,
  readingQuestionDetailHref,
  readingFullSetDetailHref,
  readingTabDimension
} = require("../lib/adminStatistics/readingRoutes.ts");

const range = { kind: "all", from: null, to: null, label: "全部时间" };

const seeds = [
  {
    itemId: "ctw-1",
    module: "ctw",
    title: "Fossil Hunt",
    firstSeenDate: "2026-07-04",
    firstSeenSourceLabel: "7.4A",
    firstSeenSourceOrder: 1,
    catalogCategory: "历史考古",
    isActive: true,
    questionCount: 1,
    scoredItemCount: 10,
    materialType: null,
    materialInstruction: null,
    occurrences: [{ occurrenceDate: "2026-07-04", sourceLabel: "7.4A" }]
  },
  {
    itemId: "ctw-2",
    module: "ctw",
    title: "Wind Power",
    firstSeenDate: "2026-07-05",
    firstSeenSourceLabel: "7.5A",
    firstSeenSourceOrder: 1,
    catalogCategory: "科技工程",
    isActive: false,
    questionCount: 1,
    scoredItemCount: 10,
    materialType: null,
    materialInstruction: null,
    occurrences: [{ occurrenceDate: "2026-07-05", sourceLabel: "7.5A" }]
  },
  {
    itemId: "rdl-1",
    module: "rdl",
    title: "Library Notice",
    firstSeenDate: "2026-06-01",
    firstSeenSourceLabel: "6.1A",
    firstSeenSourceOrder: 1,
    catalogCategory: "通知公告",
    isActive: true,
    questionCount: 2,
    scoredItemCount: 2,
    materialType: "notice",
    materialInstruction: "Read a notice.",
    occurrences: [{ occurrenceDate: "2026-06-01", sourceLabel: "6.1A" }]
  },
  {
    itemId: "rap-1",
    module: "rap",
    title: "Coral Reef",
    firstSeenDate: "2026-05-03",
    firstSeenSourceLabel: "5.3A",
    firstSeenSourceOrder: 1,
    catalogCategory: "生态环境",
    isActive: true,
    questionCount: 4,
    scoredItemCount: 4,
    materialType: null,
    materialInstruction: null,
    occurrences: [{ occurrenceDate: "2026-05-03", sourceLabel: "5.3A" }]
  }
];

function createDb(options) {
  const calls = [];
  const rowsByTable = options.tables ?? {};
  return {
    calls,
    from(table) {
      return tableQuery(rowsByTable[table] ?? []);
    },
    async rpc(name, params) {
      calls.push({ name, params });
      const handler = options.rpc?.[name];
      if (!handler) return { data: [], error: null };
      return handler(params);
    }
  };
}

function tableQuery(rows) {
  let filtered = [...rows];
  const builder = {
    select() {
      return builder;
    },
    eq(column, value) {
      filtered = filtered.filter((row) => String(row[column]) === String(value));
      return builder;
    },
    order(column, options = {}) {
      const direction = options.ascending === false ? -1 : 1;
      filtered = [...filtered].sort((left, right) =>
        String(left[column] ?? "").localeCompare(String(right[column] ?? "")) * direction
      );
      return builder;
    },
    range(from, to) {
      return Promise.resolve({
        data: filtered.slice(from, to + 1),
        error: null
      });
    }
  };
  return builder;
}

function catalogTables() {
  return {
    reading_logical_items: [
      {
        logical_item_id: "ctw-1",
        module: "ctw",
        title: "Fossil Hunt",
        first_seen_date: "2026-07-04",
        first_seen_source_label: "7.4A",
        first_seen_source_order: 1,
        catalog_category: "历史考古",
        is_active: true,
        question_count: 1,
        scored_item_count: 10,
        catalog_search_text: "ancient fossil discovery"
      },
      {
        logical_item_id: "ctw-2",
        module: "ctw",
        title: "Wind Power",
        first_seen_date: "2026-07-05",
        first_seen_source_label: "7.5A",
        first_seen_source_order: 1,
        catalog_category: "科技工程",
        is_active: false,
        question_count: 1,
        scored_item_count: 10,
        catalog_search_text: "turbine energy"
      },
      {
        logical_item_id: "rdl-1",
        module: "rdl",
        title: "Library Notice",
        first_seen_date: "2026-06-01",
        first_seen_source_label: "6.1A",
        first_seen_source_order: 1,
        catalog_category: "通知公告",
        is_active: true,
        question_count: 2,
        scored_item_count: 2,
        catalog_search_text: "library closed Monday"
      },
      {
        logical_item_id: "rap-1",
        module: "rap",
        title: "Coral Reef",
        first_seen_date: "2026-05-03",
        first_seen_source_label: "5.3A",
        first_seen_source_order: 1,
        catalog_category: "生态环境",
        is_active: true,
        question_count: 4,
        scored_item_count: 4,
        catalog_search_text: "coral bleaching"
      }
    ],
    reading_source_occurrences: [
      {
        logical_item_id: "ctw-1",
        occurrence_date: "2026-07-04",
        source_label: "7.4A"
      },
      {
        logical_item_id: "ctw-2",
        occurrence_date: "2026-07-05",
        source_label: "7.5A"
      },
      {
        logical_item_id: "rdl-1",
        occurrence_date: "2026-06-01",
        source_label: "6.1A"
      },
      {
        logical_item_id: "rap-1",
        occurrence_date: "2026-05-03",
        source_label: "5.3A"
      }
    ],
    reading_questions: [
      { logical_item_id: "rdl-1", material_id: "material-1", module: "rdl" }
    ],
    reading_materials: [
      { material_id: "material-1", material_type: "notice", instruction: "Read a notice." }
    ]
  };
}

test("Reading catalogue search resolves exact display numbers without reading content", () => {
  const catalog = buildReadingCatalog(seeds);
  const ctw = catalog.byModule.ctw;
  assert.deepEqual(ctw.map((item) => item.displayNumber), ["001", "002"]);
  assert.equal(catalog.byItemId.get("rdl-1").materialType, "notice");
  assert.equal(catalog.byItemId.get("ctw-2").isActive, false);

  assert.deepEqual(readingItemIdsForDisplayNumber(ctw, "001"), ["ctw-1"]);
  assert.deepEqual(readingItemIdsForDisplayNumber(ctw, "1"), ["ctw-1"]);
  assert.deepEqual(readingItemIdsForDisplayNumber(ctw, "002"), ["ctw-2"]);
  assert.deepEqual(readingItemIdsForDisplayNumber(ctw, "Baroque"), []);
});

test("Reading material ranking maps RPC rows and resolves catalogue metadata", async () => {
  const db = createDb({
    tables: catalogTables(),
    rpc: {
      admin_stats_group_activity: () => ({
        data: [{
          item_id: "ctw-1",
          practice_type: "ctw",
          group_attempt_count: "7",
          participant_count: "5",
          first_sample_students: "6",
          first_valid_students: "5",
          first_accuracy: "0.4",
          accuracy_rank: "1",
          total_count: "1"
        }],
        error: null
      })
    }
  });

  const result = await loadReadingMaterialRanking(db, {
    tab: "ctw",
    range,
    search: "",
    page: 1
  });
  const call = db.calls.find((entry) => entry.name === "admin_stats_group_activity");
  assert.equal(call.params.p_item_ids, null);
  assert.deepEqual(call.params.p_practice_types, ["ctw"]);
  assert.equal(call.params.p_page, 1);
  assert.equal(call.params.p_page_size, 10);
  assert.equal(result.kind, "material");
  assert.equal(result.total, 1);
  assert.equal(result.items[0].title, "Fossil Hunt");
  assert.equal(result.items[0].displayNumber, "001");
  assert.equal(result.items[0].sampleState, "ranked");
  assert.equal(result.items[0].practiceCount, 7);
  assert.equal(result.items[0].participantCount, 5);
});

test("Reading ranking search resolves ids first and keeps the DB ranking path", async () => {
  const db = createDb({
    tables: catalogTables(),
    rpc: {
      admin_stats_reading_item_search: (params) => ({
        data: params.p_search === "fossil" ? [{ item_id: "ctw-1" }] : [],
        error: null
      }),
      admin_stats_group_activity: () => ({
        data: [{
          item_id: "ctw-1",
          practice_type: "ctw",
          group_attempt_count: "7",
          participant_count: "5",
          first_sample_students: "6",
          first_valid_students: "5",
          first_accuracy: "0.4",
          accuracy_rank: "1",
          total_count: "1"
        }],
        error: null
      })
    }
  });

  const result = await loadReadingMaterialRanking(db, {
    tab: "ctw",
    range,
    search: "fossil",
    page: 1
  });
  const searchCall = db.calls.find((entry) => entry.name === "admin_stats_reading_item_search");
  assert.equal(searchCall.params.p_practice_type, "ctw");
  assert.equal(searchCall.params.p_search, "fossil");
  const call = db.calls.find((entry) => entry.name === "admin_stats_group_activity");
  assert.deepEqual(call.params.p_item_ids, ["ctw-1"]);
  assert.equal(result.search, "fossil");
  assert.equal(result.items[0].rank, 1);

  db.calls.length = 0;
  const empty = await loadReadingMaterialRanking(db, {
    tab: "ctw",
    range,
    search: "not-present-anywhere",
    page: 1
  });
  assert.equal(empty.total, 0);
  assert.equal(empty.items.length, 0);
  assert.equal(
    db.calls.some((entry) => entry.name === "admin_stats_group_activity"),
    false
  );

  db.calls.length = 0;
  const byNumber = await loadReadingMaterialRanking(db, {
    tab: "ctw",
    range,
    search: "001",
    page: 1
  });
  assert.equal(
    db.calls.some((entry) => entry.name === "admin_stats_reading_item_search"),
    false
  );
  const numberCall = db.calls.find((entry) => entry.name === "admin_stats_group_activity");
  assert.deepEqual(numberCall.params.p_item_ids, ["ctw-1"]);
  assert.equal(byNumber.items[0].title, "Fossil Hunt");
});

test("Reading analysis server calls only its read-only RPCs and maps exact students", async () => {
  const db = createDb({
    rpc: {
      admin_stats_reading_material_categories: () => ({
        data: [{
          category: "历史考古",
          dimension: "theme",
          first_attempt_rows: "19",
          correct_points: "22",
          total_points: "38",
          student_count: "5",
          sampled_item_count: "4",
          bank_item_count: "4",
          accuracy: "0.578947",
          accuracy_rank: "1"
        }],
        error: null
      }),
      admin_stats_rap_question_categories: () => ({
        data: [{
          category: "推断题",
          valid_answers: "15",
          correct_answers: "9",
          student_count: "5",
          bank_question_count: "2",
          sampled_question_count: "2",
          accuracy: "0.6",
          accuracy_rank: "2"
        }],
        error: null
      }),
      admin_stats_specialty_summary: () => ({
        data: [{
          specialty_kind: "rap_category",
          practice_count: "2",
          total_correct: "8",
          total_points: "10",
          total_elapsed_seconds: "90"
        }],
        error: null
      })
    }
  });

  const material = await loadReadingMaterialCategories(db, {
    tab: "ctw",
    dimension: "theme",
    range
  });
  assert.equal(material.categories[0].studentCount, 5);
  assert.equal(material.categories[0].accuracy, 0.578947);
  assert.equal(material.categories[0].rank, 1);

  const question = await loadReadingQuestionCategories(db, range);
  assert.equal(question.categories[0].validAnswers, 15);
  assert.equal(question.categories[0].studentCount, 5);
  assert.equal(question.specialty.practiceCount, 2);
  assert.equal(question.specialty.elapsedSeconds, 90);
  assert.equal(question.specialty.accuracy, 0.8);
  assert.equal(
    db.calls.filter((entry) => entry.name === "admin_stats_specialty_summary").length,
    1
  );
});

test("Reading category detail ranks materials and questions within one category", async () => {
  const db = createDb({
    tables: catalogTables(),
    rpc: {
      admin_stats_reading_material_categories: () => ({
        data: [{
          category: "历史考古",
          first_attempt_rows: "19",
          correct_points: "22",
          total_points: "38",
          student_count: "5",
          sampled_item_count: "4",
          bank_item_count: "4",
          accuracy: "0.578947",
          accuracy_rank: "1"
        }],
        error: null
      }),
      admin_stats_reading_material_category_ranking: () => ({
        data: [{
          item_id: "ctw-1",
          category: "历史考古",
          first_sample_students: "5",
          first_valid_students: "5",
          first_correct: "2",
          first_total: "10",
          first_accuracy: "0.2",
          accuracy_rank: "1",
          total_count: "1"
        }],
        error: null
      }),
      admin_stats_rap_question_categories: () => ({
        data: [{
          category: "推断题",
          valid_answers: "15",
          correct_answers: "9",
          student_count: "5",
          bank_question_count: "2",
          sampled_question_count: "2",
          accuracy: "0.6",
          accuracy_rank: "2"
        }],
        error: null
      }),
      admin_stats_rap_question_ranking: () => ({
        data: [{
          item_id: "rap-1",
          question_id: "rap-q1",
          question_order: 1,
          prompt: "Inference one",
          valid_answers: "15",
          correct_answers: "9",
          student_count: "5",
          accuracy: "0.6",
          accuracy_rank: "1",
          total_count: "1"
        }],
        error: null
      })
    }
  });

  const material = await loadReadingCategoryDetail(db, {
    tab: "ctw",
    dimension: "theme",
    category: "历史考古",
    range,
    page: 1
  });
  assert.equal(material.kind, "material-category");
  assert.equal(material.items[0].title, "Fossil Hunt");
  assert.equal(material.items[0].rank, 1);
  assert.equal(material.total, 1);

  const question = await loadReadingCategoryDetail(db, {
    tab: "rap",
    dimension: "question_category",
    category: "推断题",
    range,
    page: 1
  });
  assert.equal(question.kind, "question-category");
  assert.equal(question.items[0].questionId, "rap-q1");
  assert.equal(question.items[0].studentCount, 5);
  assert.equal(question.items[0].itemTitle, "Coral Reef");
});

test("Full Set ranking and child-type analysis pass the validated id universe", async () => {
  const fullSets = [
    {
      fullSetId: "20260101A",
      title: "20260101A",
      occurrenceDate: "2026-01-01",
      sourceLabel: "1.1A"
    },
    {
      fullSetId: "20260102A",
      title: "20260102A",
      occurrenceDate: "2026-01-02",
      sourceLabel: "1.2A"
    }
  ];
  const db = createDb({
    rpc: {
      admin_stats_full_set_ranking: () => ({
        data: [{
          full_set_id: "20260101A",
          first_sample_students: "5",
          first_valid_students: "5",
          first_correct: "5",
          first_total: "50",
          first_accuracy: "0.1",
          participant_count: "5",
          practice_count: "6",
          accuracy_rank: "1",
          total_count: "1"
        }],
        error: null
      }),
      admin_stats_full_set_type_performance: () => ({
        data: [
          {
            practice_type: "ctw",
            student_count: "5",
            full_set_count: "1",
            correct_points: "15",
            total_points: "20",
            accuracy: "0.75"
          },
          {
            practice_type: "rdl",
            student_count: "5",
            full_set_count: "1",
            correct_points: "15",
            total_points: "20",
            accuracy: "0.75"
          },
          {
            practice_type: "rap",
            student_count: "5",
            full_set_count: "1",
            correct_points: "5",
            total_points: "10",
            accuracy: "0.5"
          }
        ],
        error: null
      })
    }
  });

  const ranking = await loadReadingFullSetRanking(db, {
    range,
    search: "",
    page: 1
  }, fullSets);
  const rankingCall = db.calls.find((entry) => entry.name === "admin_stats_full_set_ranking");
  assert.deepEqual(rankingCall.params.p_full_set_ids, ["20260101A", "20260102A"]);
  assert.equal(rankingCall.params.p_include_unranked, false);
  assert.equal(rankingCall.params.p_search, null);
  assert.equal(ranking.items[0].title, "20260101A");
  assert.equal(ranking.items[0].occurrenceDate, "2026-01-01");
  assert.equal(ranking.items[0].sampleState, "ranked");
  assert.equal(ranking.validFullSetCount, 2);

  db.calls.length = 0;
  const searched = await loadReadingFullSetRanking(db, {
    range,
    search: "20260102A",
    page: 1
  }, fullSets);
  const searchCall = db.calls.find((entry) => entry.name === "admin_stats_full_set_ranking");
  assert.deepEqual(searchCall.params.p_full_set_ids, ["20260101A", "20260102A"]);
  assert.equal(searchCall.params.p_search, "20260102A");
  assert.equal(searchCall.params.p_include_unranked, true);
  assert.equal(searched.search, "20260102A");

  const types = await loadReadingFullSetTypes(db, range, fullSets);
  assert.deepEqual(types.types.map((entry) => entry.practiceType), ["ctw", "rdl", "rap"]);
  assert.equal(types.types[0].accuracy, 0.75);
  assert.equal(types.types[1].sampleState, "ranked");
});

test("Reading routes preserve tab, range, search, loaded pages and category context", () => {
  const range30 = { kind: "30d", from: "2026-11-05", to: "2026-12-04" };
  assert.equal(readingTabDimension("rap", "theme"), "theme");
  assert.equal(readingTabDimension("rap", "question_category"), "question_category");
  assert.equal(readingTabDimension("full-set", "theme"), null);

  const home = readingHomeHref({
    tab: "rap",
    range: range30,
    search: "coral",
    pages: 3
  });
  assert.match(home, /tab=rap/);
  assert.match(home, /range=30d/);
  assert.match(home, /search=coral/);
  assert.match(home, /pages=3/);

  const category = readingCategoryHref({
    tab: "rap",
    dimension: "question_category",
    category: "推断题",
    range: range30,
    home: { search: "coral", pages: 2 },
    categoryPages: 3
  });
  assert.match(category, /categories\/%E6%8E%A8%E6%96%AD%E9%A2%98/);
  assert.match(category, /dimension=question_category/);
  assert.match(category, /search=coral/);
  assert.match(category, /pages=2/);
  assert.match(category, /categoryPages=3/);

  const material = readingMaterialDetailHref("rap-1", {
    tab: "rap",
    range: range30,
    source: "category",
    home: { search: "coral", pages: 2 },
    category: "推断题",
    dimension: "question_category",
    categoryPages: 4
  });
  assert.match(material, /source=category/);
  assert.match(material, /categoryPages=4/);
  assert.match(material, /search=coral/);

  const question = readingQuestionDetailHref("rap-1", "rap-q1", {
    tab: "rap",
    range: range30,
    source: "ranking",
    home: { search: "", pages: 2 }
  });
  assert.match(question, /materials\/rap-1\/questions\/rap-q1/);
  assert.match(question, /source=ranking/);

  const fullSet = readingFullSetDetailHref("20260101A", {
    range: range30,
    home: { search: "20260101A", pages: 1 }
  });
  assert.match(fullSet, /full-sets\/20260101A/);
  assert.match(fullSet, /tab=full-set/);
});
