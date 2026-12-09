const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const exists = (file) => fs.existsSync(path.join(ROOT, file));

test("Phase 4 Reading home replaces the old list tabs with four type tabs", () => {
  const page = read("app/teacher/reading/statistics/page.tsx");
  const home = read("components/admin/statistics/ReadingStatisticsHome.tsx");
  const tabBar = read("components/admin/statistics/ReadingStatisticsUI.tsx");

  assert.match(page, /isReadingTab\(rawTab\) \? rawTab : "ctw"/);
  assert.match(page, /<ReadingStatisticsHome/);
  assert.match(page, /initial=\{\{ tab, rangeKind, from, to, search, pages \}\}/);
  assert.doesNotMatch(page, /tab=\{tab\}/);

  assert.match(tabBar, /const tabs: ReadingTab\[\] = \["ctw", "rdl", "rap", "full-set"\]/);
  assert.match(tabBar, /role="tablist"/);
  assert.match(tabBar, /aria-selected=\{active\}/);
  assert.match(tabBar, /grid-cols-2 gap-2 sm:grid-cols-4/);

  assert.match(home, /<ReadingTabBar/);
  assert.match(home, /<StatisticsRangePicker/);
  assert.match(home, /<StatisticsStudentSearch[\s\S]{0,260}source="reading"[\s\S]{0,40}\/>/);
  assert.match(home, /<ReadingAnalysisPanel/);
  assert.match(home, /className="reading-theme grid gap-6"/);
  assert.doesNotMatch(home, /tab === "students"/);
  assert.doesNotMatch(home, /tab === "items"/);
  assert.doesNotMatch(home, /学生统计/);
});

test("Phase 4 home keeps per-tab search/page state without preloading other tabs", () => {
  const home = read("components/admin/statistics/ReadingStatisticsHome.tsx");
  assert.match(home, /const \[searchInputs, setSearchInputs\] = useState<TabSearchState>/);
  assert.match(home, /const \[searches, setSearches\] = useState<TabSearchState>/);
  assert.match(home, /const \[pagesByTab, setPagesByTab\] = useState<TabPageState>/);
  assert.match(home, /if \(nextTab === tab\) return;/);
  assert.match(home, /setTab\(nextTab\)/);
  assert.match(home, /setTimeout\(\(\) => \{[\s\S]*?\}, 350\)/);
  assert.match(home, /requestId\.current !== id/);
  assert.match(home, /new AbortController\(\)/);
  assert.match(home, /loadMoreController\.current\?\.abort\(\)/);
  assert.match(home, /pageSize: restorePages \* HOME_PAGE_SIZE/);
  assert.match(home, /加载更多（10 条）/);
  assert.match(home, /每名学生只取历史首次完整练习/);
  assert.match(home, /Full Set 使用独立的整套首次完成口径/);

  // Only the active analysis panel is mounted; switching tabs is an explicit
  // request, not a four-tab preload.
  assert.equal((home.match(/<ReadingAnalysisPanel/g) || []).length, 1);
});

test("Phase 4 search covers the full bank and never sends content to the browser", () => {
  const catalog = read("lib/adminStatistics/readingCatalog.ts");
  const server = read("lib/adminStatistics/readingCatalog.server.ts");
  const ranking = read("lib/adminStatistics/readingRanking.server.ts");

  assert.match(catalog, /buildReadingCatalog/);
  assert.match(catalog, /readingItemIdsForDisplayNumber/);
  assert.match(catalog, /numberKeys/);
  assert.match(catalog, /never sent to the browser/);
  assert.doesNotMatch(server, /catalog_search_text/);
  assert.doesNotMatch(server, /loadReadingSearchIndex/);
  assert.match(ranking, /admin_stats_reading_item_search/);
  assert.match(ranking, /readingItemIdsForDisplayNumber/);
  assert.match(ranking, /p_item_ids: input\.itemIds/);

  // Search results keep the RPC's global rank; they are never re-ranked in JS.
  assert.doesNotMatch(ranking, /sort\(.*accuracy/);
});

test("Phase 4 analysis panel separates material, question and Full Set units", () => {
  const panel = read("components/admin/statistics/ReadingAnalysisPanel.tsx");
  const category = read("components/admin/statistics/ReadingCategoryView.tsx");

  assert.match(panel, /题型分类（单题）/);
  assert.match(panel, /主题分类（材料）/);
  assert.match(panel, /单题口径/);
  assert.match(panel, /首次练习口径/);
  assert.match(panel, /整套子题型口径/);
  assert.match(panel, /分类正确率按首次练习合并得分计算，不是各材料正确率的平均/);
  assert.match(panel, /作答次数不等同于学生人数/);
  assert.match(panel, /专项练习量独立统计/);
  assert.match(panel, /不会使用该学生在独立材料练习中的全局首次成绩/);

  assert.match(category, /单题难度排行/);
  assert.match(category, /材料难度排行/);
  assert.match(category, /至少需要 5 名独立有效学生/);
  assert.match(category, /每名学生只取该材料历史首次完整练习/);
  assert.match(category, /加载更多（10 条）/);
});

test("Phase 4 shared student search is extracted without changing BAS", () => {
  const shared = read("components/admin/statistics/BasStudentSearch.tsx");
  const basHome = read("components/admin/statistics/BasStatisticsHome.tsx");
  const readingHome = read("components/admin/statistics/ReadingStatisticsHome.tsx");

  assert.match(shared, /export function StatisticsStudentSearch\(/);
  assert.match(shared, /export const BasStudentSearch = StatisticsStudentSearch/);
  assert.match(shared, /\/api\/admin\/statistics\/students/);
  assert.match(basHome, /BasStudentSearch/);
  assert.match(readingHome, /StatisticsStudentSearch/);
  assert.match(shared, /统一的 BAS \/ 阅读学生统计入口/);
  assert.match(shared, /\/api\/admin\/statistics\/students/);
});

test("Phase 4 detail routes reserve the Phase 5 contract and explicit context", () => {
  assert.ok(exists("app/teacher/reading/statistics/categories/[category]/page.tsx"));
  assert.ok(exists("app/teacher/reading/statistics/materials/[itemId]/page.tsx"));
  assert.ok(exists("app/teacher/reading/statistics/materials/[itemId]/questions/[questionId]/page.tsx"));
  assert.ok(exists("app/teacher/reading/statistics/full-sets/[fullSetId]/page.tsx"));

  const placeholder = read("components/admin/statistics/ReadingDetailPlaceholder.tsx");
  assert.match(placeholder, /统计口径缺失/);
  assert.match(placeholder, /请从阅读难度排行或分类排行进入详情/);
  assert.match(placeholder, /页面不会在缺少上下文时静默切换到其他统计口径/);
  assert.match(placeholder, /Phase 5 将在同一逻辑身份和返回链路下实现实际详情/);
  assert.match(placeholder, /逻辑材料身份与题目身份组合定位/);
  assert.match(placeholder, /Full Set 统计：整套首次完成身份与子题组成绩分别展示/);

  const material = read("app/teacher/reading/statistics/materials/[itemId]/page.tsx");
  assert.match(material, /rawSource === "ranking" \|\| rawSource === "category"/);
  assert.match(material, /kind="material"/);
  const question = read("app/teacher/reading/statistics/materials/[itemId]/questions/[questionId]/page.tsx");
  assert.match(question, /questionId=\{questionId\}/);
  assert.match(question, /kind="question"/);
  const fullSet = read("app/teacher/reading/statistics/full-sets/[fullSetId]/page.tsx");
  assert.match(fullSet, /kind="full-set"/);
  assert.match(fullSet, /tab="full-set"/);
});

test("Phase 4 Admin APIs use the shared auth, service client and Server-Timing", () => {
  for (const file of [
    "app/api/admin/statistics/reading/ranking/route.ts",
    "app/api/admin/statistics/reading/analysis/route.ts",
    "app/api/admin/statistics/reading/categories/[category]/route.ts"
  ]) {
    const source = read(file);
    assert.match(source, /requireStatisticsAdmin\(request\)/, `${file} auth`);
    assert.match(source, /createServiceSupabase\(\)/, `${file} service client`);
    assert.match(source, /statisticsJson\(/, `${file} response helper`);
    assert.match(source, /export const dynamic = "force-dynamic"/, `${file} dynamic`);
    assert.doesNotMatch(source, /SERVICE_ROLE_KEY|service_role_key/, `${file} no key`);
  }
  const engine = read("lib/adminStatistics/readingRanking.server.ts");
  assert.match(engine, /db\.rpc\("admin_stats_group_activity"/);
  assert.match(engine, /db\.rpc\("admin_stats_full_set_ranking"/);
  const analysis = read("lib/adminStatistics/readingAnalysis.server.ts");
  assert.match(analysis, /db\.rpc\("admin_stats_reading_material_categories"/);
  assert.match(analysis, /db\.rpc\("admin_stats_rap_question_categories"/);
  assert.match(analysis, /db\.rpc\("admin_stats_full_set_type_performance"/);
  assert.match(analysis, /db\.rpc\("admin_stats_specialty_summary"/);
});

test("Phase 4 SQL migration is additive, service_role-only and does not replace Phase 1", () => {
  const sql = read("supabase/admin_statistics_phase4_reading_20261205.sql");
  assert.match(sql, /MANUAL, additive, read-only/);
  assert.match(sql, /security invoker/g);
  assert.match(sql, /set search_path = ''/g);
  assert.match(sql, /grant execute on function public\.admin_stats_reading_material_categories/);
  assert.match(sql, /grant execute on function public\.admin_stats_reading_item_search/);
  assert.match(sql, /grant execute on function public\.admin_stats_full_set_ranking/);
  assert.match(sql, /revoke all on function public\.admin_stats_full_set_type_performance/);
  assert.doesNotMatch(sql, /create table/i);
  assert.doesNotMatch(sql, /create materialized view/i);
  assert.doesNotMatch(sql, /create trigger/i);
  assert.doesNotMatch(sql, /create index/i);
  assert.doesNotMatch(sql, /create or replace function public\.admin_stats_group_activity/);
  assert.doesNotMatch(sql, /create or replace view/i);
});
