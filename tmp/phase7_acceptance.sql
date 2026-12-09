-- ============================================================================
-- TPS Admin Statistics Phase 7 - production acceptance (READ ONLY)
--
-- Run in sections. Do not run the whole file in one request.
-- Replace nothing: the approved acceptance students are already filled in.
--
-- High-volume student: 5e5e3b8c-57e2-4b2c-b444-968d5afda235
-- RAP specialty student: c05d7082-ae31-46a0-918c-ae3de880017a
-- No-practice student: 00b200d3-9ba1-47cd-a647-14b56871052e
-- Cross-midnight Full Set student: 403ae8f8-6834-4918-837f-9663a65bd359
--
-- Application rollback must happen before running section F (DROP FUNCTION).
-- ============================================================================


-- ============================================================================
-- A. PRE-MIGRATION CHECK
-- ============================================================================

-- A1. Phase 1-6 dependencies
select 'missing:' || required.name as problem
from (values
  ('public.admin_statistics_students'),
  ('public.admin_statistics_bas_item_question_counts'),
  ('public.admin_statistics_group_attempt_completion'),
  ('public.admin_statistics_group_attempts_resolved'),
  ('public.admin_statistics_group_first_attempts'),
  ('public.admin_statistics_group_latest_attempts'),
  ('public.admin_statistics_full_set_attempts'),
  ('public.admin_statistics_full_set_first_attempts'),
  ('public.admin_statistics_full_set_first_group_attempts'),
  ('public.admin_statistics_answer_facts'),
  ('public.admin_statistics_specialty_sessions'),
  ('public.attempts'),
  ('public.attempt_answers'),
  ('public.practice_item_sources'),
  ('public.practice_item_question_map'),
  ('public.reading_attempts'),
  ('public.reading_attempt_answers'),
  ('public.reading_questions'),
  ('public.reading_ctw_slots'),
  ('public.reading_full_set_attempts'),
  ('public.reading_full_set_module_attempts'),
  ('public.reading_full_set_answers'),
  ('public.reading_logical_items'),
  ('public.reading_source_occurrences'),
  ('public.reading_materials'),
  ('public.practice_items'),
  ('public.questions')
) required(name)
where to_regclass(required.name) is null;

-- A2. The 11 Phase 7 functions must not exist before migration.
select 'unexpected existing:' || expected.signature as problem
from (values
  ('public.admin_stats_student_group_attempts(uuid)'),
  ('public.admin_stats_student_group_selected(uuid,text)'),
  ('public.admin_stats_student_full_set_attempts(uuid)'),
  ('public.admin_stats_student_full_set_selected(uuid,text)'),
  ('public.admin_stats_student_practice_summary_v2(uuid,date,date)'),
  ('public.admin_stats_student_ability_summary_v2(uuid,text,date,date)'),
  ('public.admin_stats_student_full_set_ability_v2(uuid,text,date,date)'),
  ('public.admin_stats_student_reading_category_ability_v2(uuid,text,text,text,date,date)'),
  ('public.admin_stats_student_full_set_type_ability_v2(uuid,date,date)'),
  ('public.admin_stats_student_weak_items_v2(uuid,date,date,text,integer,integer)'),
  ('public.admin_stats_student_practice_history_v2(uuid,date,date,text,integer,integer)')
) expected(signature)
where to_regprocedure(expected.signature) is not null;

-- A3. Dependency columns used by Phase 7 (must return no rows).
select 'missing column:' || required.table_name || '.' || required.column_name as problem
from (values
  ('admin_statistics_students', 'student_id'),
  ('admin_statistics_bas_item_question_counts', 'item_id'),
  ('admin_statistics_bas_item_question_counts', 'question_count'),
  ('reading_questions', 'stem'),
  ('reading_questions', 'question_category'),
  ('reading_questions', 'material_id'),
  ('reading_questions', 'module'),
  ('practice_items', 'display_number'),
  ('practice_items', 'display_title'),
  ('questions', 'prompt'),
  ('questions', 'grammar_tags_text'),
  ('reading_logical_items', 'title'),
  ('reading_logical_items', 'catalog_category'),
  ('reading_materials', 'material_type'),
  ('reading_full_set_answers', 'slot_id'),
  ('reading_full_set_answers', 'question_time_seconds'),
  ('reading_full_set_answers', 'is_correct'),
  ('reading_attempt_answers', 'answer_kind'),
  ('reading_attempt_answers', 'slot_id'),
  ('reading_ctw_slots', 'slot_id')
) required(table_name, column_name)
where not exists (
  select 1 from information_schema.columns c
  where c.table_schema = 'public'
    and c.table_name = required.table_name
    and c.column_name = required.column_name
);

-- A4. SETOF composite return types: full field order and type.
-- Both queries must return no rows.
with expected(table_name, ordinal_position, column_name, udt_name) as (values
  ('admin_statistics_group_attempts_resolved', 1, 'group_attempt_id', 'text'),
  ('admin_statistics_group_attempts_resolved', 2, 'source_kind', 'text'),
  ('admin_statistics_group_attempts_resolved', 3, 'practice_type', 'text'),
  ('admin_statistics_group_attempts_resolved', 4, 'student_id', 'uuid'),
  ('admin_statistics_group_attempts_resolved', 5, 'item_id', 'text'),
  ('admin_statistics_group_attempts_resolved', 6, 'parent_attempt_id', 'uuid'),
  ('admin_statistics_group_attempts_resolved', 7, 'module_attempt_id', 'uuid'),
  ('admin_statistics_group_attempts_resolved', 8, 'full_set_id', 'text'),
  ('admin_statistics_group_attempts_resolved', 9, 'module_number', 'int2'),
  ('admin_statistics_group_attempts_resolved', 10, 'occurrence_id', 'text'),
  ('admin_statistics_group_attempts_resolved', 11, 'started_at', 'timestamptz'),
  ('admin_statistics_group_attempts_resolved', 12, 'completed_at', 'timestamptz'),
  ('admin_statistics_group_attempts_resolved', 13, 'elapsed_seconds', 'int4'),
  ('admin_statistics_group_attempts_resolved', 14, 'elapsed_seconds_complete', 'bool'),
  ('admin_statistics_group_attempts_resolved', 15, 'expected_points', 'int4'),
  ('admin_statistics_group_attempts_resolved', 16, 'attempt_correct', 'int4'),
  ('admin_statistics_group_attempts_resolved', 17, 'attempt_total', 'int4'),
  ('admin_statistics_group_attempts_resolved', 18, 'attempt_accuracy', 'numeric'),
  ('admin_statistics_group_attempts_resolved', 19, 'attempt_total_matches', 'bool'),
  ('admin_statistics_group_attempts_resolved', 20, 'saved_score_valid', 'bool'),
  ('admin_statistics_group_attempts_resolved', 21, 'score_origin', 'text'),
  ('admin_statistics_group_attempts_resolved', 22, 'answer_rows', 'int4'),
  ('admin_statistics_group_attempts_resolved', 23, 'graded_answer_rows', 'int4'),
  ('admin_statistics_group_attempts_resolved', 24, 'correct_answer_rows', 'int4'),
  ('admin_statistics_group_attempts_resolved', 25, 'observed_answer_rows', 'int4'),
  ('admin_statistics_group_attempts_resolved', 26, 'observed_graded_rows', 'int4'),
  ('admin_statistics_group_attempts_resolved', 27, 'observed_correct_rows', 'int4'),
  ('admin_statistics_group_attempts_resolved', 28, 'is_complete', 'bool'),
  ('admin_statistics_group_attempts_resolved', 29, 'effective_correct', 'int4'),
  ('admin_statistics_group_attempts_resolved', 30, 'effective_total', 'int4'),
  ('admin_statistics_group_attempts_resolved', 31, 'effective_accuracy', 'numeric'),
  ('admin_statistics_group_attempts_resolved', 32, 'score_status', 'text'),
  ('admin_statistics_full_set_attempts', 1, 'full_set_attempt_id', 'uuid'),
  ('admin_statistics_full_set_attempts', 2, 'student_id', 'uuid'),
  ('admin_statistics_full_set_attempts', 3, 'full_set_id', 'text'),
  ('admin_statistics_full_set_attempts', 4, 'started_at', 'timestamptz'),
  ('admin_statistics_full_set_attempts', 5, 'completed_at', 'timestamptz'),
  ('admin_statistics_full_set_attempts', 6, 'submitted_module_count', 'int4'),
  ('admin_statistics_full_set_attempts', 7, 'is_complete', 'bool'),
  ('admin_statistics_full_set_attempts', 8, 'total_points', 'int4'),
  ('admin_statistics_full_set_attempts', 9, 'total_correct', 'int4'),
  ('admin_statistics_full_set_attempts', 10, 'accuracy', 'numeric'),
  ('admin_statistics_full_set_attempts', 11, 'practice_elapsed_seconds', 'int4'),
  ('admin_statistics_full_set_attempts', 12, 'practice_elapsed_complete', 'bool'),
  ('admin_statistics_full_set_attempts', 13, 'wall_clock_seconds_audit_only', 'int4'),
  ('admin_statistics_full_set_attempts', 14, 'has_module_one', 'bool'),
  ('admin_statistics_full_set_attempts', 15, 'has_module_two', 'bool'),
  ('admin_statistics_full_set_attempts', 16, 'module_one_wall_clock_seconds_audit_only', 'int4'),
  ('admin_statistics_full_set_attempts', 17, 'module_two_wall_clock_seconds_audit_only', 'int4')
),
actual as (
  select table_name, ordinal_position, column_name, udt_name
  from information_schema.columns
  where table_schema = 'public'
    and table_name in (
      'admin_statistics_group_attempts_resolved',
      'admin_statistics_full_set_attempts'
    )
)
select 'return type mismatch:' || coalesce(e.table_name, a.table_name)
  || '.' || coalesce(e.column_name, a.column_name) as problem,
  e.ordinal_position as expected_position, a.ordinal_position as actual_position,
  e.udt_name as expected_type, a.udt_name as actual_type
from expected e
full join actual a using (table_name, ordinal_position, column_name)
where e.table_name is null
   or a.table_name is null
   or e.udt_name is distinct from a.udt_name;


-- ============================================================================
-- B. POST-MIGRATION SECURITY AND CONTRACT CHECK
-- ============================================================================

-- B1. Signatures, single overload, volatility, security and grants.
-- Return NO rows.
with expected(signature, out_count, return_kind) as (values
  ('public.admin_stats_student_group_attempts(uuid)', 32, 'resolved_view'),
  ('public.admin_stats_student_group_selected(uuid,text)', 32, 'resolved_view'),
  ('public.admin_stats_student_full_set_attempts(uuid)', 17, 'full_set_view'),
  ('public.admin_stats_student_full_set_selected(uuid,text)', 17, 'full_set_view'),
  ('public.admin_stats_student_practice_summary_v2(uuid,date,date)', 8, 'table'),
  ('public.admin_stats_student_ability_summary_v2(uuid,text,date,date)', 11, 'table'),
  ('public.admin_stats_student_full_set_ability_v2(uuid,text,date,date)', 11, 'table'),
  ('public.admin_stats_student_reading_category_ability_v2(uuid,text,text,text,date,date)', 8, 'table'),
  ('public.admin_stats_student_full_set_type_ability_v2(uuid,date,date)', 6, 'table'),
  ('public.admin_stats_student_weak_items_v2(uuid,date,date,text,integer,integer)', 17, 'table'),
  ('public.admin_stats_student_practice_history_v2(uuid,date,date,text,integer,integer)', 15, 'table')
),
resolved as (
  select p.*, expected.signature, to_regprocedure(expected.signature) as func_oid,
         expected.out_count, expected.return_kind
  from expected
  left join pg_proc p on p.oid = to_regprocedure(expected.signature)
),
checked as (
  select r.*,
    (select count(*) from pg_proc x where x.proname = r.proname) as overload_count,
    (select count(*)::int
       from unnest(coalesce(r.proargmodes, '{}'::"char"[])) mode
      where mode::text = 't') as output_count,
    not exists (
      select 1
      from aclexplode(coalesce(r.proacl, acldefault('f', r.proowner))) acl
      where acl.grantee = 0 and acl.privilege_type = 'EXECUTE'
    ) as public_cannot_execute
  from resolved r
)
select signature,
  case
    when func_oid is null then 'missing'
    when overload_count <> 1 then 'overload count=' || overload_count
    when not proretset then 'not set-returning'
    when provolatile <> 's' then 'not stable'
    when prosecdef then 'security definer'
    when not coalesce(proconfig, '{}'::text[]) @> array['search_path=""']::text[] then 'search_path not empty'
    when return_kind = 'resolved_view'
      and prorettype <> 'public.admin_statistics_group_attempts_resolved'::regtype
      then 'wrong composite return type'
    when return_kind = 'full_set_view'
      and prorettype <> 'public.admin_statistics_full_set_attempts'::regtype
      then 'wrong composite return type'
    when return_kind = 'table' and output_count <> out_count
      then 'output column count=' || output_count
    when not has_function_privilege('service_role', func_oid, 'execute') then 'service_role cannot execute'
    when has_function_privilege('anon', func_oid, 'execute') then 'anon can execute'
    when has_function_privilege('authenticated', func_oid, 'execute') then 'authenticated can execute'
    when not public_cannot_execute then 'PUBLIC can execute'
  end as problem
from checked
where func_oid is null
   or overload_count <> 1
   or not proretset
   or provolatile <> 's'
   or prosecdef
   or not coalesce(proconfig, '{}'::text[]) @> array['search_path=""']::text[]
   or (return_kind = 'resolved_view' and prorettype <> 'public.admin_statistics_group_attempts_resolved'::regtype)
   or (return_kind = 'full_set_view' and prorettype <> 'public.admin_statistics_full_set_attempts'::regtype)
   or (return_kind = 'table' and output_count <> out_count)
   or not has_function_privilege('service_role', func_oid, 'execute')
   or has_function_privilege('anon', func_oid, 'execute')
   or has_function_privilege('authenticated', func_oid, 'execute')
   or not public_cannot_execute
order by signature;

-- B2. Actual result signatures for manual review (must match Phase 6 column names).
select p.proname, pg_get_function_result(p.oid) as result
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'admin_stats_student_practice_summary_v2',
    'admin_stats_student_ability_summary_v2',
    'admin_stats_student_full_set_ability_v2',
    'admin_stats_student_reading_category_ability_v2',
    'admin_stats_student_full_set_type_ability_v2',
    'admin_stats_student_weak_items_v2',
    'admin_stats_student_practice_history_v2'
  )
order by p.proname;


-- ============================================================================
-- C. FACT RECONCILIATION (run one block at a time)
-- ============================================================================
-- Each block calls every RPC once and stores both results with MATERIALIZED.
-- A nonzero diff means missing/extra/duplicate rows or a field difference.

-- C0. Sample guard: high student and RAP specialty student must not be empty.
select 'C0 sample guard' as check_name,
  (select count(*) from public.admin_statistics_group_attempts_resolved
   where student_id = '5e5e3b8c-57e2-4b2c-b444-968d5afda235') as high_groups,
  (select count(*) from public.admin_statistics_full_set_attempts
   where student_id = '5e5e3b8c-57e2-4b2c-b444-968d5afda235') as high_full_sets,
  (select count(*) from public.admin_statistics_answer_facts
   where student_id = '5e5e3b8c-57e2-4b2c-b444-968d5afda235') as high_answers,
  (select count(*) from public.admin_statistics_specialty_sessions
   where student_id = 'c05d7082-ae31-46a0-918c-ae3de880017a') as rap_specialty,
  (select count(*) from public.admin_statistics_group_attempts_resolved
   where student_id = '00b200d3-9ba1-47cd-a647-14b56871052e') as no_practice_groups;

-- C0b. The first/latest helper selects complete rows from resolved facts.
-- Verify the two Phase 1 completeness views still agree before using them.
select 'C0b completion-vs-resolved' as check_name,
  (select count(*) from public.admin_statistics_group_attempt_completion c
    join public.admin_statistics_group_attempts_resolved r using (group_attempt_id)
    where c.is_complete <> r.is_complete) as flag_mismatch,
  (select count(*) from public.admin_statistics_group_attempt_completion c
    where not exists (
      select 1 from public.admin_statistics_group_attempts_resolved r
      where r.group_attempt_id = c.group_attempt_id
    )) as completion_missing,
  (select count(*) from public.admin_statistics_group_attempts_resolved r
    where not exists (
      select 1 from public.admin_statistics_group_attempt_completion c
      where c.group_attempt_id = r.group_attempt_id
    )) as resolved_missing;

-- C1. High-volume student: resolved facts
with v1 as materialized (
  select * from public.admin_statistics_group_attempts_resolved
  where student_id = '5e5e3b8c-57e2-4b2c-b444-968d5afda235'
),
v2 as materialized (
  select * from public.admin_stats_student_group_attempts('5e5e3b8c-57e2-4b2c-b444-968d5afda235')
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'C1 resolved high' as check_name,
  (select count(*) from v1) as v1_rows,
  (select count(*) from v2) as v2_rows,
  (select count(*) from missing) as missing_rows,
  (select count(*) from extra) as extra_rows;

-- C2. High-volume student: first / latest / all
with first_v1 as materialized (
  select * from public.admin_statistics_group_first_attempts
  where student_id = '5e5e3b8c-57e2-4b2c-b444-968d5afda235'
),
first_v2 as materialized (
  select * from public.admin_stats_student_group_selected(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'first'
  )
),
first_missing as (select * from first_v1 except all select * from first_v2),
first_extra as (select * from first_v2 except all select * from first_v1),
latest_v1 as materialized (
  select * from public.admin_statistics_group_latest_attempts
  where student_id = '5e5e3b8c-57e2-4b2c-b444-968d5afda235'
),
latest_v2 as materialized (
  select * from public.admin_stats_student_group_selected(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'latest'
  )
),
latest_missing as (select * from latest_v1 except all select * from latest_v2),
latest_extra as (select * from latest_v2 except all select * from latest_v1),
all_v1 as materialized (
  select * from public.admin_statistics_group_attempts_resolved
  where student_id = '5e5e3b8c-57e2-4b2c-b444-968d5afda235'
    and is_complete
),
all_v2 as materialized (
  select * from public.admin_stats_student_group_selected(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'all'
  )
),
all_missing as (select * from all_v1 except all select * from all_v2),
all_extra as (select * from all_v2 except all select * from all_v1)
select 'C2 groups high' as check_name,
  (select count(*) from first_v1) as first_v1,
  (select count(*) from first_v2) as first_v2,
  (select count(*) from first_missing) + (select count(*) from first_extra) as first_diff,
  (select count(*) from latest_v1) as latest_v1,
  (select count(*) from latest_v2) as latest_v2,
  (select count(*) from latest_missing) + (select count(*) from latest_extra) as latest_diff,
  (select count(*) from all_v1) as all_v1,
  (select count(*) from all_v2) as all_v2,
  (select count(*) from all_missing) + (select count(*) from all_extra) as all_diff;

-- C3. High-volume student: Full Set parent / first
with parent_v1 as materialized (
  select * from public.admin_statistics_full_set_attempts
  where student_id = '5e5e3b8c-57e2-4b2c-b444-968d5afda235'
),
parent_v2 as materialized (
  select * from public.admin_stats_student_full_set_attempts('5e5e3b8c-57e2-4b2c-b444-968d5afda235')
),
parent_missing as (select * from parent_v1 except all select * from parent_v2),
parent_extra as (select * from parent_v2 except all select * from parent_v1),
first_v1 as materialized (
  select * from public.admin_statistics_full_set_first_attempts
  where student_id = '5e5e3b8c-57e2-4b2c-b444-968d5afda235'
),
first_v2 as materialized (
  select * from public.admin_stats_student_full_set_selected(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'first'
  )
),
first_missing as (select * from first_v1 except all select * from first_v2),
first_extra as (select * from first_v2 except all select * from first_v1)
select 'C3 full set high' as check_name,
  (select count(*) from parent_v1) as parent_v1,
  (select count(*) from parent_v2) as parent_v2,
  (select count(*) from parent_missing) + (select count(*) from parent_extra) as parent_diff,
  (select count(*) from first_v1) as first_v1,
  (select count(*) from first_v2) as first_v2,
  (select count(*) from first_missing) + (select count(*) from first_extra) as first_diff;

-- C4. RAP specialty student: resolved / first / latest / Full Set
with v1 as materialized (
  select * from public.admin_statistics_group_attempts_resolved
  where student_id = 'c05d7082-ae31-46a0-918c-ae3de880017a'
),
v2 as materialized (
  select * from public.admin_stats_student_group_attempts('c05d7082-ae31-46a0-918c-ae3de880017a')
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1),
first_v1 as materialized (
  select * from public.admin_statistics_group_first_attempts
  where student_id = 'c05d7082-ae31-46a0-918c-ae3de880017a'
),
first_v2 as materialized (
  select * from public.admin_stats_student_group_selected(
    'c05d7082-ae31-46a0-918c-ae3de880017a', 'first'
  )
),
first_missing as (select * from first_v1 except all select * from first_v2),
first_extra as (select * from first_v2 except all select * from first_v1),
latest_v1 as materialized (
  select * from public.admin_statistics_group_latest_attempts
  where student_id = 'c05d7082-ae31-46a0-918c-ae3de880017a'
),
latest_v2 as materialized (
  select * from public.admin_stats_student_group_selected(
    'c05d7082-ae31-46a0-918c-ae3de880017a', 'latest'
  )
),
latest_missing as (select * from latest_v1 except all select * from latest_v2),
latest_extra as (select * from latest_v2 except all select * from latest_v1)
select 'C4 facts RAP student' as check_name,
  (select count(*) from v1) as resolved_v1,
  (select count(*) from v2) as resolved_v2,
  (select count(*) from missing) + (select count(*) from extra) as resolved_diff,
  (select count(*) from first_v1) as first_v1,
  (select count(*) from first_v2) as first_v2,
  (select count(*) from first_missing) + (select count(*) from first_extra) as first_diff,
  (select count(*) from latest_v1) as latest_v1,
  (select count(*) from latest_v2) as latest_v2,
  (select count(*) from latest_missing) + (select count(*) from latest_extra) as latest_diff;

-- C5. No-practice student: all fact functions must be empty and equal.
with v1 as materialized (
  select * from public.admin_statistics_group_attempts_resolved
  where student_id = '00b200d3-9ba1-47cd-a647-14b56871052e'
),
v2 as materialized (
  select * from public.admin_stats_student_group_attempts('00b200d3-9ba1-47cd-a647-14b56871052e')
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1),
fs_v1 as materialized (
  select * from public.admin_statistics_full_set_attempts
  where student_id = '00b200d3-9ba1-47cd-a647-14b56871052e'
),
fs_v2 as materialized (
  select * from public.admin_stats_student_full_set_attempts('00b200d3-9ba1-47cd-a647-14b56871052e')
),
fs_missing as (select * from fs_v1 except all select * from fs_v2),
fs_extra as (select * from fs_v2 except all select * from fs_v1)
select 'C5 no-practice facts' as check_name,
  (select count(*) from v1) as resolved_v1,
  (select count(*) from v2) as resolved_v2,
  (select count(*) from missing) + (select count(*) from extra) as resolved_diff,
  (select count(*) from fs_v1) as fs_v1,
  (select count(*) from fs_v2) as fs_v2,
  (select count(*) from fs_missing) + (select count(*) from fs_extra) as fs_diff;


-- ============================================================================
-- D. V2 RPC CONTRACT RECONCILIATION
-- ============================================================================
-- Each block calls each old/new RPC exactly once via MATERIALIZED CTEs.
-- "diff" must be 0. Empty output is also checked where noted.

-- D1. Summary: high, no-practice, and cross-midnight student
with v1 as materialized (
  select * from public.admin_stats_student_practice_summary(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null
  )
),
v2 as materialized (
  select * from public.admin_stats_student_practice_summary_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D1 summary high' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_practice_summary(
    '00b200d3-9ba1-47cd-a647-14b56871052e', null, null
  )
),
v2 as materialized (
  select * from public.admin_stats_student_practice_summary_v2(
    '00b200d3-9ba1-47cd-a647-14b56871052e', null, null
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D1 summary no-practice' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_practice_summary(
    '403ae8f8-6834-4918-837f-9663a65bd359', '2026-12-02', '2026-12-02'
  )
),
v2 as materialized (
  select * from public.admin_stats_student_practice_summary_v2(
    '403ae8f8-6834-4918-837f-9663a65bd359', '2026-12-02', '2026-12-02'
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D1 summary cross-midnight' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

-- D2. Ability first/all/latest with real date boundaries
with v1 as materialized (
  select * from public.admin_stats_student_ability_summary(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'first', '2026-11-11', null
  )
),
v2 as materialized (
  select * from public.admin_stats_student_ability_summary_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'first', '2026-11-11', null
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D2 ability first boundary' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_ability_summary(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'latest', null, '2026-09-29'
  )
),
v2 as materialized (
  select * from public.admin_stats_student_ability_summary_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'latest', null, '2026-09-29'
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D2 ability latest boundary' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_ability_summary(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'all', '2026-09-29', '2026-11-11'
  )
),
v2 as materialized (
  select * from public.admin_stats_student_ability_summary_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'all', '2026-09-29', '2026-11-11'
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D2 ability all range' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

-- D3. Full Set ability first/all/latest + cross-midnight
with v1 as materialized (
  select * from public.admin_stats_student_full_set_ability(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'first', null, null
  )
),
v2 as materialized (
  select * from public.admin_stats_student_full_set_ability_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'first', null, null
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D3 full set ability first' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_full_set_ability(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'latest', null, null
  )
),
v2 as materialized (
  select * from public.admin_stats_student_full_set_ability_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'latest', null, null
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D3 full set ability latest' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_full_set_ability(
    '403ae8f8-6834-4918-837f-9663a65bd359', 'all', '2026-12-02', '2026-12-02'
  )
),
v2 as materialized (
  select * from public.admin_stats_student_full_set_ability_v2(
    '403ae8f8-6834-4918-837f-9663a65bd359', 'all', '2026-12-02', '2026-12-02'
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D3 full set ability cross-midnight' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

-- D4. Material categories CTW/RDL/RAP (first mode)
with v1 as materialized (
  select * from public.admin_stats_student_reading_category_ability(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'ctw', 'theme', 'first', null, null
  )
),
v2 as materialized (
  select * from public.admin_stats_student_reading_category_ability_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'ctw', 'theme', 'first', null, null
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D4 category CTW' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_reading_category_ability(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'rdl', 'material_type', 'first', null, null
  )
),
v2 as materialized (
  select * from public.admin_stats_student_reading_category_ability_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'rdl', 'material_type', 'first', null, null
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D4 category RDL' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_reading_category_ability(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'rap', 'theme', 'latest', null, null
  )
),
v2 as materialized (
  select * from public.admin_stats_student_reading_category_ability_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', 'rap', 'theme', 'latest', null, null
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D4 category RAP' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

-- D5. Full Set child type
with v1 as materialized (
  select * from public.admin_stats_student_full_set_type_ability(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null
  )
),
v2 as materialized (
  select * from public.admin_stats_student_full_set_type_ability_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D5 full set type high' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select sum(full_set_count) from v1) as v1_full_sets,
  (select sum(full_set_count) from v2) as v2_full_sets,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_full_set_type_ability(
    'c05d7082-ae31-46a0-918c-ae3de880017a', null, null
  )
),
v2 as materialized (
  select * from public.admin_stats_student_full_set_type_ability_v2(
    'c05d7082-ae31-46a0-918c-ae3de880017a', null, null
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D5 full set type RAP student' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select sum(full_set_count) from v1) as v1_full_sets,
  (select sum(full_set_count) from v2) as v2_full_sets,
  (select count(*) from missing) + (select count(*) from extra) as diff;

-- D6. Weak items: pages 1 and 2, plus RAP specialty filter
with v1 as materialized (
  select * from public.admin_stats_student_weak_items(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null, 'all', 1, 10
  )
),
v2 as materialized (
  select * from public.admin_stats_student_weak_items_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null, 'all', 1, 10
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D6 weak page 1' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select max(total_count) from v1) as v1_total,
  (select max(total_count) from v2) as v2_total,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_weak_items(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null, 'all', 2, 10
  )
),
v2 as materialized (
  select * from public.admin_stats_student_weak_items_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null, 'all', 2, 10
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D6 weak page 2' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select max(total_count) from v1) as v1_total,
  (select max(total_count) from v2) as v2_total,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_weak_items(
    'c05d7082-ae31-46a0-918c-ae3de880017a', null, null, 'rap_question', 1, 10
  )
),
v2 as materialized (
  select * from public.admin_stats_student_weak_items_v2(
    'c05d7082-ae31-46a0-918c-ae3de880017a', null, null, 'rap_question', 1, 10
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D6 weak RAP specialty' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select max(total_count) from v1) as v1_total,
  (select max(total_count) from v2) as v2_total,
  (select count(*) from missing) + (select count(*) from extra) as diff;

-- D7. History: page 1/2, Full Set filter, RAP specialty
with v1 as materialized (
  select * from public.admin_stats_student_practice_history(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null, 'all', 1, 10
  )
),
v2 as materialized (
  select * from public.admin_stats_student_practice_history_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null, 'all', 1, 10
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D7 history page 1' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select max(total_count) from v1) as v1_total,
  (select max(total_count) from v2) as v2_total,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_practice_history(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null, 'all', 2, 10
  )
),
v2 as materialized (
  select * from public.admin_stats_student_practice_history_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null, 'all', 2, 10
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D7 history page 2' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select max(total_count) from v1) as v1_total,
  (select max(total_count) from v2) as v2_total,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_practice_history(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null, 'full_set', 1, 10
  )
),
v2 as materialized (
  select * from public.admin_stats_student_practice_history_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null, 'full_set', 1, 10
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D7 history full set' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select max(total_count) from v1) as v1_total,
  (select max(total_count) from v2) as v2_total,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_practice_history(
    'c05d7082-ae31-46a0-918c-ae3de880017a', null, null, 'specialty', 1, 10
  )
),
v2 as materialized (
  select * from public.admin_stats_student_practice_history_v2(
    'c05d7082-ae31-46a0-918c-ae3de880017a', null, null, 'specialty', 1, 10
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D7 history RAP specialty' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select max(total_count) from v1) as v1_total,
  (select max(total_count) from v2) as v2_total,
  (select count(*) from missing) + (select count(*) from extra) as diff;

-- D7b. Explicit ordering check for page 1 (weak and history).
with v1 as materialized (
  select row_number() over () as rn, *
  from public.admin_stats_student_weak_items(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null, 'all', 1, 10
  )
),
v2 as materialized (
  select row_number() over () as rn, *
  from public.admin_stats_student_weak_items_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null, 'all', 1, 10
  )
),
v1_order as (
  select array_agg(
    unit_kind || '|' || item_id || '|' || coalesce(question_identity, '')
      || '|' || coalesce(point_identity, '') order by rn
  ) as ids from v1
),
v2_order as (
  select array_agg(
    unit_kind || '|' || item_id || '|' || coalesce(question_identity, '')
      || '|' || coalesce(point_identity, '') order by rn
  ) as ids from v2
)
select 'D7b weak order page 1' as check_name,
  (select ids from v1_order) = (select ids from v2_order) as order_equal;

with v1 as materialized (
  select row_number() over () as rn, *
  from public.admin_stats_student_practice_history(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null, 'all', 1, 10
  )
),
v2 as materialized (
  select row_number() over () as rn, *
  from public.admin_stats_student_practice_history_v2(
    '5e5e3b8c-57e2-4b2c-b444-968d5afda235', null, null, 'all', 1, 10
  )
),
v1_order as (
  select array_agg(record_id order by rn) as ids from v1
),
v2_order as (
  select array_agg(record_id order by rn) as ids from v2
)
select 'D7b history order page 1' as check_name,
  (select ids from v1_order) = (select ids from v2_order) as order_equal;

-- D7c. Cross-midnight history attribution.
with v1 as materialized (
  select * from public.admin_stats_student_practice_history(
    '403ae8f8-6834-4918-837f-9663a65bd359', '2026-12-02', '2026-12-02', 'all', 1, 10
  )
),
v2 as materialized (
  select * from public.admin_stats_student_practice_history_v2(
    '403ae8f8-6834-4918-837f-9663a65bd359', '2026-12-02', '2026-12-02', 'all', 1, 10
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D7c history cross-midnight' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

-- D8. No-practice student: summary/ability/weak/history must be empty or equal.
with v1 as materialized (
  select * from public.admin_stats_student_ability_summary(
    '00b200d3-9ba1-47cd-a647-14b56871052e', 'first', null, null
  )
),
v2 as materialized (
  select * from public.admin_stats_student_ability_summary_v2(
    '00b200d3-9ba1-47cd-a647-14b56871052e', 'first', null, null
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D8 no-practice ability' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_weak_items(
    '00b200d3-9ba1-47cd-a647-14b56871052e', null, null, 'all', 1, 10
  )
),
v2 as materialized (
  select * from public.admin_stats_student_weak_items_v2(
    '00b200d3-9ba1-47cd-a647-14b56871052e', null, null, 'all', 1, 10
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D8 no-practice weak' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;

with v1 as materialized (
  select * from public.admin_stats_student_practice_history(
    '00b200d3-9ba1-47cd-a647-14b56871052e', null, null, 'all', 1, 10
  )
),
v2 as materialized (
  select * from public.admin_stats_student_practice_history_v2(
    '00b200d3-9ba1-47cd-a647-14b56871052e', null, null, 'all', 1, 10
  )
),
missing as (select * from v1 except all select * from v2),
extra as (select * from v2 except all select * from v1)
select 'D8 no-practice history' as check_name,
  (select count(*) from v1) as v1_rows, (select count(*) from v2) as v2_rows,
  (select count(*) from missing) + (select count(*) from extra) as diff;


-- ============================================================================
-- E. PERFORMANCE COMPARISON (run one statement at a time, sequentially)
-- ============================================================================
-- E1. Bottom-layer fact functions vs old views.
-- explain (analyze, buffers)
-- select * from public.admin_stats_student_group_attempts('5e5e3b8c-57e2-4b2c-b444-968d5afda235');
-- explain (analyze, buffers)
-- select * from public.admin_statistics_group_attempts_resolved
-- where student_id = '5e5e3b8c-57e2-4b2c-b444-968d5afda235';
--
-- explain (analyze, buffers)
-- select * from public.admin_stats_student_group_selected('5e5e3b8c-57e2-4b2c-b444-968d5afda235','first');
-- explain (analyze, buffers)
-- select * from public.admin_statistics_group_first_attempts
-- where student_id = '5e5e3b8c-57e2-4b2c-b444-968d5afda235';

-- E2. Complete RPC database execution time (warm, run each once).
-- explain (analyze, buffers)
-- select * from public.admin_stats_student_practice_summary_v2('5e5e3b8c-57e2-4b2c-b444-968d5afda235',null,null);
-- explain (analyze, buffers)
-- select * from public.admin_stats_student_practice_summary('5e5e3b8c-57e2-4b2c-b444-968d5afda235',null,null);
--
-- explain (analyze, buffers)
-- select * from public.admin_stats_student_weak_items_v2('5e5e3b8c-57e2-4b2c-b444-968d5afda235',null,null,'all',1,10);
-- explain (analyze, buffers)
-- select * from public.admin_stats_student_weak_items('5e5e3b8c-57e2-4b2c-b444-968d5afda235',null,null,'all',1,10);
--
-- explain (analyze, buffers)
-- select * from public.admin_stats_student_practice_history_v2('5e5e3b8c-57e2-4b2c-b444-968d5afda235',null,null,'all',1,10);
-- explain (analyze, buffers)
-- select * from public.admin_stats_student_practice_history('5e5e3b8c-57e2-4b2c-b444-968d5afda235',null,null,'all',1,10);
--
-- explain (analyze, buffers)
-- select * from public.admin_stats_student_ability_summary_v2('5e5e3b8c-57e2-4b2c-b444-968d5afda235','first',null,null);
-- explain (analyze, buffers)
-- select * from public.admin_stats_student_ability_summary('5e5e3b8c-57e2-4b2c-b444-968d5afda235','first',null,null);
--
-- explain (analyze, buffers)
-- select * from public.admin_stats_student_full_set_type_ability_v2('5e5e3b8c-57e2-4b2c-b444-968d5afda235',null,null);
-- explain (analyze, buffers)
-- select * from public.admin_stats_student_full_set_type_ability('5e5e3b8c-57e2-4b2c-b444-968d5afda235',null,null);

-- E3. No-practice student (repeat the same old/new pairs with:
--     00b200d3-9ba1-47cd-a647-14b56871052e).
--      Keep them sequential; do not run them in parallel.

-- E4. HTTP/API timing is NOT a SQL check. After deploying the application,
--     record page cold/hot time and Server-Timing separately in the browser.
--     Do not treat the SQL EXPLAIN numbers as end-to-end page latency.


-- ============================================================================
-- F. OPTIONAL ROLLBACK (run only after the application calls are rolled back)
-- ============================================================================
-- The Phase 7 migration is additive. Roll back the application first so it
-- calls the Phase 6 RPCs again. Then, if a full database rollback is required:
--
-- drop function if exists public.admin_stats_student_practice_summary_v2(uuid,date,date);
-- drop function if exists public.admin_stats_student_ability_summary_v2(uuid,text,date,date);
-- drop function if exists public.admin_stats_student_full_set_ability_v2(uuid,text,date,date);
-- drop function if exists public.admin_stats_student_reading_category_ability_v2(uuid,text,text,text,date,date);
-- drop function if exists public.admin_stats_student_full_set_type_ability_v2(uuid,date,date);
-- drop function if exists public.admin_stats_student_weak_items_v2(uuid,date,date,text,integer,integer);
-- drop function if exists public.admin_stats_student_practice_history_v2(uuid,date,date,text,integer,integer);
-- drop function if exists public.admin_stats_student_group_selected(uuid,text);
-- drop function if exists public.admin_stats_student_group_attempts(uuid);
-- drop function if exists public.admin_stats_student_full_set_selected(uuid,text);
-- drop function if exists public.admin_stats_student_full_set_attempts(uuid);
