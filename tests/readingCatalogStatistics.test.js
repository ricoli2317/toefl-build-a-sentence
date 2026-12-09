const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const {
  buildReadingCatalogPayload,
  readingCatalogDisplayNumber,
  readingCatalogTitleParts
} = require("../lib/reading/catalog.ts");
const root = path.join(__dirname, "..");
const catalogRoute = fs.readFileSync(path.join(root, "app/api/reading/catalog/route.ts"), "utf8");
const catalogUi = fs.readFileSync(path.join(root, "components/reading/ReadingCatalog.tsx"), "utf8");
const readingPractice = fs.readFileSync(path.join(root, "components/reading/ReadingPractice.tsx"), "utf8");
const retakeUi = fs.readFileSync(path.join(root, "components/reading/ReadingRetakeButton.tsx"), "utf8");
const studentShell = fs.readFileSync(path.join(root, "components/student/StudentShell.tsx"), "utf8");
const studentDashboard = fs.readFileSync(path.join(root, "components/student/StudentDashboard.tsx"), "utf8");
const ctwIcon = fs.readFileSync(path.join(root, "components/icons/CompleteTheWordsIcon.tsx"), "utf8");
const practiceIcons = fs.readFileSync(path.join(root, "components/icons/StudentPracticeIcons.ts"), "utf8");
const studentDataCache = fs.readFileSync(path.join(root, "components/StudentDataCache.tsx"), "utf8");

function item(module, id, date, label, order, title = null, occurrenceDates = [date]) {
  return {
    logical_item_id: id,
    module,
    title,
    first_seen_date: date,
    first_seen_source_label: label,
    first_seen_source_order: order,
    question_count: module === "ctw" ? 1 : 3,
    scored_item_count: module === "ctw" ? 2 : 3,
    reading_source_occurrences: occurrenceDates.map((occurrence_date, index) => ({
      occurrence_id: `${id}-occurrence-${index + 1}`,
      occurrence_date
    }))
  };
}

function attempt(overrides) {
  return {
    attempt_id: "attempt-1",
    logical_item_id: "ctw-a",
    task_type: "ctw",
    status: "submitted",
    elapsed_seconds: 60,
    correct_points: 1,
    total_points: 2,
    submitted_at: "2026-06-01T01:00:00Z",
    created_at: "2026-06-01T00:00:00Z",
    updated_at: "2026-06-01T01:00:00Z",
    ...overrides
  };
}

const catalogItems = [
  item("ctw", "ctw-b", "2026-05-02", "May 10", 1, "Tiger Territorial Behavior"),
  item("ctw", "ctw-a", "2026-05-02", "May 2", 1, "Standard Time and Railroads"),
  item("rdl", "rdl-a", "2026-05-01", "May", 1, "Library Notice"),
  item("rap", "rap-a", "2026-05-01", "May", 1, "Volcanoes")
];

test("Reading Catalog groups each product by stable logical item", () => {
  assert.deepEqual(buildReadingCatalogPayload({ taskType: "rdl", items: catalogItems, attempts: [] }).items.map((row) => row.itemId), ["rdl-a"]);
  assert.deepEqual(buildReadingCatalogPayload({ taskType: "rap", items: catalogItems, attempts: [] }).items.map((row) => row.itemId), ["rap-a"]);
  assert.equal(buildReadingCatalogPayload({ taskType: "ctw", items: catalogItems, attempts: [] }).items.length, 2);
});

test("dynamic numbering is deterministic and source labels sort naturally", () => {
  const payload = buildReadingCatalogPayload({ taskType: "ctw", items: catalogItems, attempts: [] });
  const byId = new Map(payload.items.map((row) => [row.itemId, row.displayNumber]));
  assert.equal(byId.get("ctw-a"), "001");
  assert.equal(byId.get("ctw-b"), "002");
});

test("practice header can derive the same zero-padded CTW suite number as the catalog", () => {
  assert.equal(readingCatalogDisplayNumber(catalogItems.filter((row) => row.module === "ctw"), "ctw-b"), "002");
  assert.equal(readingCatalogDisplayNumber(catalogItems.filter((row) => row.module === "ctw"), "missing"), null);
});

test("CTW catalog keeps the dynamic suite number separate from the canonical title", () => {
  assert.deepEqual(readingCatalogTitleParts({
    taskType: "ctw",
    displayNumber: "023",
    title: "Tiger Territorial Behavior"
  }), {
    prefix: "题目023",
    suffix: "Tiger Territorial Behavior"
  });
  assert.match(catalogUi, /titlePrefix: title\.prefix/);
  assert.match(catalogUi, /titleSuffix: title\.suffix/);
});

test("CTW catalog rejects a missing canonical title while RDL and RAP retain their titles", () => {
  assert.throws(
    () => buildReadingCatalogPayload({
      taskType: "ctw",
      items: [item("ctw", "ctw-missing", "2026-05-03", "May 3", 1)],
      attempts: []
    }),
    /CTW catalog title.*must not be empty/
  );
  assert.equal(buildReadingCatalogPayload({ taskType: "rdl", items: catalogItems, attempts: [] }).items[0].title, "Library Notice");
  assert.equal(buildReadingCatalogPayload({ taskType: "rap", items: catalogItems, attempts: [] }).items[0].title, "Volcanoes");
});

test("an earlier first-seen item can reflow numbers without changing identities", () => {
  const before = buildReadingCatalogPayload({ taskType: "ctw", items: catalogItems, attempts: [] });
  const after = buildReadingCatalogPayload({
    taskType: "ctw",
    items: [...catalogItems, item("ctw", "ctw-earlier", "2026-04-01", "April", 1, "Earlier Reading Topic")],
    attempts: []
  });
  assert.equal(before.items.find((row) => row.itemId === "ctw-a").displayNumber, "001");
  assert.equal(after.items.find((row) => row.itemId === "ctw-a").displayNumber, "002");
  assert.ok(after.items.some((row) => row.itemId === "ctw-a"));
});

test("a draft produces the in-progress state", () => {
  const payload = buildReadingCatalogPayload({ taskType: "ctw", items: catalogItems, attempts: [attempt({ status: "draft", submitted_at: null })] });
  assert.equal(payload.items.find((row) => row.itemId === "ctw-a").status, "in_progress");
});

test("a submitted attempt produces the completed state", () => {
  const payload = buildReadingCatalogPayload({ taskType: "ctw", items: catalogItems, attempts: [attempt({})] });
  assert.equal(payload.items.find((row) => row.itemId === "ctw-a").status, "completed");
});

test("Catalog exposes the latest submitted score and time summary", () => {
  const payload = buildReadingCatalogPayload({
    taskType: "ctw",
    items: catalogItems,
    attempts: [attempt({}), attempt({ attempt_id: "attempt-2", correct_points: 2, submitted_at: "2026-06-02T01:00:00Z", updated_at: "2026-06-02T01:00:00Z" })]
  });
  assert.deepEqual(payload.items.find((row) => row.itemId === "ctw-a").latestSubmittedAttempt, {
    attemptId: "attempt-2",
    correctPoints: 2,
    totalPoints: 2,
    accuracy: 1,
    elapsedSeconds: 60,
    submittedAt: "2026-06-02T01:00:00Z"
  });
});

test("Reading Catalog exposes every occurrence date newest-first without changing item identity", () => {
  const repeated = item(
    "rdl",
    "rdl-repeat",
    "2026-08-09",
    "8.9A",
    1,
    "Campus Notice",
    ["2026-08-09", "2026-08-11", "2026-08-09"]
  );
  const payload = buildReadingCatalogPayload({ taskType: "rdl", items: [repeated], attempts: [] });
  assert.equal(payload.items[0].itemId, "rdl-repeat");
  assert.deepEqual(payload.items[0].occurrenceDates, ["2026-08-11", "2026-08-09"]);
  assert.deepEqual(payload.items[0].occurrenceDateCounts, [
    { date: "2026-08-11", count: 1 },
    { date: "2026-08-09", count: 2 }
  ]);
  assert.equal(payload.items[0].occurrenceCount, 3);
  assert.equal(payload.items[0].latestSeenDate, "2026-08-11");
  assert.match(catalogRoute, /reading_source_occurrences\(occurrence_id,occurrence_date\)/);
  assert.match(catalogUi, /item\.occurrenceDateCounts[\s\S]*item\.occurrenceDates/);
});

test("Reading Catalog metadata omits first-seen and recent score/date summaries", () => {
  assert.doesNotMatch(catalogUi, /首次出现|formatDateTime|Math\.round\(submitted\.accuracy/);
  assert.match(catalogUi, /function ReadingCatalogMetadata[\s\S]*item\.occurrenceDateCounts[\s\S]*item\.occurrenceDates/);
  assert.doesNotMatch(catalogUi, /重复.*occurrenceCount|occurrenceCount.*次/);
});

test("Catalog payload and query omit Reading content, answers, assets, and N+1 loops", () => {
  const payload = buildReadingCatalogPayload({ taskType: "rdl", items: catalogItems, attempts: [] });
  assert.doesNotMatch(JSON.stringify(payload), /passage|question.*content|studentAnswer|correctAnswer|selectionMap|imageUrl/i);
  assert.doesNotMatch(catalogRoute, /reading_questions|reading_passages|reading_materials|reading_ctw_slots|reading_question_options/);
  assert.equal((catalogRoute.match(/\.from\("reading_logical_items"\)/g) || []).length, 1);
  assert.doesNotMatch(catalogRoute, /catalog_search_text,/);
  assert.equal((catalogRoute.match(/\.from\("reading_attempts"\)/g) || []).length, 1);
  assert.match(catalogRoute, /Promise\.all/);
});

test("Reading local discovery keeps the dynamic number searchable without writing it into the canonical title", () => {
  assert.match(catalogUi, /searchText: readingCatalogDiscoverySearchText\(item, searchText\)/);
  assert.match(catalogUi, /titlePrefix: title\.prefix/);
  assert.match(catalogUi, /titleSuffix: title\.suffix/);
  assert.doesNotMatch(catalogUi, /title: `\$\{title\.prefix\}/);
});

test("Reading catalog remains available while the search-text migration is rolling out", () => {
  const searchCache = fs.readFileSync(
    path.join(root, "lib/reading/catalogCache.server.ts"),
    "utf8"
  );
  assert.match(searchCache, /message\.includes\("catalog_search_text"\)/);
  assert.match(searchCache, /message\.includes\("does not exist"\)/);
  assert.doesNotMatch(catalogRoute, /catalog_search_text/);
});

test("Reading search index is a separate student-authenticated read merged back by logical_item_id", () => {
  const searchIndexRoute = fs.readFileSync(
    path.join(root, "app/api/reading/catalog/search-index/route.ts"),
    "utf8"
  );
  const searchCache = fs.readFileSync(
    path.join(root, "lib/reading/catalogCache.server.ts"),
    "utf8"
  );
  const searchIndexLib = fs.readFileSync(
    path.join(root, "lib/reading/catalogSearchIndex.ts"),
    "utf8"
  );
  const idleHook = fs.readFileSync(
    path.join(root, "components/shared/useIdleCatalogSearchIndex.ts"),
    "utf8"
  );
  assert.match(searchIndexRoute, /requireUserWithRole\(token, "student"\)/);
  assert.match(searchIndexRoute, /loadCachedPublicReadingCatalogSearchIndex\(taskType\)/);
  assert.match(searchIndexRoute, /"Cache-Control", "no-store"/);
  assert.doesNotMatch(searchIndexRoute, /reading_attempts|reading_source_occurrences/);
  assert.match(searchCache, /\.select\("logical_item_id,catalog_search_text"\)/);
  assert.match(searchCache, /cacheKind: "search_index"/);
  assert.match(searchIndexLib, /\/api\/reading\/catalog\/search-index\?taskType=/);
  assert.doesNotMatch(searchIndexLib, /localStorage|indexedDB|sessionStorage/);
  assert.match(catalogUi, /studentReadingCatalogSearchIndexCacheKey\(taskType\)/);
  assert.match(catalogUi, /useIdleCatalogSearchIndex/);
  assert.match(catalogUi, /mainCatalogReady: Boolean\(state\.data\)/);
  assert.match(catalogUi, /immediate: normalizeCatalogSearchText\(controls\.query\)\.length > 0/);
  assert.match(idleHook, /requestIdleCallback/);
  assert.match(catalogUi, /searchIndexBlocked = searchIndexRequired && !searchIndexState\.data/);
  assert.match(catalogUi, /重新加载搜索数据/);
  assert.match(studentDataCache, /reading-search-index/);
});

test("Submit and draft/retake invalidate only the exact Reading catalog plus Reading History", () => {
  assert.match(readingPractice, /invalidate\(STUDENT_READING_HISTORY_CACHE_PREFIX\)/);
  assert.match(readingPractice, /invalidate\(studentReadingCatalogCacheKey\(result\.attempt\.taskType\)\)/);
  assert.match(readingPractice, /studentReadingCatalogCacheKey\(attemptResult\.attempt\.taskType\)/);
  assert.match(retakeUi, /invalidate\(studentReadingCatalogCacheKey\(payload\.attempt\.taskType\)\)/);
  assert.doesNotMatch(readingPractice, /STUDENT_(SETS|WRITING|LOGICAL|QUESTIONS)_/);
  assert.doesNotMatch(retakeUi, /STUDENT_(SETS|WRITING|LOGICAL|QUESTIONS|WRONG)_/);
});

test("Reading Catalog reuses the established shared UI", () => {
  assert.match(catalogUi, /PracticeSetCatalogList/);
  assert.match(catalogUi, /PracticeSetAction/);
  assert.doesNotMatch(studentShell + studentDashboard, /即将上线/);
});

test("Dashboard and Sidebar keep Writing purple while Reading uses the shared blue theme", () => {
  assert.match(studentDashboard, /theme="writing"/);
  assert.match(studentDashboard, /theme="reading"/);
  assert.match(studentDashboard, /theme === "reading"/);
  assert.match(studentDashboard, /text-\[#347fdc\]/);
  assert.match(studentShell, /section\.tone === "reading" \? "text-\[#347fdc\]" : "text-student-primary"/);
});

test("Complete the Words uses one shared rounded four-way icon on Dashboard and Sidebar", () => {
  assert.match(ctwIcon, /export const CompleteTheWordsIcon/);
  assert.equal((ctwIcon.match(/<rect/g) || []).length, 4);
  assert.match(studentDashboard, /icon: CompleteTheWordsIcon/);
  assert.match(practiceIcons, /ctw: CompleteTheWordsIcon/);
  assert.match(studentShell, /icon: STUDENT_PRACTICE_ICONS\.ctw/);
  assert.doesNotMatch(studentDashboard + studentShell, /BookText/);
});

test("Reading Catalog starts directly after navigation and Dashboard uses resumable state", () => {
  assert.doesNotMatch(catalogUi, />Reading</);
  assert.doesNotMatch(catalogUi, /目录按最新内容优先显示/);
  assert.doesNotMatch(catalogUi, /<h1/);
  assert.match(studentDashboard, /summary\?\.readingProgress\.ctw/);
  assert.match(studentDashboard, /summary\?\.readingProgress\.rdl/);
  assert.match(studentDashboard, /summary\?\.readingProgress\.rap/);
  assert.match(studentDashboard, /canResume \? "继续练习" : "开始练习"/);
  assert.doesNotMatch(studentDashboard, /按历史首次出现顺序编号/);
});

test("Reading catalog invalidation also refreshes the cached Dashboard summary", () => {
  assert.match(studentDataCache, /keyPrefix\.startsWith\(STUDENT_READING_CATALOG_CACHE_PREFIX\)/);
  assert.match(studentDataCache, /\[keyPrefix, STUDENT_DASHBOARD_SUMMARY_CACHE_KEY\]/);
});
