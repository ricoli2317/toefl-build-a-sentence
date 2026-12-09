const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const exists = (file) => fs.existsSync(path.join(ROOT, file));

test("Phase 6 replaces the student statistics placeholder with the unified admin page", () => {
  const page = read("app/teacher/students/[studentId]/statistics/page.tsx");
  assert.match(page, /<StudentStatisticsView/);
  assert.match(page, /<AdminOnly>/);
  assert.match(page, /parseStudentAbilityMode/);
  assert.match(page, /safeStudentStatisticsBackHref/);
  assert.match(page, /defaultStudentStatisticsBackHref/);
  assert.match(page, /studentStatisticsSourceFromBack/);
  assert.match(page, /source === "reading" \|\| source === "reading-question"/);
  assert.match(page, /defaultStudentStatisticsBackHref/);
  assert.match(page, /label: "阅读统计"/);
  assert.doesNotMatch(page, /后续阶段开放/);
  assert.doesNotMatch(page, /正在建设中/);
});

test("Phase 6 page loads independent sections and keeps summary/history independent of the ability mode", () => {
  const view = read("components/admin/statistics/StudentStatisticsView.tsx");
  assert.match(view, /admin_stats|studentStatisticsApiPath/);
  assert.match(view, /studentStatisticsApiPath\(initial\.studentId, "summary"\)/);
  assert.match(view, /studentStatisticsApiPath\(initial\.studentId, "ability"\)/);
  assert.match(view, /studentStatisticsApiPath\(initial\.studentId, "categories"\)/);
  assert.match(view, /studentStatisticsApiPath\(initial\.studentId, "weak"\)/);
  assert.match(view, /studentStatisticsApiPath\(initial\.studentId, "history"\)/);
  assert.match(view, /const summaryPath = requestedRange \? `\$\{base\}\?\$\{query\}` : null;/);
  assert.match(view, /const historyPath = requestedRange[\s\S]*?filter=\$\{historyFilter\}&page=\$\{historyPage\}/);
  assert.doesNotMatch(
    view,
    /const historyPath = requestedRange[\s\S]{0,120}mode=/
  );
  assert.match(view, /requestId\.current !== id/);
  assert.match(view, /new AbortController\(\)/);
  assert.match(view, /controller\.abort\(\)/);
  assert.match(view, /window\.history\.replaceState/);
  assert.match(view, /setWeakPage\(\(value\) => value \+ 1\)/);
  assert.match(view, /setHistoryPage\(\(value\) => value \+ 1\)/);
});

test("Phase 6 cumulative overview states the confirmed counting and timing rules", () => {
  const view = read("components/admin/statistics/StudentStatisticsView.tsx");
  assert.match(view, /累计练习次数/);
  assert.match(view, /已完成不同逻辑题组/);
  assert.match(view, /累计有效练习时长/);
  assert.match(view, /最近一次练习时间/);
  assert.match(view, /Full Set 整套完成单独统计/);
  assert.match(view, /内部题组在整套记录中展示且不重复计入练习题数/);
  assert.match(view, /未知耗时不会被当作 0 秒/);
  assert.match(view, /缺少可靠耗时/);
  assert.match(view, /不重复计时/);
  assert.match(view, /专项练习独立统计/);
  assert.match(view, /distinctGroupCount/);
  assert.match(view, /timedPracticeCount/);
  assert.match(view, /untimedPracticeCount/);
});

test("Phase 6 ability section exposes first/all/latest, Full Set identity and specialty scopes", () => {
  const view = read("components/admin/statistics/StudentStatisticsView.tsx");
  const ui = read("components/admin/statistics/StudentStatisticsUI.tsx");
  const types = read("lib/adminStatistics/studentStatistics.ts");
  assert.match(types, /首次练习/);
  assert.match(types, /全部练习/);
  assert.match(types, /最近一次练习/);
  assert.match(ui, /STUDENT_ABILITY_MODES/);
  assert.match(view, /首次与最近一次身份先在全部历史中确定/);
  assert.match(view, /首次或最近一次缺少有效成绩时不会再回退/);
  assert.match(view, /student_id \+ full_set_id/);
  assert.match(view, /不使用内部材料在全历史中的首次身份/);
  assert.match(view, /有效样本/);
  assert.match(view, /BAS 语法点/);
  assert.match(view, /CTW 材料主题/);
  assert.match(view, /RDL 材料类型/);
  assert.match(view, /RAP 材料主题/);
  assert.match(view, /RAP 题型分类/);
  assert.match(view, /Full Set 子题型表现/);
  assert.match(view, /不受全局 5 名学生排名门槛限制/);
});

test("Phase 6 weak list and history state their personal scope and global detail boundary", () => {
  const view = read("components/admin/statistics/StudentStatisticsView.tsx");
  assert.match(view, /个人薄弱题/);
  assert.match(view, /按正确率从低到高展示，并始终显示样本量/);
  assert.match(view, /薄弱题使用全部有效练习，不随能力模式切换/);
  assert.match(view, /全局题目统计/);
  assert.match(view, /不是该学生个人数据/);
  assert.match(view, /个人练习历史/);
  assert.match(view, /保留全部重复练习/);
  assert.match(view, /子题组已合并到整套记录/);
  assert.match(view, /不会重复展示成多条独立练习/);
  assert.match(view, /全局统计详情/);
  assert.match(view, /本页不会一次性加载该学生全部历史作答/);
  assert.match(view, /basQuestionStatisticsHref/);
  assert.match(view, /readingQuestionDetailHref/);
  assert.match(view, /readingMaterialDetailHref/);
  assert.match(view, /basSetStatisticsHref/);
  assert.match(view, /readingFullSetDetailHref/);
  assert.match(view, /basGrammarCategoryHref/);
  assert.match(view, /readingCategoryHref/);
});

test("Phase 6 weak items exclude perfect objects, use stable identity ordering and current RAP categories", () => {
  const sql = read("supabase/admin_statistics_phase6_student_20261208.sql");
  const view = read("components/admin/statistics/StudentStatisticsView.tsx");
  assert.match(sql, /and units\.correct_points < units\.total_points/);
  assert.match(
    sql,
    /combined\.question_identity asc nulls first,\s*combined\.point_identity asc nulls first/
  );
  assert.match(
    sql,
    /max\(fact\.answered_at\) filter \(where fact\.is_valid_sample\) as last_sampled_at/
  );
  assert.match(
    sql,
    /max\(fact\.completed_at\) filter \(where fact\.effective_accuracy is not null\)\s*as last_sampled_at/
  );
  assert.match(
    sql,
    /nullif\(btrim\(fact\.question_category\), ''\) as category/
  );
  assert.doesNotMatch(
    sql,
    /coalesce\(\s*nullif\(btrim\(fact\.question_category\), ''\),\s*nullif\(btrim\(fact\.specialty_category\), ''\)\s*\)/
  );
  assert.match(view, /未分类/);
});

test("Phase 6 cumulative overview distinguishes Full Set practice count from distinct sets and parent date attribution", () => {
  const sql = read("supabase/admin_statistics_phase6_student_20261208.sql");
  const view = read("components/admin/statistics/StudentStatisticsView.tsx");
  assert.match(
    sql,
    /count\(distinct attempt\.full_set_id\)::bigint as distinct_group_count/
  );
  assert.match(
    sql,
    /join full_set_parents parent\s*on parent\.full_set_attempt_id = fact\.parent_attempt_id/
  );
  assert.match(sql, /where fact\.source_kind = 'reading_full_set'\s*and fact\.is_complete/);
  assert.match(view, /不同 Full Set/);
  assert.match(view, /主能力按逻辑题组口径，可能包含未完成整套中的已完成子题组/);
  assert.match(view, /分项练习量只统计独立练习/);
  assert.match(view, /同一道多标签题可进入多个语法分类/);
});

test("Phase 6 migration guard lists every critical referenced column", () => {
  const sql = read("supabase/admin_statistics_phase6_student_20261208.sql");
  const pairs = [
    ["admin_statistics_group_attempts_resolved", "parent_attempt_id"],
    ["admin_statistics_group_first_attempts", "effective_accuracy"],
    ["admin_statistics_group_first_attempts", "elapsed_seconds_complete"],
    ["admin_statistics_group_latest_attempts", "effective_total"],
    ["admin_statistics_full_set_first_attempts", "practice_elapsed_complete"],
    ["admin_statistics_full_set_first_group_attempts", "occurrence_id"],
    ["admin_statistics_full_set_first_group_attempts", "effective_accuracy"],
    ["reading_logical_items", "scored_item_count"],
    ["reading_questions", "material_id"],
    ["reading_questions", "module"]
  ];
  for (const [table, column] of pairs) {
    assert.match(sql, new RegExp(`\\('${table}', '${column}'\\)`));
  }
});

test("Phase 6 student entry points carry source and return context", () => {
  const basHome = read("components/admin/statistics/BasStatisticsHome.tsx");
  const readingHome = read("components/admin/statistics/ReadingStatisticsHome.tsx");
  const search = read("components/admin/statistics/BasStudentSearch.tsx");
  const basQuestion = read("components/admin/statistics/BasQuestionStatisticsView.tsx");
  const readingQuestion = read(
    "components/admin/statistics/ReadingQuestionStatisticsView.tsx"
  );

  assert.match(basHome, /source="bas"/);
  assert.match(basHome, /basStatisticsHomeHref\(\{/);
  assert.match(readingHome, /source="reading"/);
  assert.match(readingHome, /readingHomeHref\(\{/);
  assert.match(search, /unifiedStudentStatisticsHref\(student\.studentId, \{/);
  assert.match(search, /back: backHref/);
  assert.match(basQuestion, /source: "bas-question"/);
  assert.match(basQuestion, /backHref=\{basQuestionStatisticsHref/);
  assert.match(readingQuestion, /source: "reading-question"/);
  assert.match(readingQuestion, /back: backHref/);
});

test("Phase 6 API routes enforce admin access, range validation and Phase 6 deployment errors", () => {
  const sections = ["summary", "ability", "categories", "weak", "history"];
  for (const section of sections) {
    const route = read(`app/api/admin/statistics/students/[studentId]/${section}/route.ts`);
    assert.match(route, /requireStatisticsAdmin/);
    assert.match(route, /resolveStatisticsRange/);
    assert.match(route, /isStudentStatisticsId/);
    assert.match(route, /Phase 6 与 Phase 7 迁移/);
    assert.match(route, /isMissingStatisticsRpc/);
    assert.match(route, /Cache-Control|statisticsJson/);
  }
  const weak = read("app/api/admin/statistics/students/[studentId]/weak/route.ts");
  assert.match(weak, /parseStudentWeakFilter/);
  assert.match(weak, /parseStatisticsPage/);
  const history = read("app/api/admin/statistics/students/[studentId]/history/route.ts");
  assert.match(history, /parseStudentHistoryFilter/);
  assert.match(history, /parseStatisticsPage/);
});

test("Phase 6 migration is read-only, guarded and service_role only", () => {
  const file = "supabase/admin_statistics_phase6_student_20261208.sql";
  assert.equal(exists(file), true);
  const sql = read(file);
  assert.match(sql, /^begin;/m);
  assert.match(sql, /^commit;/m);
  assert.match(sql, /TPS_ADMIN_STATS_PHASE6_REQUIRED_OBJECT_MISSING/);
  assert.match(sql, /TPS_ADMIN_STATS_PHASE6_REQUIRED_COLUMN_MISSING/);
  assert.match(sql, /language plpgsql\nstable\nsecurity invoker\nset search_path = ''/);
  assert.match(sql, /security invoker/);
  assert.match(sql, /set search_path = ''/);
  assert.match(sql, /to service_role/);
  assert.match(sql, /revoke all on function/);
  assert.doesNotMatch(sql, /^\s*create table\b/im);
  assert.doesNotMatch(sql, /^\s*create materialized view\b/im);
  assert.doesNotMatch(sql, /^\s*create trigger\b/im);
  assert.doesNotMatch(sql, /^\s*create index\b/im);
  assert.doesNotMatch(sql, /^\s*insert into\b/im);
  assert.doesNotMatch(sql, /^\s*update\b/im);
  assert.doesNotMatch(sql, /^\s*delete from\b/im);
  assert.doesNotMatch(sql, /^\s*alter table\b/im);
  assert.doesNotMatch(sql, /security definer/i);
});

test("Phase 6 does not replace Phase 1-5 statistical RPCs", () => {
  const sql = read("supabase/admin_statistics_phase6_student_20261208.sql");
  assert.doesNotMatch(sql, /create or replace function public\.admin_stats_student_ability\(/);
  assert.doesNotMatch(sql, /create or replace function public\.admin_stats_scope_summary\(/);
  assert.doesNotMatch(sql, /create or replace function public\.admin_stats_group_activity\(/);
  assert.doesNotMatch(sql, /create or replace function public\.admin_stats_question_performance\(/);
  assert.doesNotMatch(sql, /create or replace function public\.admin_stats_specialty_summary\(/);
  assert.doesNotMatch(sql, /create or replace function public\.admin_stats_full_set_overview\(/);
  assert.doesNotMatch(sql, /create or replace view public\.admin_statistics/);
});
