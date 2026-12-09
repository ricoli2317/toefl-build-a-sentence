const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

test("Phase 3 API routes keep Admin authorization and server-only aggregation", () => {
  const routes = [
    "app/api/admin/statistics/bas/sets/[itemId]/route.ts",
    "app/api/admin/statistics/bas/sets/[itemId]/questions/[questionIdentity]/route.ts",
    "app/api/admin/statistics/bas/sets/[itemId]/questions/[questionIdentity]/errors/route.ts",
    "app/api/admin/statistics/bas/sets/[itemId]/questions/[questionIdentity]/errors/students/route.ts"
  ];
  for (const route of routes) {
    const source = read(route);
    assert.match(source, /requireStatisticsAdmin\(/, `${route} must require Admin`);
    assert.match(source, /createServiceSupabase\(/, `${route} must use the server client`);
    assert.match(source, /dynamic = "force-dynamic"/, `${route} must stay dynamic`);
    assert.doesNotMatch(source, /SUPABASE_SERVICE_ROLE_KEY|service_role key/i);
  }

  const server = read("lib/adminStatistics/basSet.server.ts");
  assert.match(server, /admin_stats_group_activity/);
  assert.match(server, /admin_stats_question_performance/);
  assert.match(server, /admin_stats_bas_set_first_elapsed/);
  assert.match(server, /admin_stats_bas_error_answers/);
  assert.match(server, /admin_stats_bas_error_answer_students/);
  assert.match(server, /admin_stats_bas_grammar_question_detail/);
  assert.match(server, /p_item_ids: \[input\.itemId\]/);
  assert.match(server, /p_include_specialty: false/);
  assert.doesNotMatch(server, /from\("attempts"\)|from\("attempt_answers"\)/);
});

test("Phase 3 pages stay Admin-only and use the confirmed detail routes", () => {
  for (const page of [
    "app/teacher/sets/[setId]/statistics/page.tsx",
    "app/teacher/sets/[setId]/statistics/questions/[questionIdentity]/page.tsx"
  ]) {
    const source = read(page);
    assert.match(source, /<AdminOnly>/);
    assert.match(source, /<\/AdminOnly>/);
  }

  const setPage = read("app/teacher/sets/[setId]/statistics/page.tsx");
  assert.match(setPage, /BasSetStatisticsView/);
  assert.match(setPage, /back/);
  assert.match(setPage, /search/);
  assert.match(setPage, /pages/);

  const questionPage = read(
    "app/teacher/sets/[setId]/statistics/questions/[questionIdentity]/page.tsx"
  );
  assert.match(questionPage, /parseBasQuestionContext/);
  assert.match(questionPage, /BasQuestionStatisticsView/);
  assert.match(questionPage, /统计口径缺失/);
  assert.doesNotMatch(questionPage, /context \?\? "set"/);
});

test("Phase 3 set detail shows every question and links with the set context", () => {
  const view = read("components/admin/statistics/BasSetStatisticsView.tsx");
  assert.match(view, /BasSetDetailResponse/);
  assert.match(view, /questions\.map/);
  assert.match(view, /context: "set"/);
  assert.match(view, /basQuestionStatisticsHref/);
  assert.match(view, /firstAverageElapsedSeconds/);
  assert.match(view, /firstTimedStudents/);
  assert.match(view, /缺失作答/);
  assert.match(view, /暂无首次练习记录/);
  assert.match(view, /首次身份在时间筛选之前固定/);
});

test("Phase 3 grammar ranking links to the same question route in grammar context", () => {
  const view = read("components/admin/statistics/BasGrammarCategoryView.tsx");
  assert.match(view, /basQuestionStatisticsHref/);
  assert.match(view, /context: "grammar"/);
  assert.match(view, /category/);
  assert.doesNotMatch(view, /题目详情将在后续阶段开放/);
});

test("Phase 3 question detail keeps both contexts and lazy-loads student lists", () => {
  const view = read("components/admin/statistics/BasQuestionStatisticsView.tsx");
  assert.match(view, /BasQuestionStatisticsContext/);
  assert.match(view, /context === "grammar"/);
  assert.match(view, /正式套题首次练习口径/);
  assert.match(view, /语法分类口径/);
  assert.match(view, /该切换只影响下方错误答案与学生名单/);
  assert.match(view, /selection === "all"/);
  assert.match(view, /selection === "first"/);
  assert.match(view, /加载更多（10 组）/);
  assert.match(view, /加载更多（20 名）/);
  assert.match(view, /ErrorAnswerStudentsDialog/);
  assert.match(view, /selectedGroup \?/);
  assert.match(view, /requestId/);
  assert.match(view, /AbortController/);
  assert.match(view, /setSelectedGroup\(null\)/);
  assert.match(view, /formatRatioPercent/);
  assert.match(view, /同一学生可出现在多组错误答案中/);
  assert.match(view, /unifiedStudentStatisticsHref/);
  assert.doesNotMatch(view, /admin_stats_answer_distribution/);
});

test("Phase 3 home restores range, search and loaded pages without full reloads", () => {
  const home = read("components/admin/statistics/BasStatisticsHome.tsx");
  assert.match(home, /initial\?:/);
  assert.match(home, /restorePages/);
  assert.match(home, /pageSize/);
  assert.match(home, /basStatisticsHomeHref/);
  assert.match(home, /home: \{ search, pages: page \}/);
  assert.match(home, /window\.history\.replaceState/);
  assert.match(home, /basSetStatisticsHref\(item\.itemId, navigation\)/);

  const ranking = read("lib/adminStatistics/basRanking.server.ts");
  assert.match(ranking, /pageSize\?: number/);
  assert.match(ranking, /p_page_size: input\.pageSize/);
});

test("Phase 3 SQL removes correct answers before grouping and pagination", () => {
  const sql = read("supabase/admin_statistics_phase3_set_detail_20261205.sql");
  const wrongRows = sql.indexOf("wrong_rows as (");
  const grouped = sql.indexOf("grouped as (", wrongRows);
  assert.ok(wrongRows > -1);
  assert.ok(grouped > wrongRows);
  assert.match(
    sql.slice(wrongRows, grouped),
    /sample\.is_correct = false/
  );
  assert.match(sql.slice(wrongRows, grouped), /sample\.answer_group_key is not null/);
  assert.match(sql, /count\(\*\) over \(\)\)::bigint as total_count/);
  assert.match(
    sql,
    /counted\.student_count desc,\s*counted\.answer_count desc,\s*counted\.answer_group_key asc/
  );
  assert.match(sql, /participant_count/);
  assert.match(sql, /public\.admin_statistics_students/);
  assert.match(sql, /source_kind in \('bas_formal', 'bas_grammar'\)/);
  assert.match(sql, /fact\.source_kind = 'bas_formal'/);
  assert.doesNotMatch(sql, /bas_wrongbook/);
  assert.match(sql, /grant execute on function public\.admin_stats_bas_error_answers/);
  assert.match(sql, /to service_role/);
});

test("Phase 3 question RPCs stay read-only", () => {
  const sql = read("supabase/admin_statistics_phase3_set_detail_20261205.sql");
  assert.doesNotMatch(sql, /insert into|update public\.|delete from|create table|create index|create materialized view|create trigger/i);
  assert.match(sql, /security invoker/);
  assert.match(sql, /notify pgrst, 'reload schema'/);
});
