-- TPS Admin Statistics Phase 1 - performance fix (incremental)
--
-- Apply ON TOP OF the already-installed
-- supabase/admin_statistics_phase1_20261129.sql migration.
--
-- Root cause addressed:
--   * admin_statistics_group_attempts_resolved evaluated a correlated LATERAL
--     answer fallback for every non-normal row and could repeatedly expand the
--     five-branch admin_statistics_answer_facts view.
--   * first/latest selected DISTINCT ON over fully resolved rows, so scores and
--     fallback coverage were computed for all history before first/latest.
--
-- This migration:
--   * resolves normal saved scores directly;
--   * isolates fallback to a set-based coverage scan for BAS/Reading rows whose
--     saved score is not reliable;
--   * never uses answer standardization for score fallback;
--   * computes Full Set child scores from the existing set-based group view;
--   * adds a lightweight completion view and makes first/latest select identity
--     first, then join the resolved score rows.
--
-- It does not change statistical rules, historical scores, RLS, or practice
-- submission paths.

begin;

do $guard$
begin
  if to_regclass('public.admin_statistics_group_attempts') is null
     or to_regclass('public.admin_statistics_group_attempts_resolved') is null
     or to_regclass('public.admin_statistics_group_first_attempts') is null
     or to_regclass('public.admin_statistics_group_latest_attempts') is null
     or to_regclass('public.admin_statistics_answer_facts') is null
     or to_regclass('public.attempt_answers') is null
     or to_regclass('public.reading_attempt_answers') is null
     or to_regclass('public.practice_item_sources') is null
     or to_regclass('public.practice_item_question_map') is null then
    raise exception 'TPS_ADMIN_STATS_PHASE1_PERFORMANCE_FIX_REQUIRED_OBJECT_MISSING';
  end if;
end;
$guard$;

-- ---------------------------------------------------------------------------
-- 1. Lightweight completion view
-- ---------------------------------------------------------------------------
-- is_complete is determined without resolving effective scores. For BAS and
-- Reading rows whose saved total does not match the expected point count, a
-- set-based raw-answer coverage scan is used. No answer normalization runs here.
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
    saved_score_valid
  from public.admin_statistics_group_attempts
),
needs_coverage as materialized (
  select group_attempt_id, source_kind, expected_points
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
      needs.expected_points > 0
      and grouped.answer_rows = needs.expected_points
      and grouped.identity_rows = grouped.answer_rows
      and grouped.distinct_points = needs.expected_points
      and grouped.graded_rows = grouped.answer_rows
      and grouped.ungraded_rows = 0
    ) as answer_complete
  from (
    select
      coverage_row.group_attempt_id,
      sum(coverage_row.answer_rows)::integer as answer_rows,
      sum(coverage_row.identity_rows)::integer as identity_rows,
      sum(coverage_row.distinct_points)::integer as distinct_points,
      sum(coverage_row.graded_rows)::integer as graded_rows,
      sum(coverage_row.correct_rows)::integer as correct_rows,
      sum(coverage_row.ungraded_rows)::integer as ungraded_rows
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
      join needs_coverage invalid
        on invalid.source_kind = 'bas_formal'
       and invalid.group_attempt_id = 'bas:' || answer.attempt_id::text
      left join lateral (
        select source.source_id
        from public.practice_item_sources source
        where source.task_type = 'build_sentence'
          and source.source_set_id = answer.set_id::text
        order by source.is_canonical desc nulls last, source.source_id
        limit 1
      ) source on true
      left join public.practice_item_question_map mapping
        on mapping.source_id = source.source_id
       and mapping.source_question_id = answer.question_id::text
      where exists (select 1 from needs_coverage)
      group by answer.attempt_id

      union all

      select
        'reading:' || answer.attempt_id::text as group_attempt_id,
        count(*)::integer as answer_rows,
        count(*)::integer as identity_rows,
        count(distinct answer.question_id || '|' || coalesce(answer.slot_id, ''))::integer
          as distinct_points,
        count(*) filter (where answer.is_correct is not null)::integer as graded_rows,
        count(*) filter (where answer.is_correct)::integer as correct_rows,
        count(*) filter (where answer.is_correct is null)::integer as ungraded_rows
      from public.reading_attempt_answers answer
      join needs_coverage invalid
        on invalid.source_kind = 'reading_independent'
       and invalid.group_attempt_id = 'reading:' || answer.attempt_id::text
      where exists (select 1 from needs_coverage)
      group by answer.attempt_id
    ) coverage_row
    group by coverage_row.group_attempt_id
  ) grouped
  join needs_coverage needs on needs.group_attempt_id = grouped.group_attempt_id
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

-- ---------------------------------------------------------------------------
-- 2. Resolved scores: normal saved score first, isolated fallback second
-- ---------------------------------------------------------------------------
create or replace view public.admin_statistics_group_attempts_resolved
with (security_invoker = true)
as
with
base as materialized (
  select *
  from public.admin_statistics_group_attempts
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
      coverage_row.group_attempt_id,
      sum(coverage_row.answer_rows)::integer as answer_rows,
      sum(coverage_row.identity_rows)::integer as identity_rows,
      sum(coverage_row.distinct_points)::integer as distinct_points,
      sum(coverage_row.graded_rows)::integer as graded_rows,
      sum(coverage_row.correct_rows)::integer as correct_rows,
      sum(coverage_row.ungraded_rows)::integer as ungraded_rows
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
      join invalid_normal invalid
        on invalid.source_kind = 'bas_formal'
       and invalid.group_attempt_id = 'bas:' || answer.attempt_id::text
      left join lateral (
        select source.source_id
        from public.practice_item_sources source
        where source.task_type = 'build_sentence'
          and source.source_set_id = answer.set_id::text
        order by source.is_canonical desc nulls last, source.source_id
        limit 1
      ) source on true
      left join public.practice_item_question_map mapping
        on mapping.source_id = source.source_id
       and mapping.source_question_id = answer.question_id::text
      where exists (select 1 from invalid_normal)
      group by answer.attempt_id

      union all

      select
        'reading:' || answer.attempt_id::text as group_attempt_id,
        count(*)::integer as answer_rows,
        count(*)::integer as identity_rows,
        count(distinct answer.question_id || '|' || coalesce(answer.slot_id, ''))::integer
          as distinct_points,
        count(*) filter (where answer.is_correct is not null)::integer as graded_rows,
        count(*) filter (where answer.is_correct)::integer as correct_rows,
        count(*) filter (where answer.is_correct is null)::integer as ungraded_rows
      from public.reading_attempt_answers answer
      join invalid_normal invalid
        on invalid.source_kind = 'reading_independent'
       and invalid.group_attempt_id = 'reading:' || answer.attempt_id::text
      where exists (select 1 from invalid_normal)
      group by answer.attempt_id
    ) coverage_row
    group by coverage_row.group_attempt_id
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
-- 3. Identity-first first/latest selection
-- ---------------------------------------------------------------------------
-- Only after first/latest identity is fixed do we join the resolved score rows.
create or replace view public.admin_statistics_group_first_attempts
with (security_invoker = true)
as
with first_ids as materialized (
  select distinct on (student_id, item_id, practice_type)
    group_attempt_id
  from public.admin_statistics_group_attempt_completion
  where is_complete
  order by
    student_id,
    item_id,
    practice_type,
    completed_at asc nulls last,
    group_attempt_id asc
)
select resolved.*
from public.admin_statistics_group_attempts_resolved resolved
join first_ids using (group_attempt_id);

create or replace view public.admin_statistics_group_latest_attempts
with (security_invoker = true)
as
with latest_ids as materialized (
  select distinct on (student_id, item_id, practice_type)
    group_attempt_id
  from public.admin_statistics_group_attempt_completion
  where is_complete
  order by
    student_id,
    item_id,
    practice_type,
    completed_at desc nulls last,
    group_attempt_id desc
)
select resolved.*
from public.admin_statistics_group_attempts_resolved resolved
join latest_ids using (group_attempt_id);

-- ---------------------------------------------------------------------------
-- 4. Permissions
-- ---------------------------------------------------------------------------
revoke all on table public.admin_statistics_group_attempt_completion
  from public, anon, authenticated;
grant select on table public.admin_statistics_group_attempt_completion
  to service_role;

-- Re-assert existing view grants after replacement.
revoke all on table public.admin_statistics_group_attempts_resolved,
  public.admin_statistics_group_first_attempts,
  public.admin_statistics_group_latest_attempts
  from public, anon, authenticated;
grant select on table public.admin_statistics_group_attempts_resolved,
  public.admin_statistics_group_first_attempts,
  public.admin_statistics_group_latest_attempts
  to service_role;

comment on view public.admin_statistics_group_attempt_completion is
  'Lightweight complete-practice identity and completion flag; does not resolve scores or standardize answers.';
comment on view public.admin_statistics_group_attempts_resolved is
  'Saved scores first; isolated set-based coverage fallback for BAS/Reading anomalies; Full Set scores come from the set-based group fact.';
comment on view public.admin_statistics_group_first_attempts is
  'First complete GroupAttempt selected on identity/completion, then joined to resolved scores.';
comment on view public.admin_statistics_group_latest_attempts is
  'Latest complete GroupAttempt selected on identity/completion, then joined to resolved scores.';

notify pgrst, 'reload schema';

commit;
