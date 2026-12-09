const assert = require("node:assert/strict");
const test = require("node:test");

const {
  loadStudentAbility,
  loadStudentFixedCategories,
  loadStudentHistory,
  loadStudentModeCategories,
  loadStudentPracticeSummary,
  loadStudentWeakItems
} = require("../lib/adminStatistics/studentStatistics.server.ts");
const {
  defaultStudentStatisticsBackHref,
  safeStudentStatisticsBackHref,
  studentStatisticsApiPath,
  studentStatisticsSourceFromBack,
  studentStatisticsSourceLabel,
  unifiedStudentStatisticsHref
} = require("../lib/adminStatistics/routes.ts");
const {
  isStudentStatisticsId,
  parseStudentAbilityMode,
  parseStudentHistoryFilter,
  parseStudentWeakFilter
} = require("../lib/adminStatistics/studentStatistics.ts");

const S1 = "20000000-0000-4000-8000-000000000001";
const range = { kind: "all", from: null, to: null, label: "全部时间" };
const februaryRange = {
  kind: "custom",
  from: "2026-02-01",
  to: "2026-02-28",
  label: "2026-02-01 至 2026-02-28"
};

function createDb(rpcHandlers = {}, providedStudents = null) {
  const calls = [];
  const studentRows = providedStudents ?? [
    {
      student_id: S1,
      full_name: "Student One",
      email: "s1@example.com",
      created_at: "2026-01-01T00:00:00Z"
    }
  ];
  function from(table) {
    const filters = [];
    function apply() {
      let data = table === "admin_statistics_students" ? [...studentRows] : [];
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
      range() {
        return Promise.resolve({ data: apply(), error: null });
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

test("student statistics URL keeps range, mode, source and a safe return path", () => {
  const href = unifiedStudentStatisticsHref(S1, {
    range: { kind: "7d", from: "2026-12-02", to: "2026-12-08" },
    mode: "latest",
    source: "bas-question",
    back: "/teacher/sets/item-1/statistics/questions/q%3A01?range=30d"
  });
  const url = new URL(href, "https://tps.local");
  assert.equal(url.pathname, `/teacher/students/${S1}/statistics`);
  assert.equal(url.searchParams.get("range"), "7d");
  assert.equal(url.searchParams.get("mode"), "latest");
  assert.equal(url.searchParams.get("source"), "bas-question");
  assert.equal(
    url.searchParams.get("back"),
    "/teacher/sets/item-1/statistics/questions/q%3A01?range=30d"
  );

  assert.equal(unifiedStudentStatisticsHref(S1), `/teacher/students/${S1}/statistics`);
  assert.equal(
    unifiedStudentStatisticsHref(S1, { mode: "first", range: { kind: "all" } }),
    `/teacher/students/${S1}/statistics`
  );
});

test("student statistics return paths reject external and malformed values", () => {
  assert.equal(safeStudentStatisticsBackHref("https://evil.example/x"), null);
  assert.equal(safeStudentStatisticsBackHref("//evil.example/x"), null);
  assert.equal(safeStudentStatisticsBackHref("javascript:alert(1)"), null);
  assert.equal(safeStudentStatisticsBackHref("/teacher/sets"), "/teacher/sets");
  assert.equal(defaultStudentStatisticsBackHref("reading"), "/teacher/reading/statistics");
  assert.equal(defaultStudentStatisticsBackHref("reading-question"), "/teacher/reading/statistics");
  assert.equal(defaultStudentStatisticsBackHref(null), "/teacher/sets");
  assert.equal(
    studentStatisticsSourceFromBack("/teacher/sets/item-1/statistics/questions/q%3A01"),
    "bas-question"
  );
  assert.equal(
    studentStatisticsSourceFromBack("/teacher/reading/statistics/materials/item-1/questions/q-1"),
    "reading-question"
  );
  assert.equal(studentStatisticsSourceFromBack("/teacher/reading/statistics?tab=ctw"), "reading");
  assert.equal(studentStatisticsSourceLabel("reading-question"), "返回阅读原题目");
  assert.equal(
    studentStatisticsApiPath(S1, "weak"),
    `/api/admin/statistics/students/${S1}/weak`
  );
});

test("Phase 6 parsers keep filters and modes inside the confirmed contract", () => {
  assert.equal(parseStudentAbilityMode("latest"), "latest");
  assert.equal(parseStudentAbilityMode("bogus"), "first");
  assert.equal(parseStudentWeakFilter("rap_question"), "rap_question");
  assert.equal(parseStudentWeakFilter("bogus"), "all");
  assert.equal(parseStudentHistoryFilter("full_set"), "full_set");
  assert.equal(parseStudentHistoryFilter("bogus"), "all");
  assert.equal(isStudentStatisticsId(S1), true);
  assert.equal(isStudentStatisticsId("not-a-uuid"), false);
});

test("practice summary loader maps buckets and never merges child groups into independent practice", async () => {
  const db = createDb({
    admin_stats_student_practice_summary_v2: () => ({
      data: [
        {
          bucket: "bas",
          bucket_kind: "group",
          practice_count: 2,
          distinct_group_count: 1,
          elapsed_seconds: 100,
          timed_practice_count: 1,
          untimed_practice_count: 1,
          last_practiced_at: "2026-02-10T02:00:00Z"
        },
        {
          bucket: "full_set",
          bucket_kind: "full_set",
          practice_count: 3,
          distinct_group_count: 3,
          elapsed_seconds: 450,
          timed_practice_count: 2,
          untimed_practice_count: 1,
          last_practiced_at: "2026-03-25T05:00:00Z"
        },
        {
          bucket: "full_set_internal",
          bucket_kind: "full_set_internal",
          practice_count: 5,
          distinct_group_count: 3,
          elapsed_seconds: 0,
          timed_practice_count: 0,
          untimed_practice_count: 0,
          last_practiced_at: null
        },
        {
          bucket: "total",
          bucket_kind: "total",
          practice_count: 7,
          distinct_group_count: 4,
          elapsed_seconds: 595,
          timed_practice_count: 4,
          untimed_practice_count: 3,
          last_practiced_at: "2026-03-25T05:00:00Z"
        }
      ],
      error: null
    })
  });

  const result = await loadStudentPracticeSummary(db, { studentId: S1, range: februaryRange });
  assert.ok(result);
  assert.equal(result.student.displayName, "Student One");
  assert.equal(result.summary.total.practiceCount, 7);
  assert.equal(result.summary.total.distinctGroupCount, 4);
  assert.equal(result.summary.total.elapsedSeconds, 595);
  assert.equal(result.summary.buckets.length, 3);
  assert.equal(
    result.summary.buckets.find((bucket) => bucket.bucket === "full_set_internal").practiceCount,
    5
  );
  const rpcCall = db.calls.find((call) => call.name === "admin_stats_student_practice_summary_v2");
  assert.equal(rpcCall.params.p_from, "2026-02-01");
  assert.equal(rpcCall.params.p_to, "2026-02-28");
});

test("ability loader fills all four types and aggregates Full Set identity rows", async () => {
  const db = createDb({
    admin_stats_student_ability_summary_v2: () => ({
      data: [
        {
          practice_type: "bas",
          sample_count: 2,
          scored_sample_count: 2,
          correct_points: 8,
          total_points: 10,
          accuracy: 0.8,
          elapsed_seconds: 100,
          timed_sample_count: 1,
          untimed_sample_count: 1,
          first_practiced_at: "2026-01-10T02:00:00Z",
          last_practiced_at: "2026-02-10T02:00:00Z"
        },
        {
          practice_type: "ctw",
          sample_count: 1,
          scored_sample_count: 1,
          correct_points: 3,
          total_points: 4,
          accuracy: 0.75,
          elapsed_seconds: 60,
          timed_sample_count: 1,
          untimed_sample_count: 0,
          first_practiced_at: "2026-01-20T02:00:00Z",
          last_practiced_at: "2026-01-20T02:00:00Z"
        }
      ],
      error: null
    }),
    admin_stats_student_full_set_ability_v2: () => ({
      data: [
        {
          full_set_id: "20260125A",
          sample_count: 1,
          scored_sample_count: 1,
          correct_points: 30,
          total_points: 40,
          accuracy: 0.75,
          elapsed_seconds: 300,
          timed_sample_count: 1,
          untimed_sample_count: 0,
          first_completed_at: "2026-01-25T05:00:00Z",
          last_completed_at: "2026-01-25T05:00:00Z"
        },
        {
          full_set_id: "20260325A",
          sample_count: 1,
          scored_sample_count: 1,
          correct_points: 10,
          total_points: 20,
          accuracy: 0.5,
          elapsed_seconds: 150,
          timed_sample_count: 1,
          untimed_sample_count: 0,
          first_completed_at: "2026-03-25T05:00:00Z",
          last_completed_at: "2026-03-25T05:00:00Z"
        }
      ],
      error: null
    })
  });

  const result = await loadStudentAbility(db, {
    studentId: S1,
    range,
    mode: "latest"
  });
  assert.ok(result);
  assert.equal(result.mode, "latest");
  assert.deepEqual(
    result.abilities.map((item) => item.practiceType),
    ["bas", "ctw", "rdl", "rap"]
  );
  const rdl = result.abilities.find((item) => item.practiceType === "rdl");
  assert.equal(rdl.sampleCount, 0);
  assert.equal(rdl.accuracy, null);
  assert.equal(result.fullSet.sampleCount, 2);
  assert.equal(result.fullSet.fullSetCount, 2);
  assert.equal(result.fullSet.correctPoints, 40);
  assert.equal(result.fullSet.totalPoints, 60);
  assert.equal(result.fullSet.accuracy, 40 / 60);
  assert.equal(result.fullSet.elapsedSeconds, 450);
  const abilityCall = db.calls.find((call) => call.name === "admin_stats_student_ability_summary_v2");
  assert.equal(abilityCall.params.p_selection, "latest");
});

test("categories loader keeps material categories mode-dependent and specialty categories all-answer", async () => {
  const db = createDb({
    admin_stats_student_grammar_categories: () => ({
      data: [{
        category: "时态",
        valid_answers: 3,
        correct_answers: 1,
        sampled_item_count: 1,
        sampled_question_count: 2,
        accuracy: 0.333333
      }],
      error: null
    }),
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
    }),
    admin_stats_student_rap_question_categories: () => ({
      data: [{
        category: "句子插入",
        valid_answers: 3,
        correct_answers: 1,
        sampled_item_count: 1,
        sampled_question_count: 2,
        accuracy: 0.333333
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

  const [modeResult, fixedResult] = await Promise.all([
    loadStudentModeCategories(db, {
      studentId: S1,
      range,
      mode: "first"
    }),
    loadStudentFixedCategories(db, { studentId: S1, range })
  ]);
  assert.ok(modeResult);
  assert.ok(fixedResult);
  assert.equal(modeResult.ctwTheme[0].category, "主题甲");
  assert.equal(modeResult.rdlMaterialType[0].category, "通知公告");
  assert.equal(fixedResult.grammar[0].category, "时态");
  assert.equal(fixedResult.rapQuestion[0].category, "句子插入");
  assert.equal(fixedResult.fullSetTypes.length, 3);
  assert.equal(fixedResult.fullSetTypes[0].practiceType, "ctw");
  assert.equal(fixedResult.fullSetTypes[0].accuracy, 0.8);
  const categoryCalls = db.calls.filter(
    (call) => call.name === "admin_stats_student_reading_category_ability_v2"
  );
  assert.equal(categoryCalls.length, 3);
  assert.ok(categoryCalls.every((call) => call.params.p_selection === "first"));
  const grammarCall = db.calls.find(
    (call) => call.name === "admin_stats_student_grammar_categories"
  );
  assert.equal(grammarCall.params.p_selection, undefined);
});

test("weak item loader exposes sample size and page metadata", async () => {
  const db = createDb({
    admin_stats_student_weak_items_v2: () => ({
      data: [{
        unit_kind: "bas_question",
        practice_type: "bas",
        item_id: "bas-item-1",
        question_identity: "q:02",
        point_identity: "q:02",
        question_id: "bas-q2",
        category: null,
        display_number: "B-01",
        title: "BAS Set One",
        prompt: "BAS prompt two",
        question_order: 2,
        valid_samples: 2,
        correct_points: 0,
        total_points: 2,
        accuracy: 0,
        last_sampled_at: "2026-02-05T02:00:00Z",
        total_count: 11
      }],
      error: null
    })
  });

  const result = await loadStudentWeakItems(db, {
    studentId: S1,
    range,
    filter: "bas",
    page: 2,
    pageSize: 5
  });
  assert.ok(result);
  assert.equal(result.total, 11);
  assert.equal(result.page, 2);
  assert.equal(result.hasMore, true);
  assert.equal(result.items[0].validSamples, 2);
  assert.equal(result.items[0].accuracy, 0);
  assert.equal(result.items[0].prompt, "BAS prompt two");
  const call = db.calls.find((name) => name.name === "admin_stats_student_weak_items_v2");
  assert.equal(call.params.p_filter, "bas");
  assert.equal(call.params.p_page, 2);
  assert.equal(call.params.p_page_size, 5);
});

test("history loader names specialty and Full Set rows and keeps the source record kind", async () => {
  const db = createDb({
    admin_stats_student_practice_history_v2: () => ({
      data: [
        {
          record_id: "full_set:fa1",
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
          total_count: 3
        },
        {
          record_id: "bas_grammar_session:sg1",
          record_kind: "bas_grammar",
          practice_type: "bas_grammar",
          item_id: null,
          full_set_id: null,
          category: "时态",
          title: null,
          display_number: null,
          correct_points: 4,
          total_points: 5,
          accuracy: 0.8,
          elapsed_seconds: null,
          elapsed_reliable: false,
          completed_at: "2026-02-05T02:00:00Z",
          total_count: 3
        },
        {
          record_id: "reading:r1",
          record_kind: "reading_independent",
          practice_type: "ctw",
          item_id: "ctw-1",
          full_set_id: null,
          category: null,
          title: "CTW Material",
          display_number: null,
          correct_points: 2,
          total_points: 4,
          accuracy: 0.5,
          elapsed_seconds: 60,
          elapsed_reliable: true,
          completed_at: "2026-01-15T02:00:00Z",
          total_count: 3
        }
      ],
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
  assert.equal(result.total, 3);
  assert.equal(result.items[0].title, "Full Set 20260125A");
  assert.equal(result.items[0].fullSetValid, false);
  assert.equal(result.items[1].title, "BAS 语法专项 · 时态");
  assert.equal(result.items[2].title, "CTW Material");
  assert.equal(result.items[1].elapsedReliable, false);
  assert.equal(result.items[1].elapsedSeconds, null);
});

test("loaders return null for a student outside the formal statistics scope", async () => {
  const db = createDb({
    admin_stats_student_practice_summary_v2: () => ({ data: [], error: null })
  });
  const missing = "20000000-0000-4000-8000-000000000099";
  const summary = await loadStudentPracticeSummary(db, { studentId: missing, range });
  assert.equal(summary, null);
});

test("every Phase 6 loader rejects excluded, Admin, Teacher and invalid student ids", async () => {
  const db = createDb({}, []);
  const excluded = "20000000-0000-4000-8000-000000000099";
  assert.equal(
    await loadStudentPracticeSummary(db, { studentId: excluded, range }),
    null
  );
  assert.equal(
    await loadStudentAbility(db, { studentId: excluded, range, mode: "first" }),
    null
  );
  assert.equal(
    await loadStudentModeCategories(db, { studentId: excluded, range, mode: "first" }),
    null
  );
  assert.equal(
    await loadStudentFixedCategories(db, { studentId: excluded, range }),
    null
  );
  assert.equal(
    await loadStudentWeakItems(db, {
      studentId: excluded,
      range,
      filter: "all",
      page: 1
    }),
    null
  );
  assert.equal(
    await loadStudentHistory(db, {
      studentId: excluded,
      range,
      filter: "all",
      page: 1
    }),
    null
  );
});
