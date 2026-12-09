-- TPS Admin Statistics Phase 1 - final performance implementation (incremental)
--
-- Apply after:
--   1. supabase/admin_statistics_phase1_20261129.sql
--   2. supabase/admin_statistics_phase1_performance_fix_20261129.sql
--
-- This migration does not rerun or modify the two applied migrations.
--
-- Implemented from production-verified candidate queries:
--   * native profiles.role comparison (no role::text);
--   * source-isolated BAS / Reading group facts;
--   * one-time BAS logical-question and Full Set child aggregation;
--   * raw attempt UUID fallback (no concatenated group_attempt_id join);
--   * identity-first first/latest selection;
--   * ascending difficulty rank (lowest first accuracy = 1);
--   * default home ranking returns only ranked items, top 10.
--
-- No materialized views, statistic tables, triggers, or new indexes.

begin;

do $guard$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.admin_statistics_students') is null
     or to_regclass('public.admin_statistics_group_attempts') is null
     or to_regclass('public.admin_statistics_group_attempts_resolved') is null
     or to_regclass('public.admin_statistics_answer_facts') is null
     or to_regclass('public.attempt_answers') is null
     or to_regclass('public.reading_attempt_answers') is null
     or to_regclass('public.practice_item_sources') is null
     or to_regclass('public.practice_item_question_map') is null then
    raise exception 'TPS_ADMIN_STATS_FINAL_PERFORMANCE_REQUIRED_OBJECT_MISSING';
  end if;
end;
$guard$;

-- ---------------------------------------------------------------------------
-- 1. Native account scope
-- ---------------------------------------------------------------------------
create or replace view public.admin_statistics_students
with (security_invoker = true)
as
select
  profile.id as student_id,
  profile.full_name,
  profile.email,
  profile.created_at
from public.profiles profile
where profile.role = 'student'
  and profile.is_active
  and not exists (
    select 1
    from public.admin_statistics_excluded_accounts excluded
    where excluded.account_id = profile.id
  );

comment on view public.admin_statistics_students is
  'Formal Admin statistics student scope using native role comparison.';

-- ---------------------------------------------------------------------------
-- 2. Optimized row-level group facts
-- ---------------------------------------------------------------------------
-- The base fact view is source-isolated and preaggregates BAS question counts
-- and Full Set child points once per scan. A source_attempt_id UUID is exposed
-- for raw-answer fallback.
create or replace view public.admin_statistics_group_attempts
with (security_invoker = true)
as
with
bas_counts as materialized (
  select
    source.item_id,
    count(distinct mapping.logical_question_order)::integer as question_count
  from public.practice_item_sources source
  join public.practice_item_question_map mapping
    on mapping.source_id = source.source_id
  where source.task_type = 'build_sentence'
    and mapping.logical_question_order between 1 and 10
  group by source.item_id
),
fullset_scope as materialized (
  select
    full_set.student_id,
    full_set.attempt_id as parent_attempt_id,
    full_set.full_set_id,
    module.module_attempt_id,
    module.module_number,
    module.started_at,
    module.submitted_at
  from public.reading_full_set_attempts full_set
  join public.admin_statistics_students scoped
    on scoped.student_id = full_set.student_id
  join public.reading_full_set_module_attempts module
    on module.attempt_id = full_set.attempt_id
   and module.status = 'submitted'
  where full_set.status = 'completed'
),
fullset_question_agg as materialized (
  select
    answer.module_attempt_id,
    answer.occurrence_id,
    answer.logical_item_id,
    answer.question_id,
    count(*)::integer as answer_rows,
    count(*) filter (where answer.is_correct is not null)::integer as graded_rows,
    count(*) filter (where answer.is_correct)::integer as correct_rows,
    count(distinct coalesce(answer.slot_id, ''))::integer as distinct_points,
    count(*) filter (where answer.is_correct is null)::integer as ungraded_rows,
    case
      when count(*) = count(*) filter (where answer.question_time_seconds is not null)
        then max(answer.question_time_seconds)::integer
      else null
    end as question_time_seconds,
    count(*) filter (where answer.question_time_seconds is not null)::integer
      as timed_rows
  from public.reading_full_set_answers answer
  join fullset_scope scope_row
    on scope_row.module_attempt_id = answer.module_attempt_id
  group by
    answer.module_attempt_id,
    answer.occurrence_id,
    answer.logical_item_id,
    answer.question_id
),
fullset_group_agg as materialized (
  select
    question.module_attempt_id,
    question.occurrence_id,
    question.logical_item_id,
    sum(question.answer_rows)::integer as answer_rows,
    sum(question.graded_rows)::integer as graded_rows,
    sum(question.correct_rows)::integer as correct_rows,
    sum(question.distinct_points)::integer as distinct_points,
    sum(question.ungraded_rows)::integer as ungraded_rows,
    count(*)::integer as question_count,
    count(*) filter (where question.question_time_seconds is not null)::integer
      as timed_question_count,
    sum(question.question_time_seconds)::integer as question_seconds
  from fullset_question_agg question
  group by question.module_attempt_id, question.occurrence_id, question.logical_item_id
)
select
  'bas:' || attempt.attempt_id::text as group_attempt_id,
  'bas_formal'::text as source_kind,
  'build_sentence'::text as practice_type,
  attempt.student_id,
  source.item_id::text as item_id,
  null::uuid as parent_attempt_id,
  null::uuid as module_attempt_id,
  null::text as full_set_id,
  null::smallint as module_number,
  null::text as occurrence_id,
  attempt.started_at,
  attempt.submitted_at as completed_at,
  attempt.time_spent_seconds as elapsed_seconds,
  attempt.time_spent_seconds is not null as elapsed_seconds_complete,
  coalesce(counts.question_count, 0) as expected_points,
  attempt.correct_count as attempt_correct,
  attempt.total_questions as attempt_total,
  case
    when attempt.total_questions > 0 and attempt.correct_count is not null
      then round(attempt.correct_count::numeric / attempt.total_questions, 6)
    else null
  end as attempt_accuracy,
  coalesce(
    attempt.submitted_at is not null
      and coalesce(counts.question_count, 0) > 0
      and attempt.total_questions = counts.question_count,
    false
  ) as attempt_total_matches,
  coalesce(
    attempt.submitted_at is not null
      and attempt.correct_count is not null
      and coalesce(counts.question_count, 0) > 0
      and attempt.total_questions = counts.question_count
      and attempt.correct_count between 0 and attempt.total_questions,
    false
  ) as saved_score_valid,
  'attempt'::text as score_origin,
  null::integer as answer_rows,
  null::integer as graded_answer_rows,
  null::integer as correct_answer_rows,
  attempt.attempt_id as source_attempt_id
from public.attempts attempt
join public.admin_statistics_students scoped
  on scoped.student_id = attempt.student_id
join public.practice_item_sources source
  on source.task_type = 'build_sentence'
 and source.source_set_id = attempt.set_id
left join bas_counts counts on counts.item_id = source.item_id
where attempt.submitted_at is not null

union all

select
  'reading:' || attempt.attempt_id::text as group_attempt_id,
  'reading_independent'::text as source_kind,
  attempt.task_type as practice_type,
  attempt.student_id,
  attempt.logical_item_id as item_id,
  null::uuid as parent_attempt_id,
  null::uuid as module_attempt_id,
  null::text as full_set_id,
  null::smallint as module_number,
  null::text as occurrence_id,
  attempt.started_at,
  attempt.submitted_at as completed_at,
  attempt.elapsed_seconds,
  attempt.elapsed_seconds is not null as elapsed_seconds_complete,
  coalesce(item.scored_item_count, 0) as expected_points,
  attempt.correct_points as attempt_correct,
  attempt.total_points as attempt_total,
  case
    when attempt.total_points > 0
      then round(attempt.correct_points::numeric / attempt.total_points, 6)
    else null
  end as attempt_accuracy,
  coalesce(
    attempt.status = 'submitted'
      and coalesce(item.scored_item_count, 0) > 0
      and attempt.total_points = item.scored_item_count,
    false
  ) as attempt_total_matches,
  coalesce(
    attempt.status = 'submitted'
      and attempt.correct_points is not null
      and coalesce(item.scored_item_count, 0) > 0
      and attempt.total_points = item.scored_item_count
      and attempt.correct_points between 0 and attempt.total_points,
    false
  ) as saved_score_valid,
  'attempt'::text as score_origin,
  null::integer as answer_rows,
  null::integer as graded_answer_rows,
  null::integer as correct_answer_rows,
  attempt.attempt_id as source_attempt_id
from public.reading_attempts attempt
join public.admin_statistics_students scoped
  on scoped.student_id = attempt.student_id
join public.reading_logical_items item
  on item.logical_item_id = attempt.logical_item_id
where attempt.status = 'submitted'
  and attempt.submitted_at is not null

union all

select
  'full_set:' || scope_row.module_attempt_id::text || ':' || answers.occurrence_id
    as group_attempt_id,
  'reading_full_set'::text as source_kind,
  item.module as practice_type,
  scope_row.student_id,
  answers.logical_item_id as item_id,
  scope_row.parent_attempt_id,
  scope_row.module_attempt_id,
  scope_row.full_set_id,
  scope_row.module_number,
  answers.occurrence_id,
  scope_row.started_at,
  scope_row.submitted_at as completed_at,
  case
    when answers.question_count > 0
      and answers.timed_question_count = answers.question_count
      and answers.answer_rows = item.scored_item_count
      then answers.question_seconds
    else null
  end as elapsed_seconds,
  (
    answers.question_count > 0
    and answers.timed_question_count = answers.question_count
    and answers.answer_rows = item.scored_item_count
  ) as elapsed_seconds_complete,
  coalesce(item.scored_item_count, 0) as expected_points,
  answers.correct_rows as attempt_correct,
  answers.answer_rows as attempt_total,
  case
    when answers.answer_rows > 0
      then round(answers.correct_rows::numeric / answers.answer_rows, 6)
    else null
  end as attempt_accuracy,
  coalesce(
    coalesce(item.scored_item_count, 0) > 0
      and answers.answer_rows = item.scored_item_count,
    false
  ) as attempt_total_matches,
  coalesce(
    coalesce(item.scored_item_count, 0) > 0
      and answers.answer_rows = item.scored_item_count
      and answers.distinct_points = answers.answer_rows
      and answers.graded_rows = answers.answer_rows
      and answers.ungraded_rows = 0,
    false
  ) as saved_score_valid,
  'scoring_points'::text as score_origin,
  answers.answer_rows,
  answers.graded_rows,
  answers.correct_rows,
  null::uuid as source_attempt_id
from fullset_group_agg answers
join fullset_scope scope_row
  on scope_row.module_attempt_id = answers.module_attempt_id
join public.reading_logical_items item
  on item.logical_item_id = answers.logical_item_id;

-- ---------------------------------------------------------------------------
-- 3. UUID-based fallback coverage
-- ---------------------------------------------------------------------------
-- Fallback is isolated from saved scores and never uses answer standardization.
-- BAS maps through the parent attempt's set_id. Reading validates the question,
-- slot, and logical-item ownership before counting a reliable answer row.
create or replace view public.admin_statistics_group_attempt_completion
with (security_invoker = true)
as
with
base as materialized (
  select
    group_attempt_id,
    source_kind,
    practice_type,
    student_id,
    item_id,
    parent_attempt_id,
    module_attempt_id,
    full_set_id,
    module_number,
    occurrence_id,
    started_at,
    completed_at,
    elapsed_seconds,
    elapsed_seconds_complete,
    expected_points,
    attempt_total_matches,
    saved_score_valid,
    source_attempt_id
  from public.admin_statistics_group_attempts
),
needs_coverage as materialized (
  select group_attempt_id, source_kind, expected_points, source_attempt_id
  from base
  where not attempt_total_matches
    and source_kind in ('bas_formal', 'reading_independent')
),
coverage as materialized (
  select
    grouped.group_attempt_id,
    grouped.answer_rows,
    grouped.identity_rows,
    grouped.distinct_points,
    grouped.graded_rows,
    grouped.correct_rows,
    grouped.ungraded_rows,
    (
      invalid.expected_points > 0
      and grouped.answer_rows = invalid.expected_points
      and grouped.identity_rows = grouped.answer_rows
      and grouped.distinct_points = invalid.expected_points
      and grouped.graded_rows = grouped.answer_rows
      and grouped.ungraded_rows = 0
    ) as answer_complete
  from (
    select
      'bas:' || answer.attempt_id::text as group_attempt_id,
      count(*)::integer as answer_rows,
      count(mapping.logical_question_order)::integer as identity_rows,
      count(distinct mapping.logical_question_order)::integer as distinct_points,
      count(*) filter (where answer.is_correct is not null)::integer as graded_rows,
      count(*) filter (where answer.is_correct)::integer as correct_rows,
      count(*) filter (where answer.is_correct is null)::integer as ungraded_rows
    from public.attempt_answers answer
    join public.attempts parent on parent.attempt_id = answer.attempt_id
    join needs_coverage invalid
      on invalid.source_kind = 'bas_formal'
     and invalid.source_attempt_id = answer.attempt_id
    left join public.practice_item_sources source
      on source.task_type = 'build_sentence'
     and source.source_set_id = parent.set_id
    left join public.practice_item_question_map mapping
      on mapping.source_id = source.source_id
     and mapping.source_question_id = answer.question_id
    where exists (
      select 1 from needs_coverage where source_kind = 'bas_formal'
    )
    group by answer.attempt_id

    union all

    select
      'reading:' || answer.attempt_id::text as group_attempt_id,
      count(*)::integer as answer_rows,
      count(*) filter (
        where answer.logical_item_id = parent.logical_item_id
          and question.question_id is not null
          and (
            answer.answer_kind <> 'ctw_slot'
            or slot.slot_id is not null
          )
      )::integer as identity_rows,
      count(distinct case
        when answer.logical_item_id = parent.logical_item_id
          and question.question_id is not null
          and (
            answer.answer_kind <> 'ctw_slot'
            or slot.slot_id is not null
          )
        then answer.question_id || '|' || coalesce(answer.slot_id, '')
      end)::integer as distinct_points,
      count(*) filter (where answer.is_correct is not null)::integer as graded_rows,
      count(*) filter (where answer.is_correct)::integer as correct_rows,
      count(*) filter (where answer.is_correct is null)::integer as ungraded_rows
    from public.reading_attempt_answers answer
    join public.reading_attempts parent on parent.attempt_id = answer.attempt_id
    join needs_coverage invalid
      on invalid.source_kind = 'reading_independent'
     and invalid.source_attempt_id = answer.attempt_id
    left join public.reading_questions question
      on question.question_id = answer.question_id
     and question.logical_item_id = answer.logical_item_id
     and question.module = parent.task_type
    left join public.reading_ctw_slots slot
      on answer.answer_kind = 'ctw_slot'
     and slot.question_id = answer.question_id
     and slot.slot_id = answer.slot_id
    where exists (
      select 1 from needs_coverage where source_kind = 'reading_independent'
    )
    group by answer.attempt_id, parent.logical_item_id, parent.task_type
  ) grouped
  join needs_coverage invalid on invalid.group_attempt_id = grouped.group_attempt_id
  where exists (select 1 from needs_coverage)
)
select
  base.group_attempt_id,
  base.source_kind,
  base.practice_type,
  base.student_id,
  base.item_id,
  base.parent_attempt_id,
  base.module_attempt_id,
  base.full_set_id,
  base.module_number,
  base.occurrence_id,
  base.started_at,
  base.completed_at,
  base.elapsed_seconds,
  base.elapsed_seconds_complete,
  base.expected_points,
  base.attempt_total_matches,
  base.saved_score_valid,
  coalesce(base.attempt_total_matches or coverage.answer_complete, false) as is_complete
from base
left join coverage using (group_attempt_id);

create or replace view public.admin_statistics_group_attempts_resolved
with (security_invoker = true)
as
with
base as materialized (
  select * from public.admin_statistics_group_attempts
),
invalid as materialized (
  select * from base where not saved_score_valid
),
invalid_normal as materialized (
  select * from invalid
  where source_kind in ('bas_formal', 'reading_independent')
),
coverage as materialized (
  select
    grouped.group_attempt_id,
    grouped.answer_rows,
    grouped.graded_rows,
    grouped.correct_rows,
    grouped.ungraded_rows,
    (
      invalid.expected_points > 0
      and grouped.answer_rows = invalid.expected_points
      and grouped.distinct_points = invalid.expected_points
      and grouped.identity_rows = grouped.answer_rows
      and grouped.graded_rows = grouped.answer_rows
      and grouped.ungraded_rows = 0
    ) as answer_complete
  from (
    select
      'bas:' || answer.attempt_id::text as group_attempt_id,
      count(*)::integer as answer_rows,
      count(mapping.logical_question_order)::integer as identity_rows,
      count(distinct mapping.logical_question_order)::integer as distinct_points,
      count(*) filter (where answer.is_correct is not null)::integer as graded_rows,
      count(*) filter (where answer.is_correct)::integer as correct_rows,
      count(*) filter (where answer.is_correct is null)::integer as ungraded_rows
    from public.attempt_answers answer
    join public.attempts parent on parent.attempt_id = answer.attempt_id
    join invalid_normal invalid
      on invalid.source_kind = 'bas_formal'
     and invalid.source_attempt_id = answer.attempt_id
    left join public.practice_item_sources source
      on source.task_type = 'build_sentence'
     and source.source_set_id = parent.set_id
    left join public.practice_item_question_map mapping
      on mapping.source_id = source.source_id
     and mapping.source_question_id = answer.question_id
    where exists (
      select 1 from invalid_normal where source_kind = 'bas_formal'
    )
    group by answer.attempt_id

    union all

    select
      'reading:' || answer.attempt_id::text as group_attempt_id,
      count(*)::integer as answer_rows,
      count(*) filter (
        where answer.logical_item_id = parent.logical_item_id
          and question.question_id is not null
          and (
            answer.answer_kind <> 'ctw_slot'
            or slot.slot_id is not null
          )
      )::integer as identity_rows,
      count(distinct case
        when answer.logical_item_id = parent.logical_item_id
          and question.question_id is not null
          and (
            answer.answer_kind <> 'ctw_slot'
            or slot.slot_id is not null
          )
        then answer.question_id || '|' || coalesce(answer.slot_id, '')
      end)::integer as distinct_points,
      count(*) filter (where answer.is_correct is not null)::integer as graded_rows,
      count(*) filter (where answer.is_correct)::integer as correct_rows,
      count(*) filter (where answer.is_correct is null)::integer as ungraded_rows
    from public.reading_attempt_answers answer
    join public.reading_attempts parent on parent.attempt_id = answer.attempt_id
    join invalid_normal invalid
      on invalid.source_kind = 'reading_independent'
     and invalid.source_attempt_id = answer.attempt_id
    left join public.reading_questions question
      on question.question_id = answer.question_id
     and question.logical_item_id = answer.logical_item_id
     and question.module = parent.task_type
    left join public.reading_ctw_slots slot
      on answer.answer_kind = 'ctw_slot'
     and slot.question_id = answer.question_id
     and slot.slot_id = answer.slot_id
    where exists (
      select 1 from invalid_normal where source_kind = 'reading_independent'
    )
    group by answer.attempt_id, parent.logical_item_id, parent.task_type
  ) grouped
  join invalid_normal invalid on invalid.group_attempt_id = grouped.group_attempt_id
  where exists (select 1 from invalid_normal)
)
select
  base.group_attempt_id,
  base.source_kind,
  base.practice_type,
  base.student_id,
  base.item_id,
  base.parent_attempt_id,
  base.module_attempt_id,
  base.full_set_id,
  base.module_number,
  base.occurrence_id,
  base.started_at,
  base.completed_at,
  base.elapsed_seconds,
  base.elapsed_seconds_complete,
  base.expected_points,
  base.attempt_correct,
  base.attempt_total,
  base.attempt_accuracy,
  base.attempt_total_matches,
  base.saved_score_valid,
  base.score_origin,
  base.answer_rows,
  base.graded_answer_rows,
  base.correct_answer_rows,
  base.answer_rows as observed_answer_rows,
  base.graded_answer_rows as observed_graded_rows,
  base.correct_answer_rows as observed_correct_rows,
  true as is_complete,
  base.attempt_correct as effective_correct,
  base.attempt_total as effective_total,
  base.attempt_accuracy as effective_accuracy,
  case
    when base.score_origin = 'scoring_points' then 'scoring_points'
    else 'saved_score'
  end as score_status
from base
where base.saved_score_valid

union all

select
  base.group_attempt_id,
  base.source_kind,
  base.practice_type,
  base.student_id,
  base.item_id,
  base.parent_attempt_id,
  base.module_attempt_id,
  base.full_set_id,
  base.module_number,
  base.occurrence_id,
  base.started_at,
  base.completed_at,
  base.elapsed_seconds,
  base.elapsed_seconds_complete,
  base.expected_points,
  base.attempt_correct,
  base.attempt_total,
  base.attempt_accuracy,
  base.attempt_total_matches,
  base.saved_score_valid,
  base.score_origin,
  coalesce(coverage.answer_rows, 0),
  coalesce(coverage.graded_rows, 0),
  coalesce(coverage.correct_rows, 0),
  coalesce(coverage.answer_rows, 0) as observed_answer_rows,
  coalesce(coverage.graded_rows, 0) as observed_graded_rows,
  coalesce(coverage.correct_rows, 0) as observed_correct_rows,
  coalesce(base.attempt_total_matches or coverage.answer_complete, false) as is_complete,
  case when coverage.answer_complete then coverage.correct_rows end as effective_correct,
  case when coverage.answer_complete then base.expected_points end as effective_total,
  case
    when coverage.answer_complete and base.expected_points > 0
      then round(coverage.correct_rows::numeric / base.expected_points, 6)
    else null
  end as effective_accuracy,
  case
    when coverage.answer_complete then 'answer_fallback'
    when coalesce(base.attempt_total_matches, false) then 'unavailable'
    else 'incomplete'
  end as score_status
from invalid_normal base
left join coverage using (group_attempt_id)

union all

select
  base.group_attempt_id,
  base.source_kind,
  base.practice_type,
  base.student_id,
  base.item_id,
  base.parent_attempt_id,
  base.module_attempt_id,
  base.full_set_id,
  base.module_number,
  base.occurrence_id,
  base.started_at,
  base.completed_at,
  base.elapsed_seconds,
  base.elapsed_seconds_complete,
  base.expected_points,
  base.attempt_correct,
  base.attempt_total,
  base.attempt_accuracy,
  base.attempt_total_matches,
  base.saved_score_valid,
  base.score_origin,
  base.answer_rows,
  base.graded_answer_rows,
  base.correct_answer_rows,
  base.answer_rows as observed_answer_rows,
  base.graded_answer_rows as observed_graded_rows,
  base.correct_answer_rows as observed_correct_rows,
  coalesce(base.attempt_total_matches, false) as is_complete,
  null::integer as effective_correct,
  null::integer as effective_total,
  null::numeric as effective_accuracy,
  case
    when coalesce(base.attempt_total_matches, false) then 'unavailable'
    else 'incomplete'
  end as score_status
from invalid base
where base.source_kind = 'reading_full_set';

-- ---------------------------------------------------------------------------
-- 4. Source-isolated activity functions
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_bas_activity(
  p_student_ids uuid[] default null,
  p_source_kinds text[] default null,
  p_from date default null,
  p_to date default null
)
returns table (
  item_id text,
  practice_type text,
  group_attempt_count bigint,
  complete_attempt_count bigint,
  participant_count bigint,
  scored_attempt_count bigint,
  all_correct bigint,
  all_total bigint,
  all_accuracy numeric,
  first_sample_students bigint,
  first_valid_students bigint,
  first_correct bigint,
  first_total bigint,
  first_accuracy numeric,
  latest_sample_students bigint,
  latest_valid_students bigint,
  latest_correct bigint,
  latest_total bigint,
  latest_accuracy numeric,
  accuracy_rank integer
)
language sql
stable
security invoker
set search_path = ''
as $$
with
scope as materialized (
  select student_id from public.admin_statistics_students
),
bas_counts as materialized (
  select source.item_id,
    count(distinct mapping.logical_question_order)::integer as question_count
  from public.practice_item_sources source
  join public.practice_item_question_map mapping
    on mapping.source_id = source.source_id
  where source.task_type = 'build_sentence'
    and mapping.logical_question_order between 1 and 10
  group by source.item_id
),
bas_groups as materialized (
  select
    'bas:' || attempt.attempt_id::text as group_attempt_id,
    attempt.student_id,
    source.item_id::text as item_id,
    attempt.attempt_id as source_attempt_id,
    attempt.submitted_at as completed_at,
    coalesce(counts.question_count, 0) as expected_points,
    attempt.correct_count as saved_correct,
    attempt.total_questions as saved_total,
    coalesce(
      attempt.total_questions = counts.question_count
      and coalesce(counts.question_count, 0) > 0,
      false
    ) as attempt_total_matches,
    coalesce(
      attempt.correct_count is not null
      and attempt.total_questions = counts.question_count
      and coalesce(counts.question_count, 0) > 0
      and attempt.correct_count between 0 and attempt.total_questions,
      false
    ) as saved_score_valid
  from public.attempts attempt
  join scope on scope.student_id = attempt.student_id
  join public.practice_item_sources source
    on source.task_type = 'build_sentence'
   and source.source_set_id = attempt.set_id
  left join bas_counts counts on counts.item_id = source.item_id
  where attempt.submitted_at is not null
    and (p_student_ids is null or attempt.student_id = any(p_student_ids))
    and (p_source_kinds is null or 'bas_formal' = any(p_source_kinds))
),
bas_invalid as materialized (
  select * from bas_groups where not saved_score_valid
),
bas_coverage as materialized (
  select
    coverage.group_attempt_id,
    coverage.answer_rows,
    coverage.correct_rows,
    (
      invalid.expected_points > 0
      and coverage.answer_rows = invalid.expected_points
      and coverage.identity_rows = coverage.answer_rows
      and coverage.distinct_points = invalid.expected_points
      and coverage.graded_rows = coverage.answer_rows
      and coverage.ungraded_rows = 0
    ) as answer_complete
  from (
    select
      'bas:' || answer.attempt_id::text as group_attempt_id,
      count(*)::integer as answer_rows,
      count(mapping.logical_question_order)::integer as identity_rows,
      count(distinct mapping.logical_question_order)::integer as distinct_points,
      count(*) filter (where answer.is_correct is not null)::integer as graded_rows,
      count(*) filter (where answer.is_correct)::integer as correct_rows,
      count(*) filter (where answer.is_correct is null)::integer as ungraded_rows
    from public.attempt_answers answer
    join public.attempts parent on parent.attempt_id = answer.attempt_id
    join bas_invalid invalid on invalid.source_attempt_id = answer.attempt_id
    left join public.practice_item_sources source
      on source.task_type = 'build_sentence'
     and source.source_set_id = parent.set_id
    left join public.practice_item_question_map mapping
      on mapping.source_id = source.source_id
     and mapping.source_question_id = answer.question_id
    where exists (select 1 from bas_invalid)
    group by answer.attempt_id
  ) coverage
  join bas_invalid invalid on invalid.group_attempt_id = coverage.group_attempt_id
  where exists (select 1 from bas_invalid)
),
bas_resolved as materialized (
  select
    group_attempt_id,
    student_id,
    item_id,
    completed_at,
    true as is_complete,
    saved_correct as effective_correct,
    saved_total as effective_total,
    case when saved_total > 0 then saved_correct::numeric / saved_total end
      as effective_accuracy
  from bas_groups
  where saved_score_valid

  union all

  select
    invalid.group_attempt_id,
    invalid.student_id,
    invalid.item_id,
    invalid.completed_at,
    coalesce(invalid.attempt_total_matches or coverage.answer_complete, false),
    case when coverage.answer_complete then coverage.correct_rows end,
    case when coverage.answer_complete then invalid.expected_points end,
    case
      when coverage.answer_complete and invalid.expected_points > 0
        then coverage.correct_rows::numeric / invalid.expected_points
      else null
    end
  from bas_invalid invalid
  left join bas_coverage coverage using (group_attempt_id)
),
all_rows as materialized (
  select * from bas_resolved
  where (p_from is null or (completed_at at time zone 'Asia/Shanghai')::date >= p_from)
    and (p_to is null or (completed_at at time zone 'Asia/Shanghai')::date <= p_to)
),
first_all as materialized (
  select distinct on (student_id, item_id)
    group_attempt_id, completed_at
  from bas_resolved
  where is_complete
  order by student_id, item_id, completed_at asc nulls last, group_attempt_id asc
),
first_ids as materialized (
  select group_attempt_id from first_all
  where (p_from is null or (completed_at at time zone 'Asia/Shanghai')::date >= p_from)
    and (p_to is null or (completed_at at time zone 'Asia/Shanghai')::date <= p_to)
),
latest_all as materialized (
  select distinct on (student_id, item_id)
    group_attempt_id, completed_at
  from bas_resolved
  where is_complete
  order by student_id, item_id, completed_at desc nulls last, group_attempt_id desc
),
latest_ids as materialized (
  select group_attempt_id from latest_all
  where (p_from is null or (completed_at at time zone 'Asia/Shanghai')::date >= p_from)
    and (p_to is null or (completed_at at time zone 'Asia/Shanghai')::date <= p_to)
),
item_scope as materialized (
  select distinct item_id from all_rows
),
all_agg as materialized (
  select
    item_id,
    count(*)::bigint as group_attempt_count,
    count(*) filter (where is_complete)::bigint as complete_attempt_count,
    count(distinct student_id) filter (where is_complete)::bigint as participant_count,
    count(*) filter (where is_complete and effective_accuracy is not null)::bigint
      as scored_attempt_count,
    coalesce(sum(effective_correct) filter (
      where is_complete and effective_accuracy is not null
    ), 0)::bigint as all_correct,
    coalesce(sum(effective_total) filter (
      where is_complete and effective_accuracy is not null
    ), 0)::bigint as all_total
  from all_rows
  group by item_id
),
first_agg as materialized (
  select
    resolved.item_id,
    count(*)::bigint as first_sample_students,
    count(*) filter (where resolved.effective_accuracy is not null)::bigint
      as first_valid_students,
    coalesce(sum(resolved.effective_correct) filter (
      where resolved.effective_accuracy is not null
    ), 0)::bigint as first_correct,
    coalesce(sum(resolved.effective_total) filter (
      where resolved.effective_accuracy is not null
    ), 0)::bigint as first_total
  from bas_resolved resolved
  join first_ids using (group_attempt_id)
  group by resolved.item_id
),
latest_agg as materialized (
  select
    resolved.item_id,
    count(*)::bigint as latest_sample_students,
    count(*) filter (where resolved.effective_accuracy is not null)::bigint
      as latest_valid_students,
    coalesce(sum(resolved.effective_correct) filter (
      where resolved.effective_accuracy is not null
    ), 0)::bigint as latest_correct,
    coalesce(sum(resolved.effective_total) filter (
      where resolved.effective_accuracy is not null
    ), 0)::bigint as latest_total
  from bas_resolved resolved
  join latest_ids using (group_attempt_id)
  group by resolved.item_id
),
combined as (
  select
    item_scope.item_id,
    'build_sentence'::text as practice_type,
    coalesce(all_agg.group_attempt_count, 0)::bigint as group_attempt_count,
    coalesce(all_agg.complete_attempt_count, 0)::bigint as complete_attempt_count,
    coalesce(all_agg.participant_count, 0)::bigint as participant_count,
    coalesce(all_agg.scored_attempt_count, 0)::bigint as scored_attempt_count,
    coalesce(all_agg.all_correct, 0)::bigint as all_correct,
    coalesce(all_agg.all_total, 0)::bigint as all_total,
    case
      when coalesce(all_agg.all_total, 0) > 0
        then round(all_agg.all_correct::numeric / all_agg.all_total, 6)
      else null
    end as all_accuracy,
    coalesce(first_agg.first_sample_students, 0)::bigint as first_sample_students,
    coalesce(first_agg.first_valid_students, 0)::bigint as first_valid_students,
    coalesce(first_agg.first_correct, 0)::bigint as first_correct,
    coalesce(first_agg.first_total, 0)::bigint as first_total,
    case
      when coalesce(first_agg.first_total, 0) > 0
        then round(first_agg.first_correct::numeric / first_agg.first_total, 6)
      else null
    end as first_accuracy,
    coalesce(latest_agg.latest_sample_students, 0)::bigint as latest_sample_students,
    coalesce(latest_agg.latest_valid_students, 0)::bigint as latest_valid_students,
    coalesce(latest_agg.latest_correct, 0)::bigint as latest_correct,
    coalesce(latest_agg.latest_total, 0)::bigint as latest_total,
    case
      when coalesce(latest_agg.latest_total, 0) > 0
        then round(latest_agg.latest_correct::numeric / latest_agg.latest_total, 6)
      else null
    end as latest_accuracy
  from item_scope
  left join all_agg using (item_id)
  left join first_agg using (item_id)
  left join latest_agg using (item_id)
),
ranked as (
  select
    combined.*,
    case
      when combined.first_valid_students >= 5
        then (
          rank() over (
            order by case
              when combined.first_valid_students >= 5 then combined.first_accuracy
            end asc nulls last
          )
        )::integer
      else null
    end as accuracy_rank
  from combined
)
select * from ranked;
$$;

revoke all on function public.admin_stats_bas_activity(uuid[], text[], date, date)
  from public, anon, authenticated;
grant execute on function public.admin_stats_bas_activity(uuid[], text[], date, date)
  to service_role;

create or replace function public.admin_stats_reading_activity(
  p_practice_type text,
  p_student_ids uuid[] default null,
  p_source_kinds text[] default null,
  p_from date default null,
  p_to date default null
)
returns table (
  item_id text,
  practice_type text,
  group_attempt_count bigint,
  complete_attempt_count bigint,
  participant_count bigint,
  scored_attempt_count bigint,
  all_correct bigint,
  all_total bigint,
  all_accuracy numeric,
  first_sample_students bigint,
  first_valid_students bigint,
  first_correct bigint,
  first_total bigint,
  first_accuracy numeric,
  latest_sample_students bigint,
  latest_valid_students bigint,
  latest_correct bigint,
  latest_total bigint,
  latest_accuracy numeric,
  accuracy_rank integer
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_practice_type not in ('ctw', 'rdl', 'rap') then
    raise exception using errcode = '22023', message = 'INVALID_READING_PRACTICE_TYPE';
  end if;

  return query
  with
  scope as materialized (
    select student_id from public.admin_statistics_students
  ),
  reading_items as materialized (
    select logical_item_id, scored_item_count
    from public.reading_logical_items
    where module = p_practice_type
  ),
  independent_groups as materialized (
    select
      'reading:' || attempt.attempt_id::text as group_attempt_id,
      'reading_independent'::text as source_kind,
      attempt.student_id,
      attempt.logical_item_id as item_id,
      attempt.attempt_id as source_attempt_id,
      attempt.submitted_at as completed_at,
      item.scored_item_count as expected_points,
      attempt.correct_points as saved_correct,
      attempt.total_points as saved_total,
      coalesce(
        attempt.status = 'submitted'
        and item.scored_item_count > 0
        and attempt.total_points = item.scored_item_count,
        false
      ) as attempt_total_matches,
      coalesce(
        attempt.status = 'submitted'
        and attempt.correct_points is not null
        and item.scored_item_count > 0
        and attempt.total_points = item.scored_item_count
        and attempt.correct_points between 0 and attempt.total_points,
        false
      ) as saved_score_valid
    from public.reading_attempts attempt
    join scope on scope.student_id = attempt.student_id
    join reading_items item on item.logical_item_id = attempt.logical_item_id
    where attempt.task_type = p_practice_type
      and attempt.status = 'submitted'
      and attempt.submitted_at is not null
      and (p_student_ids is null or attempt.student_id = any(p_student_ids))
  ),
  fullset_scope as materialized (
    select
      full_set.student_id,
      module.module_attempt_id,
      module.module_number,
      module.submitted_at
    from public.reading_full_set_attempts full_set
    join scope on scope.student_id = full_set.student_id
    join public.reading_full_set_module_attempts module
      on module.attempt_id = full_set.attempt_id
     and module.status = 'submitted'
    where full_set.status = 'completed'
      and (p_student_ids is null or full_set.student_id = any(p_student_ids))
  ),
  fullset_question_agg as materialized (
    select
      answer.module_attempt_id,
      answer.occurrence_id,
      answer.logical_item_id,
      answer.question_id,
      count(*)::integer as answer_rows,
      count(*) filter (
        where question.question_id is not null
          and (
            answer.answer_kind <> 'ctw_slot'
            or slot.slot_id is not null
          )
      )::integer as identity_rows,
      count(*) filter (where answer.is_correct is not null)::integer as graded_rows,
      count(*) filter (where answer.is_correct)::integer as correct_rows,
      count(distinct case
        when question.question_id is not null
          and (
            answer.answer_kind <> 'ctw_slot'
            or slot.slot_id is not null
          )
        then answer.question_id || '|' || coalesce(answer.slot_id, '')
      end)::integer as distinct_points,
      count(*) filter (where answer.is_correct is null)::integer as ungraded_rows
    from public.reading_full_set_answers answer
    join fullset_scope on fullset_scope.module_attempt_id = answer.module_attempt_id
    join reading_items item on item.logical_item_id = answer.logical_item_id
    left join public.reading_questions question
      on question.question_id = answer.question_id
     and question.logical_item_id = answer.logical_item_id
     and question.module = p_practice_type
    left join public.reading_ctw_slots slot
      on answer.answer_kind = 'ctw_slot'
     and slot.question_id = answer.question_id
     and slot.slot_id = answer.slot_id
    group by
      answer.module_attempt_id,
      answer.occurrence_id,
      answer.logical_item_id,
      answer.question_id
  ),
  fullset_group_agg as materialized (
    select
      question.module_attempt_id,
      question.occurrence_id,
      question.logical_item_id,
      sum(question.answer_rows)::integer as answer_rows,
      sum(question.identity_rows)::integer as identity_rows,
      sum(question.graded_rows)::integer as graded_rows,
      sum(question.correct_rows)::integer as correct_rows,
      sum(question.distinct_points)::integer as distinct_points,
      sum(question.ungraded_rows)::integer as ungraded_rows
    from fullset_question_agg question
    group by question.module_attempt_id, question.occurrence_id, question.logical_item_id
  ),
  fullset_groups as materialized (
    select
      'full_set:' || answers.module_attempt_id::text || ':' || answers.occurrence_id
        as group_attempt_id,
      'reading_full_set'::text as source_kind,
      scope_row.student_id,
      answers.logical_item_id as item_id,
      null::uuid as source_attempt_id,
      scope_row.submitted_at as completed_at,
      item.scored_item_count as expected_points,
      answers.correct_rows as saved_correct,
      answers.answer_rows as saved_total,
      coalesce(
        item.scored_item_count > 0
        and answers.answer_rows = item.scored_item_count,
        false
      ) as attempt_total_matches,
      coalesce(
        item.scored_item_count > 0
        and answers.answer_rows = item.scored_item_count
        and answers.identity_rows = answers.answer_rows
        and answers.distinct_points = answers.answer_rows
        and answers.graded_rows = answers.answer_rows
        and answers.ungraded_rows = 0,
        false
      ) as saved_score_valid
    from fullset_group_agg answers
    join fullset_scope scope_row on scope_row.module_attempt_id = answers.module_attempt_id
    join reading_items item on item.logical_item_id = answers.logical_item_id
  ),
  reading_groups as materialized (
    select * from independent_groups
    union all
    select * from fullset_groups
  ),
  invalid as materialized (
    select * from reading_groups
    where not saved_score_valid
      and source_kind = 'reading_independent'
  ),
  coverage as materialized (
    select
      grouped.group_attempt_id,
      grouped.answer_rows,
      grouped.correct_rows,
      (
        invalid.expected_points > 0
        and grouped.answer_rows = invalid.expected_points
        and grouped.identity_rows = grouped.answer_rows
        and grouped.distinct_points = invalid.expected_points
        and grouped.graded_rows = grouped.answer_rows
        and grouped.ungraded_rows = 0
      ) as answer_complete
    from (
      select
        'reading:' || answer.attempt_id::text as group_attempt_id,
        count(*)::integer as answer_rows,
        count(*) filter (
          where answer.logical_item_id = parent.logical_item_id
            and question.question_id is not null
            and (
              answer.answer_kind <> 'ctw_slot'
              or slot.slot_id is not null
            )
        )::integer as identity_rows,
        count(distinct case
          when answer.logical_item_id = parent.logical_item_id
            and question.question_id is not null
            and (
              answer.answer_kind <> 'ctw_slot'
              or slot.slot_id is not null
            )
          then answer.question_id || '|' || coalesce(answer.slot_id, '')
        end)::integer as distinct_points,
        count(*) filter (where answer.is_correct is not null)::integer as graded_rows,
        count(*) filter (where answer.is_correct)::integer as correct_rows,
        count(*) filter (where answer.is_correct is null)::integer as ungraded_rows
      from public.reading_attempt_answers answer
      join public.reading_attempts parent on parent.attempt_id = answer.attempt_id
      join invalid on invalid.source_attempt_id = answer.attempt_id
      left join public.reading_questions question
        on question.question_id = answer.question_id
       and question.logical_item_id = answer.logical_item_id
       and question.module = p_practice_type
      left join public.reading_ctw_slots slot
        on answer.answer_kind = 'ctw_slot'
       and slot.question_id = answer.question_id
       and slot.slot_id = answer.slot_id
      where exists (select 1 from invalid)
      group by answer.attempt_id, parent.logical_item_id
    ) grouped
    join invalid on invalid.group_attempt_id = grouped.group_attempt_id
    where exists (select 1 from invalid)
  ),
  reading_resolved as materialized (
    select
      group_attempt_id,
      'reading_independent'::text as source_kind,
      student_id,
      item_id,
      completed_at,
      true as is_complete,
      saved_correct as effective_correct,
      saved_total as effective_total,
      case when saved_total > 0 then saved_correct::numeric / saved_total end
        as effective_accuracy
    from reading_groups
    where saved_score_valid
      and source_kind = 'reading_independent'

    union all

    select
      invalid.group_attempt_id,
      'reading_independent'::text,
      invalid.student_id,
      invalid.item_id,
      invalid.completed_at,
      coalesce(invalid.attempt_total_matches or coverage.answer_complete, false),
      case when coverage.answer_complete then coverage.correct_rows end,
      case when coverage.answer_complete then invalid.expected_points end,
      case
        when coverage.answer_complete and invalid.expected_points > 0
          then coverage.correct_rows::numeric / invalid.expected_points
        else null
      end
    from invalid
    left join coverage using (group_attempt_id)
  ),
  fullset_resolved as materialized (
    select
      group_attempt_id,
      source_kind,
      student_id,
      item_id,
      completed_at,
      true as is_complete,
      saved_correct as effective_correct,
      saved_total as effective_total,
      case when saved_total > 0 then saved_correct::numeric / saved_total end
        as effective_accuracy
    from reading_groups
    where source_kind = 'reading_full_set' and saved_score_valid

    union all

    select
      invalid.group_attempt_id,
      invalid.source_kind,
      invalid.student_id,
      invalid.item_id,
      invalid.completed_at,
      coalesce(invalid.attempt_total_matches, false),
      null::integer,
      null::integer,
      null::numeric
    from reading_groups invalid
    where invalid.source_kind = 'reading_full_set'
      and not invalid.saved_score_valid
  ),
  resolved as materialized (
    select * from reading_resolved
    union all
    select * from fullset_resolved
  ),
  all_rows as materialized (
    select * from resolved
    where (p_from is null or (completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null or (completed_at at time zone 'Asia/Shanghai')::date <= p_to)
      and (p_source_kinds is null or source_kind = any(p_source_kinds))
  ),
  first_all as materialized (
    select distinct on (student_id, item_id)
      group_attempt_id, completed_at
    from resolved
    where is_complete
    order by student_id, item_id, completed_at asc nulls last, group_attempt_id asc
  ),
  first_ids as materialized (
    select group_attempt_id from first_all
    where (p_from is null or (completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null or (completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  latest_all as materialized (
    select distinct on (student_id, item_id)
      group_attempt_id, completed_at
    from resolved
    where is_complete
    order by student_id, item_id, completed_at desc nulls last, group_attempt_id desc
  ),
  latest_ids as materialized (
    select group_attempt_id from latest_all
    where (p_from is null or (completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null or (completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  item_scope as materialized (
    select distinct item_id from all_rows
  ),
  all_agg as materialized (
    select
      item_id,
      count(*)::bigint as group_attempt_count,
      count(*) filter (where is_complete)::bigint as complete_attempt_count,
      count(distinct student_id) filter (where is_complete)::bigint as participant_count,
      count(*) filter (where is_complete and effective_accuracy is not null)::bigint
        as scored_attempt_count,
      coalesce(sum(effective_correct) filter (
        where is_complete and effective_accuracy is not null
      ), 0)::bigint as all_correct,
      coalesce(sum(effective_total) filter (
        where is_complete and effective_accuracy is not null
      ), 0)::bigint as all_total
    from all_rows
    group by item_id
  ),
  first_agg as materialized (
    select
      resolved.item_id,
      count(*)::bigint as first_sample_students,
      count(*) filter (where resolved.effective_accuracy is not null)::bigint
        as first_valid_students,
      coalesce(sum(resolved.effective_correct) filter (
        where resolved.effective_accuracy is not null
      ), 0)::bigint as first_correct,
      coalesce(sum(resolved.effective_total) filter (
        where resolved.effective_accuracy is not null
      ), 0)::bigint as first_total
    from resolved
    join first_ids using (group_attempt_id)
    group by resolved.item_id
  ),
  latest_agg as materialized (
    select
      resolved.item_id,
      count(*)::bigint as latest_sample_students,
      count(*) filter (where resolved.effective_accuracy is not null)::bigint
        as latest_valid_students,
      coalesce(sum(resolved.effective_correct) filter (
        where resolved.effective_accuracy is not null
      ), 0)::bigint as latest_correct,
      coalesce(sum(resolved.effective_total) filter (
        where resolved.effective_accuracy is not null
      ), 0)::bigint as latest_total
    from resolved
    join latest_ids using (group_attempt_id)
    group by resolved.item_id
  ),
  combined as (
    select
      item_scope.item_id,
      p_practice_type::text as practice_type,
      coalesce(all_agg.group_attempt_count, 0)::bigint as group_attempt_count,
      coalesce(all_agg.complete_attempt_count, 0)::bigint as complete_attempt_count,
      coalesce(all_agg.participant_count, 0)::bigint as participant_count,
      coalesce(all_agg.scored_attempt_count, 0)::bigint as scored_attempt_count,
      coalesce(all_agg.all_correct, 0)::bigint as all_correct,
      coalesce(all_agg.all_total, 0)::bigint as all_total,
      case
        when coalesce(all_agg.all_total, 0) > 0
          then round(all_agg.all_correct::numeric / all_agg.all_total, 6)
        else null
      end as all_accuracy,
      coalesce(first_agg.first_sample_students, 0)::bigint as first_sample_students,
      coalesce(first_agg.first_valid_students, 0)::bigint as first_valid_students,
      coalesce(first_agg.first_correct, 0)::bigint as first_correct,
      coalesce(first_agg.first_total, 0)::bigint as first_total,
      case
        when coalesce(first_agg.first_total, 0) > 0
          then round(first_agg.first_correct::numeric / first_agg.first_total, 6)
        else null
      end as first_accuracy,
      coalesce(latest_agg.latest_sample_students, 0)::bigint as latest_sample_students,
      coalesce(latest_agg.latest_valid_students, 0)::bigint as latest_valid_students,
      coalesce(latest_agg.latest_correct, 0)::bigint as latest_correct,
      coalesce(latest_agg.latest_total, 0)::bigint as latest_total,
      case
        when coalesce(latest_agg.latest_total, 0) > 0
          then round(latest_agg.latest_correct::numeric / latest_agg.latest_total, 6)
        else null
      end as latest_accuracy
    from item_scope
    left join all_agg using (item_id)
    left join first_agg using (item_id)
    left join latest_agg using (item_id)
  ),
  ranked as (
    select
      combined.*,
      case
        when combined.first_valid_students >= 5
          then (
            rank() over (
              order by case
                when combined.first_valid_students >= 5 then combined.first_accuracy
              end asc nulls last
            )
          )::integer
        else null
      end as accuracy_rank
    from combined
  )
  select * from ranked;
end;
$$;

revoke all on function public.admin_stats_reading_activity(text, uuid[], text[], date, date)
  from public, anon, authenticated;
grant execute on function public.admin_stats_reading_activity(text, uuid[], text[], date, date)
  to service_role;

create or replace function public.admin_stats_item_universe(
  p_practice_types text[] default null
)
returns table (
  item_id text,
  practice_type text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select item.item_id::text, 'build_sentence'::text
  from public.practice_items item
  where item.task_type = 'build_sentence'
    and (
      p_practice_types is null
      or 'build_sentence' = any(p_practice_types)
    )
  union all
  select item.logical_item_id, item.module
  from public.reading_logical_items item
  where item.module in ('ctw', 'rdl', 'rap')
    and (
      p_practice_types is null
      or item.module = any(p_practice_types)
    );
$$;

revoke all on function public.admin_stats_item_universe(text[])
  from public, anon, authenticated;
grant execute on function public.admin_stats_item_universe(text[])
  to service_role;

-- ---------------------------------------------------------------------------
-- 5. Difficulty-ranked group activity RPC
-- ---------------------------------------------------------------------------
-- Lower first accuracy ranks first. The default home only returns ranked items
-- (>= 5 first valid students); item/search filters can reveal unranked items.
create or replace function public.admin_stats_group_activity(
  p_student_ids uuid[] default null,
  p_item_ids text[] default null,
  p_practice_types text[] default null,
  p_source_kinds text[] default null,
  p_from date default null,
  p_to date default null,
  p_search text default null,
  p_page integer default 1,
  p_page_size integer default 10
)
returns table (
  item_id text,
  practice_type text,
  group_attempt_count bigint,
  complete_attempt_count bigint,
  participant_count bigint,
  scored_attempt_count bigint,
  all_correct bigint,
  all_total bigint,
  all_accuracy numeric,
  first_sample_students bigint,
  first_valid_students bigint,
  first_correct bigint,
  first_total bigint,
  first_accuracy numeric,
  latest_sample_students bigint,
  latest_valid_students bigint,
  latest_correct bigint,
  latest_total bigint,
  latest_accuracy numeric,
  accuracy_rank integer,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 10), 1), 200);
  v_offset bigint := ((v_page::bigint - 1) * v_page_size);
  v_types text[];
  v_parts text[];
  v_has_filter boolean;
  v_sql text;
begin
  v_types := case
    when p_practice_types is null or cardinality(p_practice_types) = 0
      then array['build_sentence', 'ctw', 'rdl', 'rap']::text[]
    else p_practice_types
  end;

  if exists (
    select 1 from unnest(v_types) type_name
    where type_name not in ('build_sentence', 'ctw', 'rdl', 'rap')
  ) then
    raise exception using errcode = '22023', message = 'INVALID_PRACTICE_TYPE';
  end if;

  select array_agg(
    case
      when type_name = 'build_sentence'
        then 'select * from public.admin_stats_bas_activity($1,$2,$3,$4)'
      else format(
        'select * from public.admin_stats_reading_activity(%L,$1,$2,$3,$4)',
        type_name
      )
    end
    order by type_name
  )
  into v_parts
  from (select distinct unnest(v_types) as type_name) types;

  v_has_filter := p_item_ids is not null
    or (p_search is not null and btrim(p_search) <> '');

  v_sql := format($sql$
    with facts as (
      %s
    ),
    fact_filtered as (
      select facts.*
      from facts
      where ($5 is null or facts.item_id = any($5))
        and (
          $6 is null
          or btrim($6) = ''
          or facts.item_id ilike '%%' || btrim($6) || '%%'
          or facts.practice_type ilike '%%' || btrim($6) || '%%'
        )
        and ($7 or facts.accuracy_rank is not null)
    ),
    filtered as (
      select * from fact_filtered
      union all
      select
        universe.item_id,
        universe.practice_type,
        0::bigint as group_attempt_count,
        0::bigint as complete_attempt_count,
        0::bigint as participant_count,
        0::bigint as scored_attempt_count,
        0::bigint as all_correct,
        0::bigint as all_total,
        null::numeric as all_accuracy,
        0::bigint as first_sample_students,
        0::bigint as first_valid_students,
        0::bigint as first_correct,
        0::bigint as first_total,
        null::numeric as first_accuracy,
        0::bigint as latest_sample_students,
        0::bigint as latest_valid_students,
        0::bigint as latest_correct,
        0::bigint as latest_total,
        null::numeric as latest_accuracy,
        null::integer as accuracy_rank
      from public.admin_stats_item_universe($10) universe
      where $7
        and not exists (
          select 1 from facts
          where facts.item_id = universe.item_id
            and facts.practice_type = universe.practice_type
        )
        and ($5 is null or universe.item_id = any($5))
        and (
          $6 is null
          or btrim($6) = ''
          or universe.item_id ilike '%%' || btrim($6) || '%%'
          or universe.practice_type ilike '%%' || btrim($6) || '%%'
        )
    ),
    counted as (
      select filtered.*, (count(*) over ())::bigint as total_count
      from filtered
    )
    select
      counted.item_id,
      counted.practice_type,
      counted.group_attempt_count,
      counted.complete_attempt_count,
      counted.participant_count,
      counted.scored_attempt_count,
      counted.all_correct,
      counted.all_total,
      counted.all_accuracy,
      counted.first_sample_students,
      counted.first_valid_students,
      counted.first_correct,
      counted.first_total,
      counted.first_accuracy,
      counted.latest_sample_students,
      counted.latest_valid_students,
      counted.latest_correct,
      counted.latest_total,
      counted.latest_accuracy,
      counted.accuracy_rank,
      counted.total_count
    from counted
    order by
      case when counted.accuracy_rank is null then 1 else 0 end,
      counted.accuracy_rank asc,
      counted.participant_count desc,
      counted.item_id asc,
      counted.practice_type asc
    limit $8 offset $9
  $sql$, array_to_string(v_parts, ' union all '));

  return query execute v_sql using
    p_student_ids,
    p_source_kinds,
    p_from,
    p_to,
    p_item_ids,
    p_search,
    v_has_filter,
    v_page_size,
    v_offset,
    v_types;
end;
$$;

revoke all on function public.admin_stats_group_activity(
  uuid[], text[], text[], text[], date, date, text, integer, integer
) from public, anon, authenticated;
grant execute on function public.admin_stats_group_activity(
  uuid[], text[], text[], text[], date, date, text, integer, integer
) to service_role;

comment on function public.admin_stats_group_activity(
  uuid[], text[], text[], text[], date, date, text, integer, integer
) is
  'Difficulty-ranked group activity. Lower first accuracy ranks first; default home returns only ranked items, top 10; item/search filters retain global ranks.';

commit;
