const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const {
  loadStudentFixedCategories,
  loadStudentHistory,
  loadStudentModeCategories
} = require("../lib/adminStatistics/studentStatistics.server.ts");
const { loadBasGrammarCategory } = require("../lib/adminStatistics/basGrammar.server.ts");
const { loadReadingCategoryDetail } = require("../lib/adminStatistics/readingAnalysis.server.ts");
const { loadReadingFullSetCatalogByIds } = require("../lib/adminStatistics/readingCatalog.server.ts");
const {
  buildReadingFullSetCatalog,
  buildReadingFullSets
} = require("../lib/reading/fullSets.ts");

const ROOT = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const S1 = "20000000-0000-4000-8000-000000000001";
const range = { kind: "all", from: null, to: null, label: "全部时间" };

function createDb(rpcHandlers = {}, tableRows = {}) {
  const calls = [];
  const tables = [];
  function from(table) {
    tables.push(table);
    const filters = [];
    function apply() {
      let data = [...(tableRows[table] ?? [])];
      for (const filter of filters) {
        data = filter.values
          ? data.filter((row) => filter.values.has(String(row[filter.column])))
          : data.filter((row) => String(row[filter.column]) === String(filter.value));
      }
      return data;
    }
    const builder = {
      select() {
        return builder;
      },
      eq(column, value) {
        filters.push({ column, value });
        return builder;
      },
      in(column, values) {
        filters.push({ column, values: new Set((values ?? []).map(String)) });
        return builder;
      },
      order() {
        return builder;
      },
      range(fromIndex, toIndex) {
        return Promise.resolve({ data: apply().slice(fromIndex, toIndex + 1), error: null });
      },
      maybeSingle() {
        const data = table === "admin_statistics_students"
          ? {
              student_id: S1,
              full_name: "Student One",
              email: "s1@example.com",
              created_at: "2026-01-01T00:00:00Z"
            }
          : apply()[0] ?? null;
        return Promise.resolve({ data, error: null });
      },
      then(resolve, reject) {
        return Promise.resolve({ data: apply(), error: null }).then(resolve, reject);
      }
    };
    return builder;
  }
  return {
    calls,
    tables,
    from,
    async rpc(name, params) {
      calls.push({ name, params });
      const handler = rpcHandlers[name];
      return handler ? handler(params) : { data: [], error: null };
    }
  };
}

function repositoryFullSetFixture() {
  const files = [];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(target);
      else if (entry.name.endsWith(".json")) files.push(target);
    }
  };
  walk(path.join(ROOT, "data/reading/import-packages"));
  const inputs = files.flatMap((file) => {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return data.occurrences.map((occurrence) => ({
      occurrenceId: occurrence.occurrenceId,
      logicalItemId: occurrence.logicalItemId,
      taskType: data.item.module,
      occurrenceDate: occurrence.occurrenceDate,
      sourceLabel: occurrence.sourceLabel,
      sourceModule: occurrence.sourceModule,
      sourceOrder: occurrence.sourceOrder,
      sourceQuestionStart: occurrence.sourceQuestionStart,
      sourceQuestionEnd: occurrence.sourceQuestionEnd,
      scoringPointCount: data.item.scoredItemCount
    }));
  });
  const validFullSet = buildReadingFullSetCatalog(buildReadingFullSets(inputs))[0];
  assert.ok(validFullSet);
  const rows = files.flatMap((file) => {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return data.occurrences.map((occurrence) => ({
      occurrence_id: occurrence.occurrenceId,
      logical_item_id: occurrence.logicalItemId,
      source_label: occurrence.sourceLabel,
      occurrence_date: occurrence.occurrenceDate,
      source_module: occurrence.sourceModule,
      source_order: occurrence.sourceOrder,
      source_question_start: occurrence.sourceQuestionStart,
      source_question_end: occurrence.sourceQuestionEnd,
      reading_logical_items: {
        module: data.item.module,
        scored_item_count: data.item.scoredItemCount
      }
    }));
  });
  return { rows, validFullSet };
}

test("mode categories only call the three mode-dependent RPCs", async () => {
  const db = createDb({
    admin_stats_student_reading_category_ability_v2: (params) => ({
      data: [{
        category: params.p_practice_type === "rdl" ? "通知公告" : "主题甲",
        sample_count: 1,
        scored_sample_count: 1,
        correct_points: 3,
        total_points: 4,
        accuracy: 0.75,
        elapsed_seconds: 60,
        timed_sample_count: 1
      }],
      error: null
    })
  });
  const result = await loadStudentModeCategories(db, {
    studentId: S1,
    range,
    mode: "latest"
  });
  assert.ok(result);
  assert.equal(result.mode, "latest");
  assert.equal(result.ctwTheme[0].category, "主题甲");
  assert.equal(result.rdlMaterialType[0].category, "通知公告");
  const names = db.calls.map((call) => call.name).sort();
  assert.deepEqual(names, [
    "admin_stats_student_reading_category_ability_v2",
    "admin_stats_student_reading_category_ability_v2",
    "admin_stats_student_reading_category_ability_v2"
  ]);
  assert.ok(
    db.calls.every(
      (call) => call.params.p_selection === "latest"
    )
  );
});

test("fixed categories never call the mode-dependent RPCs", async () => {
  const db = createDb({
    admin_stats_student_grammar_categories: () => ({
      data: [{
        category: "时态",
        valid_answers: 2,
        correct_answers: 1,
        sampled_item_count: 1,
        sampled_question_count: 1,
        accuracy: 0.5
      }],
      error: null
    }),
    admin_stats_student_rap_question_categories: () => ({
      data: [{
        category: "句子插入",
        valid_answers: 3,
        correct_answers: 2,
        sampled_item_count: 1,
        sampled_question_count: 1,
        accuracy: 0.666667
      }],
      error: null
    }),
    admin_stats_student_full_set_type_ability_v2: () => ({
      data: [{
        practice_type: "ctw",
        full_set_count: 1,
        valid_sample_count: 1,
        correct_points: 8,
        total_points: 10,
        accuracy: 0.8
      }],
      error: null
    })
  });
  const result = await loadStudentFixedCategories(db, { studentId: S1, range });
  assert.ok(result);
  assert.equal(result.grammar[0].category, "时态");
  assert.equal(result.rapQuestion[0].category, "句子插入");
  assert.equal(result.fullSetTypes[0].accuracy, 0.8);
  const names = db.calls.map((call) => call.name).sort();
  assert.deepEqual(names, [
    "admin_stats_student_full_set_type_ability_v2",
    "admin_stats_student_grammar_categories",
    "admin_stats_student_rap_question_categories"
  ]);
});

test("student history no longer loads the Reading Full Set catalogue", async () => {
  const db = createDb({
    admin_stats_student_practice_history_v2: () => ({
      data: [{
        record_id: "full_set:1",
        record_kind: "reading_full_set",
        practice_type: "full_set",
        item_id: null,
        full_set_id: "20260125A",
        category: null,
        title: null,
        display_number: null,
        correct_points: 30,
        total_points: 40,
        accuracy: 0.75,
        elapsed_seconds: 300,
        elapsed_reliable: true,
        completed_at: "2026-01-25T05:00:00Z",
        total_count: 1
      }],
      error: null
    })
  });
  const result = await loadStudentHistory(db, {
    studentId: S1,
    range,
    filter: "all",
    page: 1
  });
  assert.ok(result);
  assert.equal(result.items[0].title, "Full Set 20260125A");
  assert.equal(result.items[0].fullSetValid, false);
  // Only the requested occurrence dates are read; the full catalogue tables
  // are not touched.
  assert.equal(db.tables.includes("reading_source_occurrences"), true);
  assert.equal(db.tables.includes("reading_logical_items"), false);
  assert.equal(db.tables.includes("reading_questions"), false);
  assert.equal(db.tables.includes("reading_materials"), false);
  assert.equal(
    db.calls.some((call) => call.name === "admin_stats_student_practice_history"),
    false
  );
});

test("grammar category page 2 does not recompute the category summary", async () => {
  const db = createDb({
    admin_stats_bas_grammar_categories: () => ({
      data: [{
        category: "时态",
        valid_answers: 2,
        correct_answers: 1,
        student_count: 1,
        item_count: 1,
        question_count: 1,
        sampled_item_count: 1,
        sampled_question_count: 1,
        accuracy: 0.5,
        accuracy_rank: 1
      }],
      error: null
    }),
    admin_stats_bas_grammar_questions: () => ({
      data: [{
        item_id: "item-1",
        question_identity: "q:1",
        question_order: 1,
        prompt: "Prompt",
        valid_answers: 2,
        correct_answers: 1,
        student_count: 1,
        accuracy: 0.5,
        accuracy_rank: 1,
        total_count: 11
      }],
      error: null
    })
  });
  const page1 = await loadBasGrammarCategory(db, {
    range,
    category: "时态",
    page: 1
  });
  assert.ok(page1);
  assert.equal(page1.category?.name, "时态");
  assert.equal(
    db.calls.filter((call) => call.name === "admin_stats_bas_grammar_categories").length,
    1
  );

  const db2 = createDb({
    admin_stats_bas_grammar_questions: () => ({
      data: [{
        item_id: "item-1",
        question_identity: "q:1",
        question_order: 1,
        prompt: "Prompt",
        valid_answers: 2,
        correct_answers: 1,
        student_count: 1,
        accuracy: 0.5,
        accuracy_rank: 1,
        total_count: 11
      }],
      error: null
    })
  });
  const page2 = await loadBasGrammarCategory(db2, {
    range,
    category: "时态",
    page: 2
  });
  assert.ok(page2);
  assert.equal(page2.category, null);
  assert.equal(
    db2.calls.some((call) => call.name === "admin_stats_bas_grammar_categories"),
    false
  );
});

test("reading category page 2 does not recompute the category summary", async () => {
  const handler = () => ({
    data: [{
      category: "主题甲",
      rank: 1,
      student_count: 6,
      first_attempt_count: 8,
      sampled_item_count: 2,
      bank_item_count: 3,
      correct_points: 20,
      total_points: 30,
      accuracy: 0.666667,
      sample_state: "ranked"
    }],
    error: null
  });
  const rankingHandler = () => ({
    data: [{
      category: "主题甲",
      item_id: "reading-ctw-1",
      rank: 1,
      student_count: 6,
      first_attempt_count: 8,
      accuracy: 0.666667,
      sample_state: "ranked",
      total_count: 11
    }],
    error: null
  });

  const page1Db = createDb({
    admin_stats_reading_material_categories: handler,
    admin_stats_reading_material_category_ranking: rankingHandler
  });
  const page1 = await loadReadingCategoryDetail(page1Db, {
    tab: "ctw",
    dimension: "theme",
    category: "主题甲",
    range,
    page: 1
  });
  assert.ok(page1);
  assert.equal(page1.category?.category, "主题甲");
  assert.equal(
    page1Db.calls.filter((call) => call.name === "admin_stats_reading_material_categories").length,
    1
  );

  const page2Db = createDb({
    admin_stats_reading_material_category_ranking: rankingHandler
  });
  const page2 = await loadReadingCategoryDetail(page2Db, {
    tab: "ctw",
    dimension: "theme",
    category: "主题甲",
    range,
    page: 2
  });
  assert.ok(page2);
  assert.equal(page2.category, null);
  assert.equal(
    page2Db.calls.some((call) => call.name === "admin_stats_reading_material_categories"),
    false
  );
});

test("targeted Full Set validation reads only requested dates and rejects unknown ids", async () => {
  const { rows, validFullSet } = repositoryFullSetFixture();
  const db = createDb({}, { reading_source_occurrences: rows });
  const valid = await loadReadingFullSetCatalogByIds(db, [validFullSet.fullSetId]);
  assert.deepEqual(valid.map((item) => item.fullSetId), [validFullSet.fullSetId]);
  const invalid = await loadReadingFullSetCatalogByIds(db, ["99990101A"]);
  assert.deepEqual(invalid, []);
});

test("history keeps the catalogue title and link only for a validated Full Set", async () => {
  const { rows, validFullSet } = repositoryFullSetFixture();
  const db = createDb({
    admin_stats_student_practice_history_v2: () => ({
      data: [{
        record_id: `full_set:${validFullSet.fullSetId}`,
        record_kind: "reading_full_set",
        practice_type: "full_set",
        item_id: null,
        full_set_id: validFullSet.fullSetId,
        category: null,
        title: null,
        display_number: null,
        correct_points: 30,
        total_points: 40,
        accuracy: 0.75,
        elapsed_seconds: 300,
        elapsed_reliable: true,
        completed_at: "2026-01-25T05:00:00Z",
        total_count: 1
      }],
      error: null
    })
  }, { reading_source_occurrences: rows });
  const result = await loadStudentHistory(db, {
    studentId: S1,
    range,
    filter: "all",
    page: 1
  });
  assert.ok(result);
  assert.equal(result.items[0].fullSetValid, true);
  assert.equal(result.items[0].title, validFullSet.fullSetId);
});

test("Phase 7 fixed-category API keeps the same admin, range and student guards", () => {
  const route = read(
    "app/api/admin/statistics/students/[studentId]/categories-fixed/route.ts"
  );
  assert.match(route, /requireStatisticsAdmin/);
  assert.match(route, /resolveStatisticsRange/);
  assert.match(route, /isStudentStatisticsId/);
  assert.match(route, /Phase 6 与 Phase 7 迁移/);
  assert.match(route, /loadStudentFixedCategories/);
  const routes = read("lib/adminStatistics/routes.ts");
  assert.match(routes, /\| "categories-fixed"/);
});

test("legacy BAS question redirect preserves logical identity when resolvable", () => {
  const page = read("app/teacher/sets/[setId]/questions/[questionId]/page.tsx");
  assert.match(page, /practice_item_sources/);
  assert.match(page, /practice_item_question_map/);
  assert.match(page, /logical_question_order/);
  assert.match(page, /context=set/);
  assert.match(page, /\/statistics/);
});

test("Phase 7 client splits fixed categories and keeps category summaries on load more", () => {
  const view = read("components/admin/statistics/StudentStatisticsView.tsx");
  const grammarView = read("components/admin/statistics/BasGrammarCategoryView.tsx");
  const readingView = read("components/admin/statistics/ReadingCategoryView.tsx");
  assert.match(view, /studentStatisticsApiPath\(initial\.studentId, "categories-fixed"\)\}\?\$\{query\}/);
  assert.doesNotMatch(
    view,
    /const fixedCategoriesPath = requestedRange[\s\S]{0,160}mode=/
  );
  assert.match(view, /fixedCategories\.data\.grammar/);
  assert.match(view, /fixedCategories\.data\.rapQuestion/);
  assert.match(view, /fixedCategories\.data\.fullSetTypes/);
  assert.match(view, /categories\.data\.ctwTheme/);
  assert.match(view, /categories\.data\.rdlMaterialType/);
  assert.match(view, /categories\.data\.rapTheme/);
  assert.match(grammarView, /category: current\.category/);
  assert.match(readingView, /category: data\.category \?\? payload\.category/);
  assert.match(view, /item\.fullSetValid/);
});
