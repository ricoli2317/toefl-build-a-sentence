const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const exists = (file) => fs.existsSync(path.join(ROOT, file));

test("Phase 5 material detail replaces the placeholder with real statistics while keeping explicit context", () => {
  const page = read("app/teacher/reading/statistics/materials/[itemId]/page.tsx");
  const view = read("components/admin/statistics/ReadingMaterialStatisticsView.tsx");

  assert.match(page, /<ReadingMaterialStatisticsView/);
  assert.match(page, /<ReadingDetailPlaceholder/);
  assert.match(page, /kind="material"/);
  assert.match(page, /rawSource === "ranking" \|\| rawSource === "category"/);
  assert.match(page, /dimensionMatchesTab/);
  assert.match(view, /readingMaterialDetailApiPath/);
  assert.match(view, /首次练习正确率/);
  assert.match(view, /首次练习平均耗时/);
  assert.match(view, /全部练习独立学生/);
  assert.match(view, /全部练习次数/);
  assert.match(view, /材料内单题表现/);
  assert.match(view, /包括没有有效统计样本的题目/);
  assert.match(view, /不用后续练习补齐/);
  assert.match(view, /RAP 专项练习与错题订正不纳入材料首次口径/);
  assert.match(view, /readingQuestionDetailHref\(itemId, point\.pointIdentity/);
  assert.match(view, /ReadingPointSampleBadge/);
  assert.match(view, /requestId\.current !== id/);
  assert.match(view, /new AbortController\(\)/);
  assert.match(view, /window\.history\.replaceState/);
});

test("Phase 5 CTW point identity stays slot-level in UI and API routes", () => {
  const detail = read("lib/adminStatistics/readingDetail.ts");
  const server = read("lib/adminStatistics/readingDetail.server.ts");
  const questionRoute = read("app/api/admin/statistics/reading/materials/[itemId]/questions/[questionId]/route.ts");
  const errorRoute = read("app/api/admin/statistics/reading/materials/[itemId]/questions/[questionId]/errors/route.ts");

  assert.match(detail, /function readingCtwPointIdentity/);
  assert.match(detail, /function isCtwSlotPointIdentity/);
  assert.match(detail, /`q:\$\{questionId\}:\$\{slotId\}`/);
  assert.match(server, /input\.tab === "ctw" && !isCtwSlotPointIdentity/);
  assert.match(server, /input\.tab !== "ctw" && isCtwSlotPointIdentity/);
  assert.match(questionRoute, /CTW 单题统计必须包含具体填空 slot 身份/);
  assert.match(errorRoute, /CTW 错误答案必须包含具体填空 slot 身份/);
  assert.match(questionRoute, /normalizeReadingPointIdentity/);
});

test("Phase 5 question detail separates material-first and RAP category scopes", () => {
  const view = read("components/admin/statistics/ReadingQuestionStatisticsView.tsx");
  const server = read("lib/adminStatistics/readingDetail.server.ts");
  const category = read("components/admin/statistics/ReadingCategoryView.tsx");
  const ui = read("components/admin/statistics/ReadingDetailUI.tsx");

  assert.match(view, /context === "rap-category"/);
  assert.match(ui, /材料首次练习口径/);
  assert.match(ui, /RAP 题型分类口径/);
  assert.match(view, /材料首次练习正确率/);
  assert.match(view, /分类单题正确率/);
  assert.match(view, /单题统计/);
  assert.match(view, /CTW 填空、RAP 选句题和句子插入题按真实答案身份展示/);
  assert.match(view, /选项与正确答案/);
  assert.match(view, /待插入句子/);
  assert.match(view, /正确句子/);
  assert.match(server, /p_context: input\.context === "rap-category" \? "rap_category" : "material"/);
  assert.match(category, /item\.pointIdentity/);
  assert.doesNotMatch(category, /readingQuestionDetailHref\(item\.itemId, item\.questionId/);
});

test("Phase 5 wrong answers toggle scope, page in the database and page students on demand", () => {
  const view = read("components/admin/statistics/ReadingQuestionStatisticsView.tsx");
  const server = read("lib/adminStatistics/readingDetail.server.ts");
  const ui = read("components/admin/statistics/ReadingDetailUI.tsx");
  const sql = read("supabase/admin_statistics_phase5_reading_detail_20261206.sql");

  assert.match(ui, /全部练习/);
  assert.match(ui, /首次练习/);
  assert.match(ui, /aria-label="错误答案统计范围"/);
  assert.match(view, /setSelection/);
  assert.match(view, /加载更多（10 组）/);
  assert.match(view, /加载更多（20 名）/);
  assert.match(view, /unifiedStudentStatisticsHref/);
  assert.match(view, /占该题有效作答学生/);
  assert.match(view, /同一学生可出现在多组错误答案中/);
  assert.match(view, /无法解析/);
  assert.match(view, /缺失作答/);
  assert.match(server, /admin_stats_reading_error_answers/);
  assert.match(server, /admin_stats_reading_error_answer_students/);

  assert.match(sql, /correct\/unparseable\/invalid answers removed before aggregation/);
  assert.match(sql, /sample\.answer_group_key is not null/);
  assert.match(sql, /wrong\.student_id/);
  assert.match(sql, /counted\.student_count desc/);
  assert.match(sql, /counted\.answer_count desc/);
  assert.match(sql, /counted\.answer_group_key asc/);
  assert.match(sql, /limit v_page_size/);
  assert.match(sql, /offset \(\(v_page::bigint - 1\) \* v_page_size\)/);
});

test("Phase 5 RAP specialty is included for single-question errors but never material first", () => {
  const sql = read("supabase/admin_statistics_phase5_reading_detail_20261206.sql");
  const server = read("lib/adminStatistics/readingDetail.server.ts");

  assert.match(sql, /v_selection = 'first'[\s\S]*?fact\.source_kind in \('reading_independent', 'reading_full_set'\)/);
  assert.match(sql, /v_selection = 'all'[\s\S]*?fact\.source_kind = 'rap_category'/);
  assert.match(sql, /v_practice_type = 'rap'/);
  assert.match(sql, /RAP specialty/);
  assert.match(server, /p_include_specialty: true/);
  assert.match(server, /p_selection: "first"/);
  assert.match(server, /p_include_specialty: false/);
  assert.match(server, /p_source_kinds: \["reading_independent", "reading_full_set"\]/);
});

test("Phase 5 Full Set detail keeps first-set child groups, original modules and no wall clock", () => {
  const view = read("components/admin/statistics/ReadingFullSetStatisticsView.tsx");
  const server = read("lib/adminStatistics/readingDetail.server.ts");
  const sql = read("supabase/admin_statistics_phase5_reading_detail_20261206.sql");

  assert.match(view, /首次完整练习正确率/);
  assert.match(view, /全部完整练习独立学生/);
  assert.match(view, /全部完整练习次数/);
  assert.match(view, /子题型表现/);
  assert.match(view, /Module 1 \/ Module 2 题组表现/);
  assert.match(view, /按来源模块和原始出现顺序/);
  assert.match(view, /occurrence_id、item_id、practice_type 一致/);
  assert.match(view, /无重复/);
  assert.match(view, /实际分值与预期分值一致/);
  assert.match(view, /墙钟时间不展示为练习耗时/);
  assert.match(view, /不提供跳转到全局材料详情/);
  assert.doesNotMatch(view, /elapsedSeconds|formatDurationSeconds|wall_clock/);
  assert.match(server, /admin_stats_reading_full_set_groups/);
  assert.match(server, /admin_stats_full_set_type_performance/);
  assert.match(server, /admin_stats_full_set_ranking/);

  assert.match(sql, /admin_statistics_full_set_first_group_attempts group_attempt/);
  assert.match(sql, /join first_sets first_set/);
  assert.match(sql, /actual\.row_count = 1/);
  assert.match(sql, /actual\.item_id = expected\.item_id/);
  assert.match(sql, /actual\.min_total = expected\.expected_points/);
  assert.match(sql, /actual\.max_total = expected\.expected_points/);
  assert.match(sql, /valid_type_rows/);
  assert.match(sql, /expected\.source_module/);
  assert.match(sql, /expected\.source_order asc/);
  assert.doesNotMatch(sql, /wall_clock/);
});

test("Phase 5 pages preserve tab, search, date range, loaded pages and category context", () => {
  const material = read("app/teacher/reading/statistics/materials/[itemId]/page.tsx");
  const question = read("app/teacher/reading/statistics/materials/[itemId]/questions/[questionId]/page.tsx");
  const fullSet = read("app/teacher/reading/statistics/full-sets/[fullSetId]/page.tsx");
  const routes = read("lib/adminStatistics/readingRoutes.ts");

  assert.match(material, /homeSearch/);
  assert.match(material, /categoryPages/);
  assert.match(question, /homeSearch/);
  assert.match(question, /categoryPages/);
  assert.match(fullSet, /homeSearch/);
  assert.match(fullSet, /homePages/);
  assert.match(routes, /readingMaterialDetailApiPath/);
  assert.match(routes, /readingQuestionErrorStudentsApiPath/);
  assert.match(routes, /readingFullSetDetailApiPath/);
  assert.match(routes, /params\.set\("key", input\.answerGroupKey\)/);
  assert.match(routes, /params\.set\("selection", input\.selection\)/);
  assert.match(routes, /appendSearchAndPages/);
});

test("Phase 5 Admin APIs use the shared auth, service client, Server-Timing and Phase 5 SQL guard", () => {
  for (const file of [
    "app/api/admin/statistics/reading/materials/[itemId]/route.ts",
    "app/api/admin/statistics/reading/materials/[itemId]/questions/[questionId]/route.ts",
    "app/api/admin/statistics/reading/materials/[itemId]/questions/[questionId]/errors/route.ts",
    "app/api/admin/statistics/reading/materials/[itemId]/questions/[questionId]/errors/students/route.ts",
    "app/api/admin/statistics/reading/full-sets/[fullSetId]/route.ts"
  ]) {
    const source = read(file);
    assert.match(source, /requireStatisticsAdmin\(request\)/, `${file} auth`);
    assert.match(source, /createServiceSupabase\(\)/, `${file} service client`);
    assert.match(source, /statisticsJson\(/, `${file} response helper`);
    assert.match(source, /export const dynamic = "force-dynamic"/, `${file} dynamic`);
    assert.doesNotMatch(source, /SERVICE_ROLE_KEY|service_role_key/, `${file} no key`);
  }

  const sql = read("supabase/admin_statistics_phase5_reading_detail_20261206.sql");
  assert.match(sql, /MANUAL, additive, read-only/);
  assert.match(sql, /TPS_ADMIN_STATS_PHASE5_REQUIRED_OBJECT_MISSING/);
  assert.match(sql, /TPS_ADMIN_STATS_PHASE5_REQUIRED_COLUMN_MISSING/);
  assert.match(sql, /information_schema\.columns/);
  assert.match(sql, /admin_statistics_answer_facts', 'answer_kind'/);
  assert.match(sql, /reading_source_occurrences', 'source_module'/);
  assert.match(sql, /security invoker/g);
  assert.match(sql, /set search_path = ''/g);
  assert.match(sql, /grant execute on function public\.admin_stats_reading_question_detail/);
  assert.match(sql, /grant execute on function public\.admin_stats_reading_error_answers/);
  assert.match(sql, /grant execute on function public\.admin_stats_reading_full_set_groups/);
  assert.doesNotMatch(sql, /create table/i);
  assert.doesNotMatch(sql, /create materialized view/i);
  assert.doesNotMatch(sql, /create trigger/i);
  assert.doesNotMatch(sql, /create index/i);
  assert.doesNotMatch(sql, /create or replace view/i);
  assert.doesNotMatch(sql, /create or replace function public\.admin_stats_group_activity/);
});

test("Phase 5 content and query helpers avoid per-point or per-student N+1 calls", () => {
  const server = read("lib/adminStatistics/readingDetail.server.ts");
  const view = read("components/admin/statistics/ReadingMaterialStatisticsView.tsx");
  const questionView = read("components/admin/statistics/ReadingQuestionStatisticsView.tsx");

  assert.match(server, /loadReadingItemMetadata/);
  assert.match(server, /\.in\("question_id", questionIds\)/);
  assert.match(server, /\.in\("passage_id", passageIds\)/);
  assert.match(server, /\.in\("material_id", materialIds\)/);
  assert.doesNotMatch(server, /reading_attempt_answers/);
  assert.doesNotMatch(server, /reading_full_set_answers/);
  assert.doesNotMatch(server, /reading_attempts/);
  assert.match(server, /Promise\.all/);

  assert.doesNotMatch(view, /\.map\(async[\s\S]*fetchAdminStatistics/);
  assert.doesNotMatch(questionView, /\.map\(async[\s\S]*fetchAdminStatistics/);
});

test("Phase 5 files exist for the three detail routes and their APIs", () => {
  for (const file of [
    "app/teacher/reading/statistics/materials/[itemId]/page.tsx",
    "app/teacher/reading/statistics/materials/[itemId]/questions/[questionId]/page.tsx",
    "app/teacher/reading/statistics/full-sets/[fullSetId]/page.tsx",
    "app/api/admin/statistics/reading/materials/[itemId]/route.ts",
    "app/api/admin/statistics/reading/materials/[itemId]/questions/[questionId]/route.ts",
    "app/api/admin/statistics/reading/materials/[itemId]/questions/[questionId]/errors/route.ts",
    "app/api/admin/statistics/reading/materials/[itemId]/questions/[questionId]/errors/students/route.ts",
    "app/api/admin/statistics/reading/full-sets/[fullSetId]/route.ts",
    "components/admin/statistics/ReadingMaterialStatisticsView.tsx",
    "components/admin/statistics/ReadingQuestionStatisticsView.tsx",
    "components/admin/statistics/ReadingFullSetStatisticsView.tsx",
    "lib/adminStatistics/readingDetail.ts",
    "lib/adminStatistics/readingDetail.server.ts",
    "supabase/admin_statistics_phase5_reading_detail_20261206.sql"
  ]) {
    assert.ok(exists(file), `${file} exists`);
  }
});
