const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { PGlite } = require("@electric-sql/pglite");

const ROOT = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const phase1 = read("supabase/admin_statistics_phase1_20261129.sql");
const phase1Fix = read("supabase/admin_statistics_phase1_performance_fix_20261129.sql");
const phase1Final = read("supabase/admin_statistics_phase1_final_optimization_20261129.sql");
const phase6 = read("supabase/admin_statistics_phase6_student_20261208.sql");
const phase7 = read("supabase/admin_statistics_phase7_performance_20261209.sql");

// Reuse the verified Phase 1 fixture schema (everything before its seed rows).
const phase1Test = read("tests/adminStatisticsPhase1.test.js");
const fixtureStart = phase1Test.indexOf("const fixtureSql = `") + "const fixtureSql = `".length;
const fixtureEnd = phase1Test.indexOf("  insert into public.profiles", fixtureStart);
const schemaPart = phase1Test.slice(fixtureStart, fixtureEnd);

const S1 = "10000000-0000-4000-8000-000000000011";
const S2 = "10000000-0000-4000-8000-000000000012";
const S_ONE_SOURCE = "10000000-0000-4000-8000-000000000013";
const HIDDEN = "10000000-0000-4000-8000-000000000021";
const ADMIN = "10000000-0000-4000-8000-000000000001";

const BAS_ITEM = "aaaaaaaa-0000-4000-8000-000000000001";
const BAS_SRC = "bbbbbbbb-0000-4000-8000-000000000001";
const BAS_A1 = "30000000-0000-4000-8000-000000000001";
const BAS_A2 = "30000000-0000-4000-8000-000000000002";
const BAS_A3 = "30000000-0000-4000-8000-000000000003";
const BAS_A4 = "30000000-0000-4000-8000-000000000004";
const BAS_SRC2 = "bbbbbbbb-0000-4000-8000-000000000002";
const CTW_ITEM = "reading-ctw-1";
const CTW_A1 = "40000000-0000-4000-8000-000000000001";
const CTW_A2 = "40000000-0000-4000-8000-000000000002";
const FS_ITEM = "reading-ctw-fs";
const FS_OCC = "occ-fs-1";
const FS_A1 = "50000000-0000-4000-8000-000000000001";
const FS_M1 = "51000000-0000-4000-8000-000000000001";
const FS_M2 = "51000000-0000-4000-8000-000000000002";
const GRAMMAR_SESSION = "60000000-0000-4000-8000-000000000001";
const RAP_SESSION = "61000000-0000-4000-8000-000000000001";

const seed = `
insert into public.profiles (id, role, is_active, full_name, email) values
  ('${ADMIN}', 'admin', true, 'Admin', 'admin@example.test'),
  ('${S1}', 'student', true, 'Student One', 's1@example.test'),
  ('${S2}', 'student', true, 'Student Two', 's2@example.test'),
  ('${S_ONE_SOURCE}', 'student', true, 'One Source Student', 'one-source@example.test'),
  ('${HIDDEN}', 'student', false, 'Inactive Student', 'inactive@example.test');

insert into public.practice_items (item_id, task_type, display_number, display_title)
values ('${BAS_ITEM}', 'build_sentence', 'B-01', 'BAS Set One');
insert into public.practice_item_sources
  (source_id, item_id, task_type, source_set_id, source_question_id, is_canonical)
values ('${BAS_SRC}', '${BAS_ITEM}', 'build_sentence', 'set-bas-1', null, true);
insert into public.practice_item_question_map
  (source_id, source_question_id, source_question_order, logical_question_order)
values ('${BAS_SRC}', 'bq1', 1, 1), ('${BAS_SRC}', 'bq2', 2, 2),
       ('${BAS_SRC2}', 'bq3', 1, 3), ('${BAS_SRC2}', 'bq4', 2, 4),
       ('${BAS_SRC2}', 'bq5', 3, 11);
insert into public.questions (question_id, set_id, question_order, grammar_tags_text, prompt)
values ('bq1', 'set-bas-1', 1, '时态', 'Prompt one'),
       ('bq2', 'set-bas-1', 2, '时态;从句', 'Prompt two'),
       ('bq3', 'set-bas-2', 1, '时态', 'Prompt three'),
       ('bq4', 'set-bas-2', 2, '从句', 'Prompt four');
insert into public.practice_item_sources
  (source_id, item_id, task_type, source_set_id, source_question_id, is_canonical)
values ('${BAS_SRC2}', '${BAS_ITEM}', 'build_sentence', 'set-bas-2', null, false);
insert into public.attempts
  (attempt_id, student_id, set_id, correct_count, total_questions, time_spent_seconds, started_at, submitted_at)
values ('${BAS_A1}', '${S1}', 'set-bas-1', 1, 2, 100,
        '2026-01-10T01:00:00Z', '2026-01-10T01:01:40Z');
insert into public.attempt_answers
  (attempt_answer_id, attempt_id, question_id, student_id, set_id, question_order,
   is_correct, question_time_seconds, answered_at)
values (gen_random_uuid(), '${BAS_A1}', 'bq1', '${S1}', 'set-bas-1', 1, true, 50, '2026-01-10T01:00:50Z'),
       (gen_random_uuid(), '${BAS_A1}', 'bq2', '${S1}', 'set-bas-1', 2, false, 50, '2026-01-10T01:01:40Z');

-- Saved total is wrong (3 vs 2 expected) but the answer rows are complete.
-- This exercises the Phase 1 answer-coverage fallback for the student helper.
insert into public.attempts
  (attempt_id, student_id, set_id, correct_count, total_questions, time_spent_seconds, started_at, submitted_at)
values ('${BAS_A2}', '${S1}', 'set-bas-1', 2, 3, null,
        '2026-02-10T01:00:00Z', '2026-02-10T01:01:00Z');
insert into public.attempt_answers
  (attempt_answer_id, attempt_id, question_id, student_id, set_id, question_order,
   is_correct, question_time_seconds, answered_at)
values (gen_random_uuid(), '${BAS_A2}', 'bq1', '${S1}', 'set-bas-1', 1, true, 30, '2026-02-10T01:00:30Z'),
       (gen_random_uuid(), '${BAS_A2}', 'bq2', '${S1}', 'set-bas-1', 2, true, 30, '2026-02-10T01:01:00Z');
insert into public.attempts
  (attempt_id, student_id, set_id, correct_count, total_questions, time_spent_seconds, started_at, submitted_at)
values ('70000000-0000-4000-8000-000000000001', '${HIDDEN}', 'set-bas-1', 2, 2, 50,
        '2026-01-11T01:00:00Z', '2026-01-11T01:00:50Z');

-- S1 practices both sources of the same logical item; its theoretical count
-- must remain the union of both source mappings.
insert into public.attempts
  (attempt_id, student_id, set_id, correct_count, total_questions, time_spent_seconds, started_at, submitted_at)
values ('${BAS_A3}', '${S1}', 'set-bas-2', 4, 4, 120,
        '2026-03-10T01:00:00Z', '2026-03-10T01:02:00Z');
insert into public.attempt_answers
  (attempt_answer_id, attempt_id, question_id, student_id, set_id, question_order,
   is_correct, question_time_seconds, answered_at)
values (gen_random_uuid(), '${BAS_A3}', 'bq3', '${S1}', 'set-bas-2', 1, true, 60, '2026-03-10T01:01:00Z'),
       (gen_random_uuid(), '${BAS_A3}', 'bq4', '${S1}', 'set-bas-2', 2, true, 60, '2026-03-10T01:02:00Z');

-- This student only practiced source set-bas-1, but source set-bas-2 also
-- belongs to the same logical item. expected_points must stay 4 (orders 1-4),
-- not shrink to the 2 mappings of the practiced source.
insert into public.attempts
  (attempt_id, student_id, set_id, correct_count, total_questions, time_spent_seconds, started_at, submitted_at)
values ('${BAS_A4}', '${S_ONE_SOURCE}', 'set-bas-1', 2, 4, 90,
        '2026-01-20T01:00:00Z', '2026-01-20T01:01:30Z');
insert into public.attempt_answers
  (attempt_answer_id, attempt_id, question_id, student_id, set_id, question_order,
   is_correct, question_time_seconds, answered_at)
values (gen_random_uuid(), '${BAS_A4}', 'bq1', '${S_ONE_SOURCE}', 'set-bas-1', 1, true, 45, '2026-01-20T01:00:45Z'),
       (gen_random_uuid(), '${BAS_A4}', 'bq2', '${S_ONE_SOURCE}', 'set-bas-1', 2, false, 45, '2026-01-20T01:01:30Z');

insert into public.reading_logical_items (logical_item_id, module, scored_item_count, is_active, title, catalog_category)
values ('${CTW_ITEM}', 'ctw', 2, true, 'CTW Material', '主题甲'),
       ('${FS_ITEM}', 'ctw', 1, true, 'FS CTW', '主题甲'),
       ('rap-item', 'rap', 2, true, 'RAP Material', '生态环境');
insert into public.reading_questions
  (question_id, logical_item_id, question_order, module, question_type, question_category, stem, material_id)
values ('rq1', '${CTW_ITEM}', 1, 'ctw', 'ctw', null, 'CTW stem one', null),
       ('rq2', '${CTW_ITEM}', 2, 'ctw', 'ctw', null, 'CTW stem two', null),
       ('rq3', 'rap-item', 1, 'rap', 'rap_multiple_choice', '推断题', 'RAP stem', null);
insert into public.reading_attempts
  (attempt_id, student_id, logical_item_id, task_type, status, elapsed_seconds,
   started_at, submitted_at, total_points, correct_points)
values ('${CTW_A1}', '${S1}', '${CTW_ITEM}', 'ctw', 'submitted', 60,
        '2026-01-15T01:00:00Z', '2026-01-15T01:01:00Z', 2, 1);
insert into public.reading_attempt_answers
  (attempt_answer_id, attempt_id, logical_item_id, question_id, slot_id, answer_kind,
   student_answer, is_correct, question_time_seconds, created_at)
values (gen_random_uuid(), '${CTW_A1}', '${CTW_ITEM}', 'rq1', null, 'option', 'A', true, 30, '2026-01-15T01:00:30Z'),
       (gen_random_uuid(), '${CTW_A1}', '${CTW_ITEM}', 'rq2', null, 'option', 'B', false, 30, '2026-01-15T01:01:00Z');

-- Saved total is wrong (3 vs 2 expected) but both scored answer rows exist.
insert into public.reading_attempts
  (attempt_id, student_id, logical_item_id, task_type, status, elapsed_seconds,
   started_at, submitted_at, total_points, correct_points)
values ('${CTW_A2}', '${S1}', '${CTW_ITEM}', 'ctw', 'submitted', 70,
        '2026-02-15T01:00:00Z', '2026-02-15T01:01:10Z', 3, 2);
insert into public.reading_attempt_answers
  (attempt_answer_id, attempt_id, logical_item_id, question_id, slot_id, answer_kind,
   student_answer, is_correct, question_time_seconds, created_at)
values (gen_random_uuid(), '${CTW_A2}', '${CTW_ITEM}', 'rq1', null, 'option', 'A', true, 35, '2026-02-15T01:00:35Z'),
       (gen_random_uuid(), '${CTW_A2}', '${CTW_ITEM}', 'rq2', null, 'option', 'B', true, 35, '2026-02-15T01:01:10Z');

insert into public.reading_source_occurrences
  (occurrence_id, logical_item_id, occurrence_date, source_label, source_module)
values ('${FS_OCC}', '${FS_ITEM}', '2026-01-25', '1.25A', 'm1');
insert into public.reading_full_set_attempts
  (attempt_id, student_id, full_set_id, status, current_module, started_at, completed_at)
values ('${FS_A1}', '${S1}', '20260125A', 'completed', 2,
        '2026-01-25T04:00:00Z', '2026-01-25T05:00:00Z');
insert into public.reading_full_set_module_attempts
  (module_attempt_id, attempt_id, module_number, status, started_at, submitted_at, total_points, correct_points)
values ('${FS_M1}', '${FS_A1}', 1, 'submitted', '2026-01-25T04:00:00Z', '2026-01-25T04:20:30Z', 1, 1),
       ('${FS_M2}', '${FS_A1}', 2, 'submitted', '2026-01-25T04:21:00Z', '2026-01-25T04:30:00Z', 1, 1);
insert into public.reading_full_set_answers
  (answer_id, module_attempt_id, occurrence_id, logical_item_id, question_id, slot_id,
   answer_kind, is_correct, question_time_seconds, created_at, updated_at)
values (gen_random_uuid(), '${FS_M1}', '${FS_OCC}', '${FS_ITEM}', 'rq-fs', null,
        'option', true, 30, '2026-01-25T04:10:00Z', '2026-01-25T04:10:00Z');

-- An ungraded, unexpected child group belongs to the same first Full Set.
-- Phase 4 still counts it as an actual group (and rejects the type); it must
-- not be silently dropped by an is_complete filter.
insert into public.reading_full_set_answers
  (answer_id, module_attempt_id, occurrence_id, logical_item_id, question_id, slot_id,
   answer_kind, is_correct, question_time_seconds, created_at, updated_at)
values (gen_random_uuid(), '${FS_M1}', 'occ-fs-extra', '${FS_ITEM}', 'rq-fs-extra', null,
        'option', null, 30, '2026-01-25T04:11:00Z', '2026-01-25T04:11:00Z');

insert into public.bas_grammar_practice_sessions
  (session_id, student_id, category, status, elapsed_seconds, total_questions, correct_count,
   attempt_id, started_at, completed_at)
values ('${GRAMMAR_SESSION}', '${S1}', '时态', 'completed', 45, 2, 1, null,
        '2026-02-01T01:00:00Z', '2026-02-01T01:00:45Z');
insert into public.reading_question_category_sessions
  (session_id, student_id, question_category, status, elapsed_seconds, total_points,
   correct_points, completed_at)
values ('${RAP_SESSION}', '${S1}', '推断题', 'completed', 30, 2, 1, '2026-02-02T01:00:00Z');
insert into public.reading_question_category_session_answers
  (answer_id, session_id, logical_item_id, question_id, answer_kind, student_answer,
   is_correct, question_time_seconds, created_at)
values (gen_random_uuid(), '${RAP_SESSION}', 'rap-item', 'rq3', 'option', 'A', true, 15, '2026-02-02T00:59:45Z');
`;

let db;

test.before(async () => {
  assert.ok(
    schemaPart.includes("create table public.profiles"),
    "Phase 1 fixture schema must be present"
  );
  db = new PGlite();
  await db.exec(schemaPart);
  await db.exec(`
    alter table public.practice_items add column display_number text, add column display_title text;
    alter table public.questions add column prompt text;
    alter table public.reading_logical_items
      add column title text,
      add column catalog_category text,
      add column first_seen_date date default '2026-01-01',
      add column first_seen_source_label text default '1.1A',
      add column first_seen_source_order integer default 1;
    alter table public.reading_questions add column stem text, add column material_id text;
    create table public.reading_materials (material_id text primary key, material_type text);
    create or replace function public.admin_statistics_grammar_tags(p_value text)
    returns text[] language sql immutable as $$
      select coalesce(array_agg(distinct btrim(value)), '{}')
      from regexp_split_to_table(coalesce(p_value, ''), ';') value
      where btrim(value) <> ''
    $$;
  `);
  await db.exec(phase1);
  await db.exec(phase1Fix);
  await db.exec(phase1Final);
  await db.exec(phase6);
  await db.exec(phase7);
  await db.exec(seed);
});

test.after(async () => {
  await db.close();
});

async function diffCount(left, right) {
  const result = await db.query(`
    select count(*)::int as n from (
      (${left} except ${right}) union all (${right} except ${left})
    ) diff
  `);
  return result.rows[0].n;
}

test("student-scoped facts return exactly the Phase 1 global view rows", async () => {
  const pairs = [
    [
      "resolved",
      `select * from public.admin_stats_student_group_attempts('${S1}')`,
      `select * from public.admin_statistics_group_attempts_resolved where student_id='${S1}'`
    ],
    [
      "first",
      `select * from public.admin_stats_student_group_selected('${S1}','first')`,
      `select * from public.admin_statistics_group_first_attempts where student_id='${S1}'`
    ],
    [
      "latest",
      `select * from public.admin_stats_student_group_selected('${S1}','latest')`,
      `select * from public.admin_statistics_group_latest_attempts where student_id='${S1}'`
    ],
    [
      "all",
      `select * from public.admin_stats_student_group_selected('${S1}','all')`,
      `select * from public.admin_statistics_group_attempts_resolved where student_id='${S1}' and is_complete`
    ],
    [
      "full_set_attempts",
      `select * from public.admin_stats_student_full_set_attempts('${S1}')`,
      `select * from public.admin_statistics_full_set_attempts where student_id='${S1}'`
    ],
    [
      "full_set_first",
      `select * from public.admin_stats_student_full_set_selected('${S1}','first')`,
      `select * from public.admin_statistics_full_set_first_attempts where student_id='${S1}'`
    ],
    [
      "resolved_empty_student",
      `select * from public.admin_stats_student_group_attempts('${S2}')`,
      `select * from public.admin_statistics_group_attempts_resolved where student_id='${S2}'`
    ],
    [
      "full_set_empty_student",
      `select * from public.admin_stats_student_full_set_attempts('${S2}')`,
      `select * from public.admin_statistics_full_set_attempts where student_id='${S2}'`
    ],
    [
      "resolved_one_source_student",
      `select * from public.admin_stats_student_group_attempts('${S_ONE_SOURCE}')`,
      `select * from public.admin_statistics_group_attempts_resolved where student_id='${S_ONE_SOURCE}'`
    ],
    [
      "first_one_source_student",
      `select * from public.admin_stats_student_group_selected('${S_ONE_SOURCE}','first')`,
      `select * from public.admin_statistics_group_first_attempts where student_id='${S_ONE_SOURCE}'`
    ],
    [
      "latest_one_source_student",
      `select * from public.admin_stats_student_group_selected('${S_ONE_SOURCE}','latest')`,
      `select * from public.admin_statistics_group_latest_attempts where student_id='${S_ONE_SOURCE}'`
    ],
    [
      "resolved_inactive_student",
      `select * from public.admin_stats_student_group_attempts('${HIDDEN}')`,
      `select * from public.admin_statistics_group_attempts_resolved where student_id='${HIDDEN}'`
    ]
  ];

  for (const [label, left, right] of pairs) {
    assert.equal(await diffCount(left, right), 0, label);
  }

  const oneSource = await db.query(`
    select expected_points, saved_score_valid, is_complete, effective_total
    from public.admin_stats_student_group_attempts('${S_ONE_SOURCE}')
    where source_kind = 'bas_formal'
  `);
  assert.equal(oneSource.rows.length, 1);
  assert.equal(oneSource.rows[0].expected_points, 4);
  assert.equal(oneSource.rows[0].saved_score_valid, true);
  assert.equal(oneSource.rows[0].is_complete, true);
  assert.equal(oneSource.rows[0].effective_total, 4);
});

test("v2 RPCs preserve the Phase 6 contracts and date/identity ordering", async () => {
  const pairs = [
    [
      "summary",
      `select * from public.admin_stats_student_practice_summary('${S1}',null,null)`,
      `select * from public.admin_stats_student_practice_summary_v2('${S1}',null,null)`
    ],
    [
      "summary_empty",
      `select * from public.admin_stats_student_practice_summary('${S2}',null,null)`,
      `select * from public.admin_stats_student_practice_summary_v2('${S2}',null,null)`
    ],
    [
      "ability_first",
      `select * from public.admin_stats_student_ability_summary('${S1}','first',null,null)`,
      `select * from public.admin_stats_student_ability_summary_v2('${S1}','first',null,null)`
    ],
    [
      "ability_first_february",
      `select * from public.admin_stats_student_ability_summary('${S1}','first','2026-02-01','2026-02-28')`,
      `select * from public.admin_stats_student_ability_summary_v2('${S1}','first','2026-02-01','2026-02-28')`
    ],
    [
      "summary_one_source",
      `select * from public.admin_stats_student_practice_summary('${S_ONE_SOURCE}',null,null)`,
      `select * from public.admin_stats_student_practice_summary_v2('${S_ONE_SOURCE}',null,null)`
    ],
    [
      "ability_first_one_source",
      `select * from public.admin_stats_student_ability_summary('${S_ONE_SOURCE}','first',null,null)`,
      `select * from public.admin_stats_student_ability_summary_v2('${S_ONE_SOURCE}','first',null,null)`
    ],
    [
      "ability_latest_one_source",
      `select * from public.admin_stats_student_ability_summary('${S_ONE_SOURCE}','latest',null,null)`,
      `select * from public.admin_stats_student_ability_summary_v2('${S_ONE_SOURCE}','latest',null,null)`
    ],
    [
      "ability_latest",
      `select * from public.admin_stats_student_ability_summary('${S1}','latest',null,null)`,
      `select * from public.admin_stats_student_ability_summary_v2('${S1}','latest',null,null)`
    ],
    [
      "ability_all",
      `select * from public.admin_stats_student_ability_summary('${S1}','all',null,null)`,
      `select * from public.admin_stats_student_ability_summary_v2('${S1}','all',null,null)`
    ],
    [
      "full_set_ability_first",
      `select * from public.admin_stats_student_full_set_ability('${S1}','first',null,null)`,
      `select * from public.admin_stats_student_full_set_ability_v2('${S1}','first',null,null)`
    ],
    [
      "full_set_ability_latest",
      `select * from public.admin_stats_student_full_set_ability('${S1}','latest',null,null)`,
      `select * from public.admin_stats_student_full_set_ability_v2('${S1}','latest',null,null)`
    ],
    [
      "category_ctw",
      `select * from public.admin_stats_student_reading_category_ability('${S1}','ctw','theme','first',null,null)`,
      `select * from public.admin_stats_student_reading_category_ability_v2('${S1}','ctw','theme','first',null,null)`
    ],
    [
      "category_rdl",
      `select * from public.admin_stats_student_reading_category_ability('${S1}','rdl','material_type','all',null,null)`,
      `select * from public.admin_stats_student_reading_category_ability_v2('${S1}','rdl','material_type','all',null,null)`
    ],
    [
      "full_set_type",
      `select * from public.admin_stats_student_full_set_type_ability('${S1}',null,null)`,
      `select * from public.admin_stats_student_full_set_type_ability_v2('${S1}',null,null)`
    ],
    [
      "weak_all",
      `select * from public.admin_stats_student_weak_items('${S1}',null,null,'all',1,10)`,
      `select * from public.admin_stats_student_weak_items_v2('${S1}',null,null,'all',1,10)`
    ],
    [
      "weak_bas",
      `select * from public.admin_stats_student_weak_items('${S1}',null,null,'bas',1,10)`,
      `select * from public.admin_stats_student_weak_items_v2('${S1}',null,null,'bas',1,10)`
    ],
    [
      "history_all",
      `select * from public.admin_stats_student_practice_history('${S1}',null,null,'all',1,10)`,
      `select * from public.admin_stats_student_practice_history_v2('${S1}',null,null,'all',1,10)`
    ],
    [
      "history_specialty",
      `select * from public.admin_stats_student_practice_history('${S1}',null,null,'specialty',1,10)`,
      `select * from public.admin_stats_student_practice_history_v2('${S1}',null,null,'specialty',1,10)`
    ]
  ];

  for (const [label, legacy, next] of pairs) {
    assert.equal(await diffCount(legacy, next), 0, label);
  }

  // The first Full Set has one expected CTW child group and one extra
  // ungraded child group. Phase 4 counts the extra actual group, so the type
  // must be rejected rather than silently passing on complete rows only.
  const typeRows = await db.query(`
    select practice_type, full_set_count
    from public.admin_stats_student_full_set_type_ability_v2('${S1}', null, null)
  `);
  const ctw = typeRows.rows.find((row) => row.practice_type === "ctw");
  assert.equal(ctw.full_set_count, 0);
});

test("v2 RPCs reject invalid selections and filters without changing the contract", async () => {
  await assert.rejects(
    db.query(`select * from public.admin_stats_student_group_selected('${S1}','bogus')`),
    /INVALID_ABILITY_SELECTION/
  );
  await assert.rejects(
    db.query(`select * from public.admin_stats_student_weak_items_v2('${S1}',null,null,'bogus',1,10)`),
    /INVALID_WEAK_ITEM_FILTER/
  );
  await assert.rejects(
    db.query(`select * from public.admin_stats_student_practice_history_v2('${S1}',null,null,'bogus',1,10)`),
    /INVALID_HISTORY_FILTER/
  );
  await assert.rejects(
    db.query(`select * from public.admin_stats_student_practice_summary_v2(null,null,null)`),
    /STUDENT_ID_REQUIRED/
  );
});

test("v2 functions are stable, security invoker and service_role only", async () => {
  const names = [
    "admin_stats_student_group_attempts",
    "admin_stats_student_group_selected",
    "admin_stats_student_full_set_attempts",
    "admin_stats_student_full_set_selected",
    "admin_stats_student_practice_summary_v2",
    "admin_stats_student_ability_summary_v2",
    "admin_stats_student_full_set_ability_v2",
    "admin_stats_student_reading_category_ability_v2",
    "admin_stats_student_full_set_type_ability_v2",
    "admin_stats_student_weak_items_v2",
    "admin_stats_student_practice_history_v2"
  ];
  const result = await db.query(`
    select
      p.proname,
      p.prosecdef,
      p.provolatile,
      p.proconfig,
      has_function_privilege('service_role', p.oid, 'execute') as service_role_exec,
      has_function_privilege('authenticated', p.oid, 'execute') as authenticated_exec,
      has_function_privilege('anon', p.oid, 'execute') as anon_exec
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any($1::text[])
    order by p.proname
  `, [names]);
  assert.equal(result.rows.length, names.length);
  for (const row of result.rows) {
    assert.equal(row.prosecdef, false, row.proname);
    assert.equal(row.provolatile, "s", row.proname);
    assert.ok(
      (row.proconfig ?? []).includes('search_path=""'),
      row.proname
    );
    assert.equal(row.service_role_exec, true, row.proname);
    assert.equal(row.authenticated_exec, false, row.proname);
    assert.equal(row.anon_exec, false, row.proname);
  }
});

test("Phase 7 migration is additive and does not replace Phase 6 RPCs", () => {
  assert.equal(
    fs.existsSync(path.join(ROOT, "supabase/admin_statistics_phase7_performance_20261209.sql")),
    true
  );
  assert.match(phase7, /^begin;/m);
  assert.match(phase7, /^commit;/m);
  assert.match(phase7, /TPS_ADMIN_STATS_PHASE7_REQUIRED_OBJECT_MISSING/);
  assert.match(phase7, /TPS_ADMIN_STATS_PHASE7_REQUIRED_COLUMN_MISSING/);
  assert.match(phase7, /language plpgsql\nstable\nsecurity invoker\nset search_path = ''/);
  assert.match(phase7, /to service_role/);
  assert.match(phase7, /revoke all on function/);
  assert.doesNotMatch(phase7, /^\s*create table\b/im);
  assert.doesNotMatch(phase7, /^\s*create materialized view\b/im);
  assert.doesNotMatch(phase7, /^\s*create trigger\b/im);
  assert.doesNotMatch(phase7, /^\s*create index\b/im);
  assert.doesNotMatch(phase7, /^\s*insert into\b/im);
  assert.doesNotMatch(phase7, /^\s*update\b/im);
  assert.doesNotMatch(phase7, /^\s*delete from\b/im);
  assert.doesNotMatch(phase7, /^\s*alter table\b/im);
  assert.doesNotMatch(phase7, /security definer/i);
  assert.doesNotMatch(
    phase7,
    /create or replace function public\.admin_stats_student_(practice_summary|ability_summary|full_set_ability|reading_category_ability|full_set_type_ability|weak_items|practice_history)\(/
  );
});
