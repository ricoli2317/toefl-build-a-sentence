const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const {
  beijingToday,
  isValidIsoDate,
  addCalendarDays,
  resolveStatisticsRange,
  statisticsRangeSearchParams
} = require("../lib/adminStatistics/range.ts");
const {
  buildBasCatalog,
  searchBasCatalog,
  buildDateSearchTokens,
  buildDisplayNumberKeys
} = require("../lib/adminStatistics/catalog.ts");
const {
  basRankingSampleState,
  mapBasRankingRow,
  pageSlice
} = require("../lib/adminStatistics/ranking.ts");
const {
  summarizeBasGrammarSpecialty
} = require("../lib/adminStatistics/grammar.ts");
const {
  normalizeSearchTerm,
  parseStatisticsPage,
  escapeLikePattern,
  buildServerTiming
} = require("../lib/adminStatistics/query.ts");
const {
  formatPercent,
  formatCount,
  formatIsoDate,
  formatPracticeDuration
} = require("../lib/adminStatistics/format.ts");
const { readAllRows } = require("../lib/adminStatistics/pagination.ts");
const {
  appendUniqueStudents,
  studentPageHasMore
} = require("../lib/adminStatistics/students.ts");
const {
  basSetStatisticsHref,
  basGrammarCategoryHref,
  basGrammarCategoryApiPath,
  unifiedStudentStatisticsHref
} = require("../lib/adminStatistics/routes.ts");

const ROOT = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

test("Phase 2 time ranges use Beijing calendar days before the RPC", () => {
  const now = new Date("2026-12-01T16:30:00.000Z");
  assert.equal(beijingToday(now), "2026-12-02");
  assert.equal(beijingToday(new Date("2026-12-01T15:59:59.000Z")), "2026-12-01");

  assert.equal(isValidIsoDate("2028-02-29"), true);
  assert.equal(isValidIsoDate("2026-02-29"), false);
  assert.equal(isValidIsoDate("2026-02-30"), false);
  assert.equal(addCalendarDays("2026-03-01", -1), "2026-02-28");

  const seven = resolveStatisticsRange({ kind: "7d" }, now);
  assert.equal(seven.error, null);
  assert.deepEqual(seven.range, {
    kind: "7d",
    from: "2026-11-26",
    to: "2026-12-02",
    label: "最近 7 天（2026-11-26 至 2026-12-02）"
  });

  const thirty = resolveStatisticsRange({ kind: "30d" }, now);
  assert.equal(thirty.range.from, "2026-11-03");
  assert.equal(thirty.range.to, "2026-12-02");

  const ninety = resolveStatisticsRange({ kind: "90d" }, now);
  assert.equal(ninety.range.from, "2026-09-04");
  assert.equal(ninety.range.to, "2026-12-02");

  const custom = resolveStatisticsRange(
    { kind: "custom", from: "2026-01-01", to: "2026-01-31" },
    now
  );
  assert.equal(custom.error, null);
  assert.equal(custom.range.kind, "custom");
  assert.equal(custom.range.label, "2026-01-01 至 2026-01-31");

  assert.equal(resolveStatisticsRange({ kind: "all" }, now).range.kind, "all");
  assert.equal(resolveStatisticsRange({ kind: "" }, now).range.kind, "all");
  assert.match(resolveStatisticsRange({ kind: "custom", from: "2026-02-30", to: "2026-03-01" }).error, /有效/);
  assert.match(resolveStatisticsRange({ kind: "custom", from: "2026-03-02", to: "2026-03-01" }).error, /开始日期/);
  assert.match(resolveStatisticsRange({ kind: "nonsense" }).error, /无效/);

  assert.equal(
    statisticsRangeSearchParams({ kind: "custom", from: "2026-01-01", to: "2026-01-31" }).toString(),
    "range=custom&from=2026-01-01&to=2026-01-31"
  );
  assert.equal(statisticsRangeSearchParams({ kind: "7d" }).toString(), "range=7d");
});

test("Phase 2 catalogue search covers number, title, date and question content", () => {
  const catalog = buildTestCatalog();
  const byId = catalog.byItemId;

  assert.equal(byId.get("i1").title, "1.21 - 1");
  assert.equal(byId.get("i1").canonicalSetId, "202601-0121-1");
  assert.deepEqual(byId.get("i1").sourceSetIds, ["202601-0121-1", "202601-0121-2"]);
  assert.equal(byId.get("i3").title, "Custom title");

  assert.deepEqual(searchBasCatalog(catalog.items, "001"), ["i1"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "1.21"), ["i1"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "2026-01-21"), ["i1"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "0121"), ["i1"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "scholarship"), ["i1"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "conference"), ["i1"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "glaciers"), ["i2"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "CUSTOM TITLE"), ["i3"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "job posting scholarship"), ["i1"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "job posting glaciers"), []);
  assert.deepEqual(searchBasCatalog(catalog.items, "００１"), ["i1"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "071"), ["i4"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "001"), ["i1"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "057a"), ["i5"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "57a"), ["i5"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "0711"), ["i4"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "6.7"), ["i4"]);
  assert.deepEqual(searchBasCatalog(catalog.items, "conjunct"), ["i4"]);
  assert.deepEqual(searchBasCatalog(catalog.items, ""), ["i1", "i2", "i3", "i5", "i4"]);

  assert.deepEqual(buildDisplayNumberKeys("001"), ["001", "1"]);
  assert.deepEqual(buildDisplayNumberKeys("057A"), ["057a", "57a"]);
  assert.deepEqual(buildDisplayNumberKeys(""), []);
  assert.ok(buildDateSearchTokens("2026-01-21").includes("1.21"));
  assert.deepEqual(buildDateSearchTokens("not-a-date"), []);
});

test("Phase 2 ranking mapping keeps the database rank and sample state", () => {
  assert.equal(basRankingSampleState({ rank: 7, practiceCount: 2, firstValidStudents: 9 }), "ranked");
  assert.equal(basRankingSampleState({ rank: null, practiceCount: 8, firstValidStudents: 3 }), "insufficient");
  assert.equal(basRankingSampleState({ rank: null, practiceCount: 8, firstValidStudents: 0 }), "no-scores");
  assert.equal(basRankingSampleState({ rank: null, practiceCount: 0, firstValidStudents: 0 }), "no-records");

  const ranked = mapBasRankingRow({
    item_id: "i1",
    group_attempt_count: "12",
    participant_count: "7",
    first_sample_students: "6",
    first_valid_students: "6",
    first_accuracy: "0.526",
    accuracy_rank: "37",
    total_count: "42"
  }, { title: "1.21 - 1", displayNumber: "001", firstSeenDate: "2026-01-21", canonicalSetId: "s1" });
  assert.equal(ranked.rank, 37);
  assert.equal(ranked.practiceCount, 12);
  assert.equal(ranked.participantCount, 7);
  assert.equal(ranked.firstAccuracy, 0.526);
  assert.equal(ranked.sampleState, "ranked");
  assert.equal(ranked.title, "1.21 - 1");
  assert.equal(ranked.displayNumber, "001");

  const insufficient = mapBasRankingRow({
    item_id: "i2",
    group_attempt_count: 3,
    participant_count: 3,
    first_sample_students: 2,
    first_valid_students: 2,
    first_accuracy: 0.9,
    accuracy_rank: null,
    total_count: 1
  }, undefined);
  assert.equal(insufficient.rank, null);
  assert.equal(insufficient.sampleState, "insufficient");
  assert.equal(insufficient.title, "i2");

  const noScores = mapBasRankingRow({
    item_id: "i3",
    group_attempt_count: 4,
    participant_count: 2,
    first_sample_students: 0,
    first_valid_students: 0,
    first_accuracy: null,
    accuracy_rank: null,
    total_count: 1
  }, undefined);
  assert.equal(noScores.sampleState, "no-scores");

  const page1 = pageSlice(Array.from({ length: 25 }, (_, index) => `i${index + 1}`), 1, 10);
  const page2 = pageSlice(Array.from({ length: 25 }, (_, index) => `i${index + 1}`), 2, 10);
  const page3 = pageSlice(Array.from({ length: 25 }, (_, index) => `i${index + 1}`), 3, 10);
  assert.equal(page1.items.length, 10);
  assert.equal(page2.items.length, 10);
  assert.equal(page3.items.length, 5);
  assert.equal(page1.hasMore, true);
  assert.equal(page2.hasMore, true);
  assert.equal(page3.hasMore, false);
  assert.equal(new Set([...page1.items, ...page2.items, ...page3.items]).size, 25);
});

test("Phase 2 grammar specialty summary keeps formal/specialty separation", () => {
  const specialty = summarizeBasGrammarSpecialty([
    { specialty_kind: "bas_grammar", practice_count: "2", session_practice_count: "1", legacy_practice_count: "1", total_elapsed_seconds: "540" },
    { specialty_kind: "rap_category", practice_count: "5", session_practice_count: "5", legacy_practice_count: "0", total_elapsed_seconds: "999" }
  ]);
  assert.deepEqual(specialty, {
    practiceCount: 2,
    sessionPracticeCount: 1,
    legacyPracticeCount: 1,
    elapsedSeconds: 540
  });
});

test("Phase 2 query, format and pagination helpers are stable", async () => {
  assert.equal(normalizeSearchTerm("  ＡＢＣ　 def  "), "ABC def");
  assert.equal(normalizeSearchTerm("x".repeat(300)).length, 200);
  assert.equal(parseStatisticsPage("2"), 2);
  assert.equal(parseStatisticsPage("0"), 1);
  assert.equal(parseStatisticsPage("abc"), 1);
  assert.equal(parseStatisticsPage("999999"), 10000);
  assert.equal(escapeLikePattern("a%b_c\\d"), "a\\%b\\_c\\\\d");
  assert.equal(
    buildServerTiming({ metadataMs: 12.34, rpcMs: 2000, totalMs: 2012.34 }),
    "metadata;dur=12.3, rpc;dur=2000.0, total;dur=2012.3"
  );

  assert.equal(formatPercent(null), "—");
  assert.equal(formatPercent(0), "0%");
  assert.equal(formatPercent(0.1234), "12.3%");
  assert.equal(formatPercent(1), "100%");
  assert.equal(formatCount(1234), "1,234");
  assert.equal(formatIsoDate("2026-01-21"), "2026-01-21");
  assert.equal(formatIsoDate(null), "—");
  assert.equal(formatPracticeDuration(0), "—");
  assert.equal(formatPracticeDuration(30), "<1分钟");
  assert.equal(formatPracticeDuration(90), "1分钟");
  assert.equal(formatPracticeDuration(3660), "1小时1分钟");

  const source = Array.from({ length: 2005 }, (_, index) => ({ id: index }));
  const all = await readAllRows(async (from, to) => ({
    data: source.slice(from, Math.min(to + 1, from + 1000)),
    error: null
  }));
  assert.equal(all.error, null);
  assert.equal(all.data.length, 2005);
  assert.deepEqual(all.data[0], { id: 0 });
  assert.deepEqual(all.data[2004], { id: 2004 });

  const capped = await readAllRows(async (from, to) => ({
    data: source.slice(from, Math.min(to + 1, from + 500)),
    error: null
  }));
  assert.equal(capped.data.length, 2005);

  const failed = await readAllRows(async () => ({ data: null, error: { message: "boom" } }));
  assert.equal(failed.error.message, "boom");

  const limited = await readAllRows(async (from, to) => ({
    data: source.slice(from, Math.min(to + 1, from + 1000)),
    error: null
  }), { maxPages: 1 });
  assert.equal(limited.error.message, "ADMIN_STATISTICS_METADATA_PAGE_LIMIT");
});

test("Phase 2 route contract encodes category and student identities", () => {
  assert.equal(basSetStatisticsHref("item id"), "/teacher/sets/item%20id/statistics");
  assert.equal(
    basGrammarCategoryHref("复杂句－陈述句－定语从句"),
    `/teacher/sets/grammar/${encodeURIComponent("复杂句－陈述句－定语从句")}`
  );
  assert.equal(
    basGrammarCategoryHref("复杂句－陈述句－定语从句", { kind: "7d" }),
    `/teacher/sets/grammar/${encodeURIComponent("复杂句－陈述句－定语从句")}?range=7d`
  );
  assert.match(
    basGrammarCategoryHref("A", { kind: "custom", from: "2026-01-01", to: "2026-01-31" }),
    /range=custom&from=2026-01-01&to=2026-01-31$/
  );
  assert.equal(
    basGrammarCategoryApiPath("A", { kind: "30d" }),
    "/api/admin/statistics/bas/grammar/A?range=30d"
  );
  assert.equal(
    unifiedStudentStatisticsHref("student id"),
    "/teacher/students/student%20id/statistics"
  );
});

test("Phase 2 API and page sources keep Admin authorization and server-only aggregation", () => {
  const routes = [
    "app/api/admin/statistics/bas/ranking/route.ts",
    "app/api/admin/statistics/bas/grammar/route.ts",
    "app/api/admin/statistics/bas/grammar/[category]/route.ts",
    "app/api/admin/statistics/students/route.ts"
  ];
  for (const route of routes) {
    const source = read(route);
    assert.match(source, /requireStatisticsAdmin\(/, `${route} must require Admin`);
    assert.match(source, /createServiceSupabase\(/, `${route} must use the server client`);
    assert.match(source, /dynamic = "force-dynamic"/, `${route} must stay dynamic`);
  }

  const http = read("lib/adminStatistics/http.server.ts");
  assert.match(http, /requireAdmin\(/);
  assert.match(http, /Cache-Control/);
  assert.match(http, /no-store/);
  assert.match(http, /Server-Timing/);

  const ranking = read("lib/adminStatistics/basRanking.server.ts");
  assert.match(ranking, /admin_stats_group_activity/);
  assert.match(ranking, /p_practice_types: \["build_sentence"\]/);
  assert.doesNotMatch(ranking, /from\("attempts"\)|from\("attempt_answers"\)/);

  const grammar = read("lib/adminStatistics/basGrammar.server.ts");
  assert.match(grammar, /admin_stats_specialty_summary/);
  assert.match(grammar, /admin_stats_bas_grammar_categories/);
  assert.match(grammar, /admin_stats_bas_grammar_questions/);
  assert.match(grammar, /p_min_students: BAS_GRAMMAR_MIN_STUDENTS/);
  assert.doesNotMatch(grammar, /admin_stats_question_performance/);
  assert.doesNotMatch(grammar, /loadQuestionPerformance|isMissingGrammarRpc|studentCountExact/);
  assert.doesNotMatch(grammar, /admin_stats_bas_activity/);

  const catalog = read("lib/adminStatistics/basCatalog.server.ts");
  assert.doesNotMatch(catalog, /practice_item_question_map|buildGrammarTaxonomy/);

  const students = read("lib/adminStatistics/studentSearch.server.ts");
  assert.match(students, /admin_statistics_students/);
  assert.match(students, /\.range\(from, from \+ ADMIN_STUDENT_SEARCH_PAGE_SIZE - 1\)/);
  assert.doesNotMatch(students, /from\("profiles"\)/);

  const studentSearchUi = read("components/admin/statistics/BasStudentSearch.tsx");
  assert.match(studentSearchUi, /appendUniqueStudents/);
  assert.match(studentSearchUi, /加载更多（8 名）/);
  assert.match(studentSearchUi, /已显示 \{formatCount\(items.length\)\} \/ \{formatCount\(total\)\}/);

  for (const page of [
    "app/teacher/sets/page.tsx",
    "app/teacher/sets/grammar/[category]/page.tsx",
    "app/teacher/sets/[setId]/statistics/page.tsx",
    "app/teacher/students/[studentId]/statistics/page.tsx"
  ]) {
    const source = read(page);
    assert.match(source, /<AdminOnly>/, `${page} must stay Admin-only`);
    assert.match(source, /<\/AdminOnly>/, `${page} must close AdminOnly`);
  }

  for (const component of [
    "components/admin/statistics/BasStatisticsHome.tsx",
    "components/admin/statistics/BasGrammarPanel.tsx",
    "components/admin/statistics/BasStudentSearch.tsx",
    "components/admin/statistics/BasGrammarCategoryView.tsx"
  ]) {
    const source = read(component);
    assert.doesNotMatch(source, /SUPABASE_SERVICE_ROLE_KEY|createServiceSupabase/, `${component} must not use the service role`);
  }

  const home = read("components/admin/statistics/BasStatisticsHome.tsx");
  assert.doesNotMatch(home, /role="tablist"|role="tab"/, "the new BAS home must not restore the old tabs");
  assert.match(home, /basSetStatisticsHref/);
  assert.match(home, /加载更多/);

  const grammarPanel = read("components/admin/statistics/BasGrammarPanel.tsx");
  const grammarCategory = read("components/admin/statistics/BasGrammarCategoryView.tsx");
  assert.doesNotMatch(grammarPanel, /studentCountExact|保守下限|Phase 2 语法 RPC/);
  assert.doesNotMatch(grammarCategory, /studentCountExact|保守下限|Phase 2 语法 RPC/);
});

function buildTestCatalog() {
  const setTitles = new Map([
    ["202601-0121-1", "1.21 - 1"],
    ["202601-0121-2", "1.21 - 2"],
    ["202601-0127-1", "1.27"],
    ["202607-0711-1", "6.7 - 2"],
    ["202605-0570-1", "5.7A"]
  ]);
  return buildBasCatalog({
    items: [
      { itemId: "i1", displayNumber: "001", displayTitle: null, firstSeenDate: "2026-01-21", isActive: true },
      { itemId: "i2", displayNumber: "004", displayTitle: null, firstSeenDate: "2026-01-27", isActive: true },
      { itemId: "i3", displayNumber: "005", displayTitle: "Custom title", firstSeenDate: null, isActive: true },
      { itemId: "i4", displayNumber: "071", displayTitle: null, firstSeenDate: "2026-06-07", isActive: true },
      { itemId: "i5", displayNumber: "057A", displayTitle: null, firstSeenDate: "2026-05-07", isActive: true }
    ],
    sources: [
      { itemId: "i1", sourceSetId: "202601-0121-1", isCanonical: true },
      { itemId: "i1", sourceSetId: "202601-0121-2", isCanonical: false },
      { itemId: "i2", sourceSetId: "202601-0127-1", isCanonical: true },
      { itemId: "i3", sourceSetId: null, isCanonical: true },
      { itemId: "i4", sourceSetId: "202607-0711-1", isCanonical: true },
      { itemId: "i5", sourceSetId: "202605-0570-1", isCanonical: true }
    ],
    questions: [
      { questionId: "q1", setId: "202601-0121-1", questionOrder: 1, prompt: "I saw a job posting for a part-time position.", finalSentence: "", sentenceTemplate: "", grammarTags: "简单句－疑问句" },
      { questionId: "q2", setId: "202601-0121-1", questionOrder: 2, prompt: "I'm thinking of applying for a scholarship.", finalSentence: "", sentenceTemplate: "", grammarTags: "简单句－疑问句" },
      { questionId: "q3", setId: "202601-0121-2", questionOrder: 1, prompt: "The conference is next week.", finalSentence: "", sentenceTemplate: "", grammarTags: "简单句－陈述句" },
      { questionId: "q4", setId: "202601-0127-1", questionOrder: 1, prompt: "A unique phrase about glaciers.", finalSentence: "", sentenceTemplate: "", grammarTags: "省略句" },
      { questionId: "q5", setId: "202607-0711-1", questionOrder: 1, prompt: "A conjunct question about either/or.", finalSentence: "", sentenceTemplate: "", grammarTags: "其他－并列句" },
      { questionId: "q6", setId: "202605-0570-1", questionOrder: 1, prompt: "The despite phrase belongs here.", finalSentence: "", sentenceTemplate: "", grammarTags: "其他－后置定语" }
    ],
    setTitles
  });
}
