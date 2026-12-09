-- TPS Admin Statistics Phase 7 - student-scoped performance RPCs
--
-- MANUAL, additive, read-only migration. Apply only after Phase 1-6 have been
-- installed. Do NOT run it automatically.
--
-- Why this migration exists
-- -------------------------
-- The Phase 1 fact views use MATERIALIZED CTEs so that a full-scope report
-- evaluates each expensive branch once. Those CTEs are also optimization
-- fences: filtering the view by student_id afterwards still computes every
-- student's BAS, Reading and Full Set facts. Phase 6 exposes one student per
-- page, but each of its RPCs paid that full-scope cost, and the page issues
-- several such RPCs in parallel. Under the 8s PostgREST statement timeout this
-- produced the observed no-practice timeouts and the RAP specialty wait.
--
-- This migration adds student-scoped fact functions that apply student_id
-- before the window/rank/aggregate work, then adds *_v2 RPCs with the exact
-- Phase 6 contracts and statistical rules. Phase 1-6 objects are not modified.
-- The old Phase 6 RPCs stay installed for a reversible rollout; the application
-- calls the v2 functions once this migration is applied.
--
-- Boundaries:
--   * PostgreSQL real-time aggregation only; no cache table, trigger,
--     materialized view, index or pre-aggregation is added here.
--   * All functions are STABLE, SECURITY INVOKER, use an empty search_path and
--     are executable only by service_role.
--   * First/latest identity is still selected over the student's FULL history
--     before the requested Beijing date range is applied.
--   * The student scope (admin_statistics_students) is preserved: inactive,
--     excluded, Admin and Teacher accounts produce no rows.
--   * No global ranking, sample, threshold, score or date rule changes.

begin;

-- ---------------------------------------------------------------------------
-- 0. Production-shape guards
-- ---------------------------------------------------------------------------
do $guard$
begin
  if to_regclass('public.admin_statistics_students') is null
     or to_regclass('public.admin_statistics_bas_item_question_counts') is null
     or to_regclass('public.admin_statistics_group_attempts_resolved') is null
     or to_regclass('public.admin_statistics_full_set_attempts') is null
     or to_regclass('public.admin_statistics_answer_facts') is null
     or to_regclass('public.admin_statistics_specialty_sessions') is null
     or to_regclass('public.attempts') is null
     or to_regclass('public.attempt_answers') is null
     or to_regclass('public.practice_item_sources') is null
     or to_regclass('public.practice_item_question_map') is null
     or to_regclass('public.reading_attempts') is null
     or to_regclass('public.reading_attempt_answers') is null
     or to_regclass('public.reading_questions') is null
     or to_regclass('public.reading_ctw_slots') is null
     or to_regclass('public.reading_full_set_attempts') is null
     or to_regclass('public.reading_full_set_module_attempts') is null
     or to_regclass('public.reading_full_set_answers') is null
     or to_regclass('public.reading_logical_items') is null
     or to_regclass('public.reading_source_occurrences') is null
     or to_regclass('public.reading_materials') is null
     or to_regclass('public.practice_items') is null
     or to_regclass('public.questions') is null then
    raise exception 'TPS_ADMIN_STATS_PHASE7_REQUIRED_OBJECT_MISSING';
  end if;

  if exists (
    select 1
    from (values
      ('admin_statistics_students', 'student_id'),
      ('admin_statistics_bas_item_question_counts', 'item_id'),
      ('admin_statistics_bas_item_question_counts', 'question_count'),
      ('admin_statistics_group_attempts_resolved', 'group_attempt_id'),
      ('admin_statistics_group_attempts_resolved', 'source_kind'),
      ('admin_statistics_group_attempts_resolved', 'practice_type'),
      ('admin_statistics_group_attempts_resolved', 'student_id'),
      ('admin_statistics_group_attempts_resolved', 'item_id'),
      ('admin_statistics_group_attempts_resolved', 'parent_attempt_id'),
      ('admin_statistics_group_attempts_resolved', 'completed_at'),
      ('admin_statistics_group_attempts_resolved', 'elapsed_seconds'),
      ('admin_statistics_group_attempts_resolved', 'elapsed_seconds_complete'),
      ('admin_statistics_group_attempts_resolved', 'is_complete'),
      ('admin_statistics_group_attempts_resolved', 'effective_correct'),
      ('admin_statistics_group_attempts_resolved', 'effective_total'),
      ('admin_statistics_group_attempts_resolved', 'effective_accuracy'),
      ('admin_statistics_group_attempts_resolved', 'saved_score_valid'),
      ('admin_statistics_group_attempts_resolved', 'attempt_total_matches'),
      ('admin_statistics_full_set_attempts', 'full_set_attempt_id'),
      ('admin_statistics_full_set_attempts', 'student_id'),
      ('admin_statistics_full_set_attempts', 'full_set_id'),
      ('admin_statistics_full_set_attempts', 'is_complete'),
      ('admin_statistics_full_set_attempts', 'total_correct'),
      ('admin_statistics_full_set_attempts', 'total_points'),
      ('admin_statistics_full_set_attempts', 'accuracy'),
      ('admin_statistics_full_set_attempts', 'practice_elapsed_seconds'),
      ('admin_statistics_full_set_attempts', 'practice_elapsed_complete'),
      ('admin_statistics_full_set_attempts', 'completed_at'),
      ('admin_statistics_answer_facts', 'student_id'),
      ('admin_statistics_answer_facts', 'source_kind'),
      ('admin_statistics_answer_facts', 'practice_type'),
      ('admin_statistics_answer_facts', 'item_id'),
      ('admin_statistics_answer_facts', 'question_id'),
      ('admin_statistics_answer_facts', 'question_identity'),
      ('admin_statistics_answer_facts', 'point_identity'),
      ('admin_statistics_answer_facts', 'question_order'),
      ('admin_statistics_answer_facts', 'is_correct'),
      ('admin_statistics_answer_facts', 'is_valid_sample'),
      ('admin_statistics_answer_facts', 'identity_reliable'),
      ('admin_statistics_answer_facts', 'question_category'),
      ('admin_statistics_answer_facts', 'answered_at'),
      ('admin_statistics_answer_facts', 'group_completed_at'),
      ('admin_statistics_specialty_sessions', 'practice_id'),
      ('admin_statistics_specialty_sessions', 'specialty_kind'),
      ('admin_statistics_specialty_sessions', 'student_id'),
      ('admin_statistics_specialty_sessions', 'category'),
      ('admin_statistics_specialty_sessions', 'elapsed_seconds'),
      ('admin_statistics_specialty_sessions', 'correct_points'),
      ('admin_statistics_specialty_sessions', 'total_points'),
      ('admin_statistics_specialty_sessions', 'accuracy'),
      ('admin_statistics_specialty_sessions', 'completed_at'),
      ('attempts', 'attempt_id'),
      ('attempts', 'student_id'),
      ('attempts', 'set_id'),
      ('attempts', 'started_at'),
      ('attempts', 'submitted_at'),
      ('attempts', 'time_spent_seconds'),
      ('attempts', 'correct_count'),
      ('attempts', 'total_questions'),
      ('attempt_answers', 'attempt_id'),
      ('attempt_answers', 'set_id'),
      ('attempt_answers', 'question_id'),
      ('attempt_answers', 'is_correct'),
      ('practice_item_sources', 'source_id'),
      ('practice_item_sources', 'item_id'),
      ('practice_item_sources', 'source_set_id'),
      ('practice_item_sources', 'task_type'),
      ('practice_item_question_map', 'source_id'),
      ('practice_item_question_map', 'source_question_id'),
      ('practice_item_question_map', 'logical_question_order'),
      ('reading_attempts', 'attempt_id'),
      ('reading_attempts', 'student_id'),
      ('reading_attempts', 'logical_item_id'),
      ('reading_attempts', 'task_type'),
      ('reading_attempts', 'status'),
      ('reading_attempts', 'started_at'),
      ('reading_attempts', 'submitted_at'),
      ('reading_attempts', 'elapsed_seconds'),
      ('reading_attempts', 'correct_points'),
      ('reading_attempts', 'total_points'),
      ('reading_attempt_answers', 'attempt_id'),
      ('reading_attempt_answers', 'question_id'),
      ('reading_attempt_answers', 'logical_item_id'),
      ('reading_attempt_answers', 'slot_id'),
      ('reading_attempt_answers', 'answer_kind'),
      ('reading_attempt_answers', 'is_correct'),
      ('reading_questions', 'question_id'),
      ('reading_questions', 'logical_item_id'),
      ('reading_questions', 'module'),
      ('reading_questions', 'stem'),
      ('reading_questions', 'material_id'),
      ('reading_ctw_slots', 'question_id'),
      ('reading_ctw_slots', 'slot_id'),
      ('reading_full_set_attempts', 'attempt_id'),
      ('reading_full_set_attempts', 'student_id'),
      ('reading_full_set_attempts', 'full_set_id'),
      ('reading_full_set_attempts', 'status'),
      ('reading_full_set_attempts', 'started_at'),
      ('reading_full_set_attempts', 'completed_at'),
      ('reading_full_set_module_attempts', 'module_attempt_id'),
      ('reading_full_set_module_attempts', 'attempt_id'),
      ('reading_full_set_module_attempts', 'module_number'),
      ('reading_full_set_module_attempts', 'status'),
      ('reading_full_set_module_attempts', 'started_at'),
      ('reading_full_set_module_attempts', 'submitted_at'),
      ('reading_full_set_module_attempts', 'total_points'),
      ('reading_full_set_module_attempts', 'correct_points'),
      ('reading_full_set_answers', 'module_attempt_id'),
      ('reading_full_set_answers', 'occurrence_id'),
      ('reading_full_set_answers', 'logical_item_id'),
      ('reading_full_set_answers', 'question_id'),
      ('reading_full_set_answers', 'slot_id'),
      ('reading_full_set_answers', 'question_time_seconds'),
      ('reading_full_set_answers', 'is_correct'),
      ('reading_logical_items', 'logical_item_id'),
      ('reading_logical_items', 'module'),
      ('reading_logical_items', 'title'),
      ('reading_logical_items', 'catalog_category'),
      ('reading_logical_items', 'scored_item_count'),
      ('reading_source_occurrences', 'occurrence_id'),
      ('reading_source_occurrences', 'logical_item_id'),
      ('reading_source_occurrences', 'occurrence_date'),
      ('reading_source_occurrences', 'source_label'),
      ('reading_materials', 'material_id'),
      ('reading_materials', 'material_type'),
      ('practice_items', 'item_id'),
      ('practice_items', 'display_number'),
      ('practice_items', 'display_title'),
      ('questions', 'question_id'),
      ('questions', 'prompt'),
      ('questions', 'grammar_tags_text')
    ) required(table_name, column_name)
    where not exists (
      select 1
      from information_schema.columns column_row
      where column_row.table_schema = 'public'
        and column_row.table_name = required.table_name
        and column_row.column_name = required.column_name
    )
  ) then
    raise exception 'TPS_ADMIN_STATS_PHASE7_REQUIRED_COLUMN_MISSING';
  end if;
end;
$guard$;

-- ---------------------------------------------------------------------------
-- 1. Student-scoped resolved group facts
-- ---------------------------------------------------------------------------
-- Same row definition and score resolution as
-- admin_statistics_group_attempts_resolved, but student_id restricts the BAS,
-- Reading and Full Set source scans before any grouping or ranking. This keeps
-- the public Phase 1 view untouched while removing the full-scope work from
-- single-student pages.
create or replace function public.admin_stats_student_group_attempts(
  p_student_id uuid
)
returns setof public.admin_statistics_group_attempts_resolved
language sql
stable
security invoker
set search_path = ''
as $$
  with
  student_bas_items as materialized (
    select distinct source.item_id
    from public.attempts attempt
    join public.practice_item_sources source
      on source.task_type = 'build_sentence'
     and source.source_set_id = attempt.set_id
    where attempt.student_id = p_student_id
      and attempt.submitted_at is not null
  ),
  -- Reuse the Phase 1 theoretical question-count view. Only the student's
  -- practice scope is restricted; all sources of those logical items still
  -- participate, so expected_points is identical to the global view.
  bas_counts as materialized (
    select
      counts.item_id,
      counts.question_count
    from public.admin_statistics_bas_item_question_counts counts
    join student_bas_items items
      on items.item_id::text = counts.item_id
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
      and full_set.student_id = p_student_id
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
  ),
  base as materialized (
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
    left join bas_counts counts on counts.item_id = source.item_id::text
    where attempt.submitted_at is not null
      and attempt.student_id = p_student_id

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
      and attempt.student_id = p_student_id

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
      on item.logical_item_id = answers.logical_item_id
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
$$;

-- ---------------------------------------------------------------------------
-- 2. Student-scoped first / all / latest selection
-- ---------------------------------------------------------------------------
-- Identity is selected over the student's full history. Callers apply the
-- Beijing date range afterwards, exactly as the Phase 1 first/latest views do.
create or replace function public.admin_stats_student_group_selected(
  p_student_id uuid,
  p_selection text
)
returns setof public.admin_statistics_group_attempts_resolved
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_selection text := lower(btrim(coalesce(p_selection, 'first')));
begin
  if v_selection not in ('first', 'all', 'latest') then
    raise exception using errcode = '22023', message = 'INVALID_ABILITY_SELECTION';
  end if;
  if p_student_id is null then
    raise exception using errcode = '22023', message = 'STUDENT_ID_REQUIRED';
  end if;

  if v_selection = 'first' then
    return query
    select distinct on (selected_row.item_id, selected_row.practice_type)
      selected_row.*
    from public.admin_stats_student_group_attempts(p_student_id) selected_row
    where selected_row.is_complete
    order by
      selected_row.item_id,
      selected_row.practice_type,
      selected_row.completed_at asc nulls last,
      selected_row.group_attempt_id asc;
    return;
  end if;

  if v_selection = 'latest' then
    return query
    select distinct on (selected_row.item_id, selected_row.practice_type)
      selected_row.*
    from public.admin_stats_student_group_attempts(p_student_id) selected_row
    where selected_row.is_complete
    order by
      selected_row.item_id,
      selected_row.practice_type,
      selected_row.completed_at desc nulls last,
      selected_row.group_attempt_id desc;
    return;
  end if;

  return query
  select selected_row.*
  from public.admin_stats_student_group_attempts(p_student_id) selected_row
  where selected_row.is_complete;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Student-scoped Full Set parent facts
-- ---------------------------------------------------------------------------
-- Same parent aggregation as admin_statistics_full_set_attempts, restricted to
-- one student before the timing LATERAL and module aggregation run.
create or replace function public.admin_stats_student_full_set_attempts(
  p_student_id uuid
)
returns setof public.admin_statistics_full_set_attempts
language sql
stable
security invoker
set search_path = ''
as $$
  select
    full_set.attempt_id as full_set_attempt_id,
    full_set.student_id,
    full_set.full_set_id,
    full_set.started_at,
    full_set.completed_at,
    count(module.module_attempt_id) filter (where module.status = 'submitted')::integer
      as submitted_module_count,
    (
      count(module.module_attempt_id) filter (where module.status = 'submitted') = 2
      and count(module.module_attempt_id) filter (
        where module.status = 'submitted' and module.module_number = 1
      ) > 0
      and count(module.module_attempt_id) filter (
        where module.status = 'submitted' and module.module_number = 2
      ) > 0
    ) as is_complete,
    coalesce(sum(module.total_points) filter (where module.status = 'submitted'), 0)::integer
      as total_points,
    coalesce(sum(module.correct_points) filter (where module.status = 'submitted'), 0)::integer
      as total_correct,
    case
      when count(module.module_attempt_id) filter (where module.status = 'submitted') = 2
        and count(module.module_attempt_id) filter (
          where module.status = 'submitted' and module.module_number = 1
        ) > 0
        and count(module.module_attempt_id) filter (
          where module.status = 'submitted' and module.module_number = 2
        ) > 0
        and coalesce(sum(module.total_points) filter (where module.status = 'submitted'), 0) > 0
        then round(
          coalesce(sum(module.correct_points) filter (where module.status = 'submitted'), 0)::numeric
            / sum(module.total_points) filter (where module.status = 'submitted'),
          6
        )
      else null
    end as accuracy,
    case
      when timing.question_count > 0
        and timing.timed_question_count = timing.question_count
        and timing.answer_rows = timing.expected_points
        then timing.total_question_seconds
      else null
    end as practice_elapsed_seconds,
    (
      timing.question_count > 0
      and timing.timed_question_count = timing.question_count
      and timing.answer_rows = timing.expected_points
    ) as practice_elapsed_complete,
    case
      when full_set.completed_at is not null and full_set.started_at is not null
        then greatest(
          extract(epoch from (full_set.completed_at - full_set.started_at))::integer,
          0
        )
      else null
    end as wall_clock_seconds_audit_only,
    max(module.submitted_at - module.started_at) filter (
      where module.status = 'submitted' and module.module_number = 1
    ) is not null as has_module_one,
    max(module.submitted_at - module.started_at) filter (
      where module.status = 'submitted' and module.module_number = 2
    ) is not null as has_module_two,
    max(extract(epoch from (module.submitted_at - module.started_at))::integer) filter (
      where module.status = 'submitted' and module.module_number = 1
    ) as module_one_wall_clock_seconds_audit_only,
    max(extract(epoch from (module.submitted_at - module.started_at))::integer) filter (
      where module.status = 'submitted' and module.module_number = 2
    ) as module_two_wall_clock_seconds_audit_only
  from public.reading_full_set_attempts full_set
  join public.admin_statistics_students scoped
    on scoped.student_id = full_set.student_id
  left join public.reading_full_set_module_attempts module
    on module.attempt_id = full_set.attempt_id
  left join lateral (
    select
      count(*)::integer as question_count,
      count(*) filter (where question_time.question_time_seconds is not null)::integer
        as timed_question_count,
      sum(question_time.question_time_seconds)::integer as total_question_seconds,
      (
        select count(*)::integer
        from public.reading_full_set_answers answer_count
        join public.reading_full_set_module_attempts answer_module_count
          on answer_module_count.module_attempt_id = answer_count.module_attempt_id
         and answer_module_count.status = 'submitted'
        where answer_module_count.attempt_id = full_set.attempt_id
      ) as answer_rows,
      (
        select coalesce(sum(module_points.total_points), 0)::integer
        from public.reading_full_set_module_attempts module_points
        where module_points.attempt_id = full_set.attempt_id
          and module_points.status = 'submitted'
      ) as expected_points
    from (
      select
        answer.module_attempt_id,
        answer.question_id,
        case
          when count(*) = count(*) filter (where answer.question_time_seconds is not null)
            then max(answer.question_time_seconds)::integer
          else null
        end as question_time_seconds
      from public.reading_full_set_answers answer
      join public.reading_full_set_module_attempts answer_module
        on answer_module.module_attempt_id = answer.module_attempt_id
       and answer_module.status = 'submitted'
      where answer_module.attempt_id = full_set.attempt_id
      group by answer.module_attempt_id, answer.question_id
    ) question_time
  ) timing on true
  where full_set.status = 'completed'
    and full_set.completed_at is not null
    and full_set.student_id = p_student_id
  group by
    full_set.attempt_id,
    full_set.student_id,
    full_set.full_set_id,
    full_set.started_at,
    full_set.completed_at,
    timing.question_count,
    timing.timed_question_count,
    timing.total_question_seconds,
    timing.answer_rows,
    timing.expected_points;
$$;

create or replace function public.admin_stats_student_full_set_selected(
  p_student_id uuid,
  p_selection text
)
returns setof public.admin_statistics_full_set_attempts
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_selection text := lower(btrim(coalesce(p_selection, 'first')));
begin
  if v_selection not in ('first', 'all', 'latest') then
    raise exception using errcode = '22023', message = 'INVALID_ABILITY_SELECTION';
  end if;
  if p_student_id is null then
    raise exception using errcode = '22023', message = 'STUDENT_ID_REQUIRED';
  end if;

  if v_selection = 'first' then
    return query
    select distinct on (attempt.full_set_id)
      attempt.*
    from public.admin_stats_student_full_set_attempts(p_student_id) attempt
    where attempt.is_complete
    order by
      attempt.full_set_id,
      attempt.completed_at asc nulls last,
      attempt.full_set_attempt_id asc;
    return;
  end if;

  if v_selection = 'latest' then
    return query
    select distinct on (attempt.full_set_id)
      attempt.*
    from public.admin_stats_student_full_set_attempts(p_student_id) attempt
    where attempt.is_complete
    order by
      attempt.full_set_id,
      attempt.completed_at desc nulls last,
      attempt.full_set_attempt_id desc;
    return;
  end if;

  return query
  select attempt.*
  from public.admin_stats_student_full_set_attempts(p_student_id) attempt
  where attempt.is_complete;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Personal cumulative practice summary (Phase 6 contract)
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_student_practice_summary_v2(
  p_student_id uuid,
  p_from date default null,
  p_to date default null
)
returns table (
  bucket text,
  bucket_kind text,
  practice_count bigint,
  distinct_group_count bigint,
  elapsed_seconds bigint,
  timed_practice_count bigint,
  untimed_practice_count bigint,
  last_practiced_at timestamptz
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_student_id is null then
    raise exception using errcode = '22023', message = 'STUDENT_ID_REQUIRED';
  end if;

  return query
  with
  facts as materialized (
    select * from public.admin_stats_student_group_attempts(p_student_id)
  ),
  independent_groups as materialized (
    select
      case
        when fact.source_kind = 'bas_formal' then 'bas'
        else fact.practice_type
      end as bucket,
      fact.source_kind,
      fact.item_id,
      fact.practice_type,
      fact.completed_at,
      fact.elapsed_seconds,
      coalesce(
        fact.elapsed_seconds_complete and fact.elapsed_seconds is not null,
        false
      ) as elapsed_reliable
    from facts fact
    where fact.is_complete
      and fact.source_kind in ('bas_formal', 'reading_independent')
      and (p_from is null
        or (fact.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  full_set_parents as materialized (
    select
      attempt.full_set_attempt_id,
      attempt.full_set_id,
      attempt.completed_at,
      attempt.practice_elapsed_seconds as elapsed_seconds,
      coalesce(
        attempt.practice_elapsed_complete
          and attempt.practice_elapsed_seconds is not null,
        false
      ) as elapsed_reliable
    from public.admin_stats_student_full_set_attempts(p_student_id) attempt
    where attempt.is_complete
      and (p_from is null
        or (attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  child_groups as materialized (
    select
      fact.group_attempt_id,
      fact.source_kind,
      fact.practice_type,
      fact.item_id,
      fact.parent_attempt_id,
      fact.completed_at
    from facts fact
    join full_set_parents parent
      on parent.full_set_attempt_id = fact.parent_attempt_id
    where fact.source_kind = 'reading_full_set'
      and fact.is_complete
  ),
  specialty_records as materialized (
    select
      session.specialty_kind,
      session.completed_at,
      session.elapsed_seconds,
      session.elapsed_seconds is not null as elapsed_reliable
    from public.admin_statistics_specialty_sessions session
    where session.student_id = p_student_id
      and (p_from is null
        or (session.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (session.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  independent_buckets as (
    select
      fact.bucket,
      count(*)::bigint as practice_count,
      count(distinct (fact.item_id || '|' || fact.practice_type))::bigint
        as distinct_group_count,
      coalesce(sum(fact.elapsed_seconds) filter (
        where fact.elapsed_reliable
      ), 0)::bigint as elapsed_seconds,
      count(*) filter (where fact.elapsed_reliable)::bigint
        as timed_practice_count,
      count(*) filter (where not fact.elapsed_reliable)::bigint
        as untimed_practice_count,
      max(fact.completed_at) as last_practiced_at
    from independent_groups fact
    group by fact.bucket
  ),
  full_set_bucket as (
    select
      'full_set'::text as bucket,
      count(*)::bigint as practice_count,
      count(distinct attempt.full_set_id)::bigint as distinct_group_count,
      coalesce(sum(attempt.elapsed_seconds) filter (
        where attempt.elapsed_reliable
      ), 0)::bigint as elapsed_seconds,
      count(*) filter (where attempt.elapsed_reliable)::bigint
        as timed_practice_count,
      count(*) filter (where not attempt.elapsed_reliable)::bigint
        as untimed_practice_count,
      max(attempt.completed_at) as last_practiced_at
    from full_set_parents attempt
  ),
  child_bucket as (
    select
      'full_set_internal'::text as bucket,
      count(*)::bigint as practice_count,
      count(distinct (fact.item_id || '|' || fact.practice_type))::bigint
        as distinct_group_count,
      0::bigint as elapsed_seconds,
      0::bigint as timed_practice_count,
      0::bigint as untimed_practice_count,
      null::timestamptz as last_practiced_at
    from child_groups fact
  ),
  specialty_buckets as (
    select
      session.specialty_kind as bucket,
      count(*)::bigint as practice_count,
      count(*)::bigint as distinct_group_count,
      coalesce(sum(session.elapsed_seconds) filter (
        where session.elapsed_reliable
      ), 0)::bigint as elapsed_seconds,
      count(*) filter (where session.elapsed_reliable)::bigint
        as timed_practice_count,
      count(*) filter (where not session.elapsed_reliable)::bigint
        as untimed_practice_count,
      max(session.completed_at) as last_practiced_at
    from specialty_records session
    group by session.specialty_kind
  ),
  total_bucket as (
    select
      'total'::text as bucket,
      (
        (select coalesce(sum(bucket_row.practice_count), 0) from independent_buckets bucket_row)
        + (select count(*) from full_set_parents)
        + (select count(*) from specialty_records)
      )::bigint as practice_count,
      (
        select count(distinct (group_row.item_id || '|' || group_row.practice_type))::bigint
        from (
          select fact.item_id, fact.practice_type
          from independent_groups fact
          union all
          select fact.item_id, fact.practice_type
          from child_groups fact
        ) group_row
      ) as distinct_group_count,
      (
        (select coalesce(sum(bucket_row.elapsed_seconds), 0) from independent_buckets bucket_row)
        + (select coalesce(sum(attempt.elapsed_seconds) filter (where attempt.elapsed_reliable), 0)
           from full_set_parents attempt)
        + (select coalesce(sum(session.elapsed_seconds) filter (where session.elapsed_reliable), 0)
           from specialty_records session)
      )::bigint as elapsed_seconds,
      (
        (select coalesce(sum(bucket_row.timed_practice_count), 0) from independent_buckets bucket_row)
        + (select count(*) from full_set_parents attempt where attempt.elapsed_reliable)
        + (select count(*) from specialty_records session where session.elapsed_reliable)
      )::bigint as timed_practice_count,
      (
        (select coalesce(sum(bucket_row.untimed_practice_count), 0) from independent_buckets bucket_row)
        + (select count(*) from full_set_parents attempt where not attempt.elapsed_reliable)
        + (select count(*) from specialty_records session where not session.elapsed_reliable)
      )::bigint as untimed_practice_count,
      greatest(
        (select max(fact.completed_at) from independent_groups fact),
        (select max(attempt.completed_at) from full_set_parents attempt),
        (select max(session.completed_at) from specialty_records session)
      ) as last_practiced_at
  ),
  all_buckets as (
    select * from independent_buckets
    union all
    select * from full_set_bucket
    union all
    select * from child_bucket
    union all
    select * from specialty_buckets
    union all
    select * from total_bucket
  )
  select
    bucket_row.bucket,
    case
      when bucket_row.bucket = 'total' then 'total'
      when bucket_row.bucket = 'full_set' then 'full_set'
      when bucket_row.bucket = 'full_set_internal' then 'full_set_internal'
      when bucket_row.bucket in ('bas_grammar', 'rap_category') then 'specialty'
      else 'group'
    end::text as bucket_kind,
    bucket_row.practice_count,
    bucket_row.distinct_group_count,
    bucket_row.elapsed_seconds,
    bucket_row.timed_practice_count,
    bucket_row.untimed_practice_count,
    bucket_row.last_practiced_at
  from all_buckets bucket_row
  order by
    case bucket_row.bucket
      when 'bas' then 1
      when 'ctw' then 2
      when 'rdl' then 3
      when 'rap' then 4
      when 'full_set' then 5
      when 'full_set_internal' then 6
      when 'bas_grammar' then 7
      when 'rap_category' then 8
      else 9
    end;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Personal main ability summary (Phase 6 contract)
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_student_ability_summary_v2(
  p_student_id uuid,
  p_selection text default 'first',
  p_from date default null,
  p_to date default null
)
returns table (
  practice_type text,
  sample_count bigint,
  scored_sample_count bigint,
  correct_points bigint,
  total_points bigint,
  accuracy numeric,
  elapsed_seconds bigint,
  timed_sample_count bigint,
  untimed_sample_count bigint,
  first_practiced_at timestamptz,
  last_practiced_at timestamptz
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_selection text := lower(btrim(coalesce(p_selection, 'first')));
begin
  if v_selection not in ('first', 'all', 'latest') then
    raise exception using errcode = '22023', message = 'INVALID_ABILITY_SELECTION';
  end if;
  if p_student_id is null then
    raise exception using errcode = '22023', message = 'STUDENT_ID_REQUIRED';
  end if;

  return query
  with selected as (
    select
      case
        when selected_row.source_kind = 'bas_formal' then 'bas'
        else selected_row.practice_type
      end as bucket,
      selected_row.completed_at,
      selected_row.effective_correct,
      selected_row.effective_total,
      selected_row.effective_accuracy,
      selected_row.elapsed_seconds,
      coalesce(
        selected_row.elapsed_seconds_complete
          and selected_row.elapsed_seconds is not null,
        false
      ) as elapsed_reliable
    from public.admin_stats_student_group_selected(
      p_student_id,
      v_selection
    ) selected_row
    where selected_row.source_kind in (
      'bas_formal',
      'reading_independent',
      'reading_full_set'
    )
      and (p_from is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  grouped as (
    select
      selected.bucket,
      count(*)::bigint as sample_count,
      count(*) filter (where selected.effective_accuracy is not null)::bigint
        as scored_sample_count,
      coalesce(sum(selected.effective_correct) filter (
        where selected.effective_accuracy is not null
      ), 0)::bigint as correct_points,
      coalesce(sum(selected.effective_total) filter (
        where selected.effective_accuracy is not null
      ), 0)::bigint as total_points,
      coalesce(sum(selected.elapsed_seconds) filter (
        where selected.elapsed_reliable
      ), 0)::bigint as elapsed_seconds,
      count(*) filter (where selected.elapsed_reliable)::bigint
        as timed_sample_count,
      count(*) filter (where not selected.elapsed_reliable)::bigint
        as untimed_sample_count,
      min(selected.completed_at) as first_practiced_at,
      max(selected.completed_at) as last_practiced_at
    from selected
    where selected.bucket in ('bas', 'ctw', 'rdl', 'rap')
    group by selected.bucket
  )
  select
    grouped.bucket,
    grouped.sample_count,
    grouped.scored_sample_count,
    grouped.correct_points,
    grouped.total_points,
    case
      when grouped.total_points > 0
        then round(grouped.correct_points::numeric / grouped.total_points, 6)
      else null
    end as accuracy,
    grouped.elapsed_seconds,
    grouped.timed_sample_count,
    grouped.untimed_sample_count,
    grouped.first_practiced_at,
    grouped.last_practiced_at
  from grouped
  order by
    case grouped.bucket
      when 'bas' then 1
      when 'ctw' then 2
      when 'rdl' then 3
      else 4
    end;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Personal Full Set ability (Phase 6 contract)
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_student_full_set_ability_v2(
  p_student_id uuid,
  p_selection text default 'first',
  p_from date default null,
  p_to date default null
)
returns table (
  full_set_id text,
  sample_count bigint,
  scored_sample_count bigint,
  correct_points bigint,
  total_points bigint,
  accuracy numeric,
  elapsed_seconds bigint,
  timed_sample_count bigint,
  untimed_sample_count bigint,
  first_completed_at timestamptz,
  last_completed_at timestamptz
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_selection text := lower(btrim(coalesce(p_selection, 'first')));
begin
  if v_selection not in ('first', 'all', 'latest') then
    raise exception using errcode = '22023', message = 'INVALID_ABILITY_SELECTION';
  end if;
  if p_student_id is null then
    raise exception using errcode = '22023', message = 'STUDENT_ID_REQUIRED';
  end if;

  return query
  with selected as (
    select
      selected_row.full_set_id,
      selected_row.completed_at,
      selected_row.total_correct,
      selected_row.total_points,
      selected_row.accuracy,
      selected_row.practice_elapsed_seconds,
      coalesce(
        selected_row.practice_elapsed_complete
          and selected_row.practice_elapsed_seconds is not null,
        false
      ) as elapsed_reliable
    from public.admin_stats_student_full_set_selected(
      p_student_id,
      v_selection
    ) selected_row
    where selected_row.full_set_id is not null
      and (p_from is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  )
  select
    selected.full_set_id,
    count(*)::bigint as sample_count,
    count(*) filter (where selected.accuracy is not null)::bigint
      as scored_sample_count,
    coalesce(sum(selected.total_correct) filter (
      where selected.accuracy is not null
    ), 0)::bigint as correct_points,
    coalesce(sum(selected.total_points) filter (
      where selected.accuracy is not null
    ), 0)::bigint as total_points,
    case
      when coalesce(sum(selected.total_points) filter (
        where selected.accuracy is not null
      ), 0) > 0
        then round(
          sum(selected.total_correct) filter (
            where selected.accuracy is not null
          )::numeric
            / sum(selected.total_points) filter (
              where selected.accuracy is not null
            ),
          6
        )
      else null
    end as accuracy,
    coalesce(sum(selected.practice_elapsed_seconds) filter (
      where selected.elapsed_reliable
    ), 0)::bigint as elapsed_seconds,
    count(*) filter (where selected.elapsed_reliable)::bigint
      as timed_sample_count,
    count(*) filter (where not selected.elapsed_reliable)::bigint
      as untimed_sample_count,
    min(selected.completed_at) as first_completed_at,
    max(selected.completed_at) as last_completed_at
  from selected
  group by selected.full_set_id
  order by selected.full_set_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Personal material category ability (Phase 6 contract)
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_student_reading_category_ability_v2(
  p_student_id uuid,
  p_practice_type text,
  p_dimension text default 'theme',
  p_selection text default 'first',
  p_from date default null,
  p_to date default null
)
returns table (
  category text,
  sample_count bigint,
  scored_sample_count bigint,
  correct_points bigint,
  total_points bigint,
  accuracy numeric,
  elapsed_seconds bigint,
  timed_sample_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_practice_type text := lower(btrim(coalesce(p_practice_type, '')));
  v_dimension text := lower(btrim(coalesce(p_dimension, 'theme')));
  v_selection text := lower(btrim(coalesce(p_selection, 'first')));
begin
  if v_practice_type not in ('ctw', 'rdl', 'rap') then
    raise exception using errcode = '22023', message = 'INVALID_READING_PRACTICE_TYPE';
  end if;
  if v_dimension not in ('theme', 'material_type') then
    raise exception using errcode = '22023', message = 'INVALID_READING_CATEGORY_DIMENSION';
  end if;
  if v_dimension = 'material_type' and v_practice_type <> 'rdl' then
    raise exception using errcode = '22023', message = 'MATERIAL_TYPE_REQUIRES_RDL';
  end if;
  if v_dimension = 'theme' and v_practice_type not in ('ctw', 'rap') then
    raise exception using errcode = '22023', message = 'THEME_REQUIRES_CTW_OR_RAP';
  end if;
  if v_selection not in ('first', 'all', 'latest') then
    raise exception using errcode = '22023', message = 'INVALID_ABILITY_SELECTION';
  end if;
  if p_student_id is null then
    raise exception using errcode = '22023', message = 'STUDENT_ID_REQUIRED';
  end if;

  return query
  with
  category_map as materialized (
    select
      item.logical_item_id,
      case
        when v_dimension = 'theme'
          then nullif(btrim(item.catalog_category), '')
        else material.material_type
      end as category
    from public.reading_logical_items item
    left join lateral (
      select materials.material_type
      from public.reading_questions question
      join public.reading_materials materials
        on materials.material_id = question.material_id
      where question.logical_item_id = item.logical_item_id
        and question.module = 'rdl'
        and nullif(btrim(materials.material_type), '') is not null
      order by materials.material_id
      limit 1
    ) material on v_dimension = 'material_type'
    where item.module = v_practice_type
  ),
  selected as (
    select
      selected_row.item_id,
      selected_row.completed_at,
      selected_row.effective_correct,
      selected_row.effective_total,
      selected_row.effective_accuracy,
      selected_row.elapsed_seconds,
      coalesce(
        selected_row.elapsed_seconds_complete
          and selected_row.elapsed_seconds is not null,
        false
      ) as elapsed_reliable
    from public.admin_stats_student_group_selected(
      p_student_id,
      v_selection
    ) selected_row
    where selected_row.practice_type = v_practice_type
      and selected_row.source_kind in ('reading_independent', 'reading_full_set')
      and (p_from is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  grouped as (
    select
      coalesce(category_map.category, '未分类') as category,
      count(*)::bigint as sample_count,
      count(*) filter (where selected.effective_accuracy is not null)::bigint
        as scored_sample_count,
      coalesce(sum(selected.effective_correct) filter (
        where selected.effective_accuracy is not null
      ), 0)::bigint as correct_points,
      coalesce(sum(selected.effective_total) filter (
        where selected.effective_accuracy is not null
      ), 0)::bigint as total_points,
      coalesce(sum(selected.elapsed_seconds) filter (
        where selected.elapsed_reliable
      ), 0)::bigint as elapsed_seconds,
      count(*) filter (where selected.elapsed_reliable)::bigint
        as timed_sample_count
    from selected
    left join category_map
      on category_map.logical_item_id = selected.item_id
    group by coalesce(category_map.category, '未分类')
  )
  select
    grouped.category,
    grouped.sample_count,
    grouped.scored_sample_count,
    grouped.correct_points,
    grouped.total_points,
    case
      when grouped.total_points > 0
        then round(grouped.correct_points::numeric / grouped.total_points, 6)
      else null
    end as accuracy,
    grouped.elapsed_seconds,
    grouped.timed_sample_count
  from grouped
  where grouped.sample_count > 0
  order by
    case when grouped.total_points > 0
      then round(grouped.correct_points::numeric / grouped.total_points, 6)
    end asc nulls last,
    grouped.scored_sample_count desc,
    grouped.category asc;
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Personal Full Set child-type performance (Phase 6 contract)
-- ---------------------------------------------------------------------------
-- The expected occurrence scan is restricted to the student's own Full Sets
-- before it runs. The rest of the Phase 4 first-set validation is unchanged.
create or replace function public.admin_stats_student_full_set_type_ability_v2(
  p_student_id uuid,
  p_from date default null,
  p_to date default null
)
returns table (
  practice_type text,
  full_set_count bigint,
  valid_sample_count bigint,
  correct_points bigint,
  total_points bigint,
  accuracy numeric
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_student_id is null then
    raise exception using errcode = '22023', message = 'STUDENT_ID_REQUIRED';
  end if;

  return query
  with
  first_sets as materialized (
    select
      first_attempt.full_set_attempt_id,
      first_attempt.full_set_id,
      first_attempt.completed_at
    from public.admin_stats_student_full_set_selected(
      p_student_id,
      'first'
    ) first_attempt
    where (p_from is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  universe as materialized (
    select distinct first_set.full_set_id
    from first_sets first_set
  ),
  source_groups as materialized (
    select
      source_group.occurrence_id,
      source_group.logical_item_id,
      source_group.full_set_id
    from (
      select
        source.occurrence_id,
        source.logical_item_id,
        to_char(source.occurrence_date, 'YYYYMMDD')
          || coalesce(
            substring(source.source_label from '^[0-9]{1,2}\.[0-9]{1,2}([A-Za-z]*)$'),
            ''
          ) as full_set_id
      from public.reading_source_occurrences source
      where source.source_label ~ '^[0-9]{1,2}\.[0-9]{1,2}[A-Za-z]*$'
        and split_part(source.source_label, '.', 1)::integer
          = extract(month from source.occurrence_date)
        and regexp_replace(split_part(source.source_label, '.', 2), '[A-Za-z]+$', '')::integer
          = extract(day from source.occurrence_date)
    ) source_group
    join universe
      on universe.full_set_id = source_group.full_set_id
    where exists (select 1 from universe)
  ),
  expected_groups as materialized (
    select distinct
      source_group.full_set_id,
      source_group.occurrence_id,
      source_group.logical_item_id as item_id,
      item.module as practice_type,
      item.scored_item_count as expected_points
    from source_groups source_group
    join public.reading_logical_items item
      on item.logical_item_id = source_group.logical_item_id
    where item.module in ('ctw', 'rdl', 'rap')
      and item.scored_item_count > 0
  ),
  expected_types as materialized (
    select
      expected.full_set_id,
      expected.practice_type,
      count(*)::integer as expected_group_count,
      count(distinct expected.occurrence_id)::integer as expected_distinct_count,
      coalesce(sum(expected.expected_points), 0)::integer as expected_points
    from expected_groups expected
    group by expected.full_set_id, expected.practice_type
  ),
  type_rows as materialized (
    select
      first_set.full_set_id,
      group_attempt.practice_type,
      count(*)::integer as group_count,
      count(distinct group_attempt.occurrence_id)::integer as distinct_group_count,
      count(*) filter (
        where exists (
          select 1
          from expected_groups expected
          where expected.full_set_id = first_set.full_set_id
            and expected.practice_type = group_attempt.practice_type
            and expected.occurrence_id = group_attempt.occurrence_id
            and expected.item_id = group_attempt.item_id
            and expected.expected_points = group_attempt.effective_total
        )
      )::integer as expected_match_count,
      count(*) filter (where group_attempt.effective_accuracy is not null)::integer
        as valid_group_count,
      coalesce(sum(group_attempt.effective_correct) filter (
        where group_attempt.effective_accuracy is not null
      ), 0)::integer as correct_points,
      coalesce(sum(group_attempt.effective_total) filter (
        where group_attempt.effective_accuracy is not null
      ), 0)::integer as total_points
    from public.admin_stats_student_group_attempts(p_student_id) group_attempt
    join first_sets first_set
      on first_set.full_set_attempt_id = group_attempt.parent_attempt_id
    where group_attempt.practice_type in ('ctw', 'rdl', 'rap')
      and group_attempt.source_kind = 'reading_full_set'
    group by first_set.full_set_id, group_attempt.practice_type
  ),
  valid_type_rows as materialized (
    select actual.*
    from type_rows actual
    join expected_types expected
      on expected.full_set_id = actual.full_set_id
     and expected.practice_type = actual.practice_type
    where expected.expected_group_count > 0
      and expected.expected_group_count = expected.expected_distinct_count
      and actual.group_count = expected.expected_group_count
      and actual.distinct_group_count = expected.expected_group_count
      and actual.expected_match_count = expected.expected_group_count
      and actual.valid_group_count = expected.expected_group_count
      and actual.total_points = expected.expected_points
  ),
  aggregate as materialized (
    select
      valid.practice_type,
      count(distinct valid.full_set_id)::bigint as full_set_count,
      coalesce(sum(valid.valid_group_count), 0)::bigint as valid_sample_count,
      coalesce(sum(valid.correct_points), 0)::bigint as correct_points,
      coalesce(sum(valid.total_points), 0)::bigint as total_points
    from valid_type_rows valid
    group by valid.practice_type
  )
  select
    candidate.practice_type,
    coalesce(aggregate.full_set_count, 0)::bigint,
    coalesce(aggregate.valid_sample_count, 0)::bigint,
    coalesce(aggregate.correct_points, 0)::bigint,
    coalesce(aggregate.total_points, 0)::bigint,
    case
      when coalesce(aggregate.total_points, 0) > 0
        then round(aggregate.correct_points::numeric / aggregate.total_points, 6)
      else null
    end as accuracy
  from (values ('ctw'), ('rdl'), ('rap')) candidate(practice_type)
  left join aggregate on aggregate.practice_type = candidate.practice_type
  order by array_position(array['ctw', 'rdl', 'rap'], candidate.practice_type);
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Personal weak practice objects (Phase 6 contract)
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_student_weak_items_v2(
  p_student_id uuid,
  p_from date default null,
  p_to date default null,
  p_filter text default 'all',
  p_page integer default 1,
  p_page_size integer default 10
)
returns table (
  unit_kind text,
  practice_type text,
  item_id text,
  question_identity text,
  point_identity text,
  question_id text,
  category text,
  display_number text,
  title text,
  prompt text,
  question_order integer,
  valid_samples bigint,
  correct_points bigint,
  total_points bigint,
  accuracy numeric,
  last_sampled_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_filter text := lower(btrim(coalesce(p_filter, 'all')));
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 10), 1), 50);
begin
  if p_student_id is null then
    raise exception using errcode = '22023', message = 'STUDENT_ID_REQUIRED';
  end if;
  if v_filter not in ('all', 'bas', 'ctw', 'rdl', 'rap', 'rap_question') then
    raise exception using errcode = '22023', message = 'INVALID_WEAK_ITEM_FILTER';
  end if;

  return query
  with
  units as (
    select
      'bas_question'::text as unit_kind,
      'bas'::text as practice_type,
      fact.item_id,
      fact.question_identity,
      fact.point_identity,
      min(fact.question_id) as question_id,
      null::text as category,
      min(fact.question_order)::integer as question_order,
      count(*) filter (where fact.is_valid_sample)::bigint as valid_samples,
      count(*) filter (where fact.is_valid_sample and fact.is_correct)::bigint
        as correct_points,
      count(*) filter (where fact.is_valid_sample)::bigint as total_points,
      max(fact.answered_at) filter (where fact.is_valid_sample) as last_sampled_at
    from public.admin_statistics_answer_facts fact
    where fact.student_id = p_student_id
      and fact.practice_type = 'build_sentence'
      and fact.source_kind in ('bas_formal', 'bas_grammar')
      and fact.identity_reliable
      and fact.group_completed_at is not null
      and (p_from is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date <= p_to)
      and v_filter in ('all', 'bas')
    group by fact.item_id, fact.question_identity, fact.point_identity

    union all

    select
      'reading_material'::text as unit_kind,
      fact.practice_type,
      fact.item_id,
      null::text as question_identity,
      null::text as point_identity,
      null::text as question_id,
      null::text as category,
      null::integer as question_order,
      count(*) filter (where fact.effective_accuracy is not null)::bigint
        as valid_samples,
      coalesce(sum(fact.effective_correct) filter (
        where fact.effective_accuracy is not null
      ), 0)::bigint as correct_points,
      coalesce(sum(fact.effective_total) filter (
        where fact.effective_accuracy is not null
      ), 0)::bigint as total_points,
      max(fact.completed_at) filter (where fact.effective_accuracy is not null)
        as last_sampled_at
    from public.admin_stats_student_group_attempts(p_student_id) fact
    where fact.is_complete
      and fact.source_kind in ('reading_independent', 'reading_full_set')
      and fact.practice_type in ('ctw', 'rdl', 'rap')
      and (p_from is null
        or (fact.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
      and (
        v_filter = 'all'
        or (v_filter = 'ctw' and fact.practice_type = 'ctw')
        or (v_filter = 'rdl' and fact.practice_type = 'rdl')
        or (v_filter = 'rap' and fact.practice_type = 'rap')
      )
    group by fact.practice_type, fact.item_id

    union all

    select
      'rap_question'::text as unit_kind,
      'rap'::text as practice_type,
      fact.item_id,
      fact.question_identity,
      fact.point_identity,
      min(fact.question_id) as question_id,
      max(nullif(btrim(fact.question_category), '')) as category,
      min(fact.question_order)::integer as question_order,
      count(*) filter (where fact.is_valid_sample)::bigint as valid_samples,
      count(*) filter (where fact.is_valid_sample and fact.is_correct)::bigint
        as correct_points,
      count(*) filter (where fact.is_valid_sample)::bigint as total_points,
      max(fact.answered_at) filter (where fact.is_valid_sample) as last_sampled_at
    from public.admin_statistics_answer_facts fact
    where fact.student_id = p_student_id
      and fact.practice_type = 'rap'
      and fact.source_kind in ('reading_independent', 'reading_full_set', 'rap_category')
      and fact.identity_reliable
      and fact.group_completed_at is not null
      and (p_from is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date <= p_to)
      and v_filter in ('all', 'rap_question')
    group by
      fact.item_id,
      fact.question_identity,
      fact.point_identity
  ),
  combined as (
    select
      units.*,
      case
        when units.total_points > 0
          then round(units.correct_points::numeric / units.total_points, 6)
        else null
      end as accuracy
    from units
    where units.valid_samples > 0
      and units.total_points > 0
      and units.correct_points < units.total_points
  )
  select
    combined.unit_kind,
    combined.practice_type,
    combined.item_id,
    combined.question_identity,
    combined.point_identity,
    combined.question_id,
    combined.category,
    bas_item.display_number,
    coalesce(bas_item.display_title, reading_item.title) as title,
    coalesce(bas_question.prompt, reading_question.stem) as prompt,
    combined.question_order,
    combined.valid_samples,
    combined.correct_points,
    combined.total_points,
    combined.accuracy,
    combined.last_sampled_at,
    (count(*) over ())::bigint as total_count
  from combined
  left join public.practice_items bas_item
    on bas_item.item_id::text = combined.item_id
   and combined.unit_kind = 'bas_question'
  left join public.questions bas_question
    on bas_question.question_id::text = combined.question_id
   and combined.unit_kind = 'bas_question'
  left join public.reading_logical_items reading_item
    on reading_item.logical_item_id = combined.item_id
   and combined.unit_kind <> 'bas_question'
  left join public.reading_questions reading_question
    on reading_question.question_id = combined.question_id
   and reading_question.logical_item_id = combined.item_id
   and combined.unit_kind = 'rap_question'
  order by
    combined.accuracy asc nulls last,
    combined.valid_samples desc,
    combined.last_sampled_at desc nulls last,
    combined.item_id asc,
    combined.unit_kind asc,
    combined.question_identity asc nulls first,
    combined.point_identity asc nulls first
  limit v_page_size
  offset (v_page - 1) * v_page_size;
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. Personal practice history (Phase 6 contract)
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_student_practice_history_v2(
  p_student_id uuid,
  p_from date default null,
  p_to date default null,
  p_filter text default 'all',
  p_page integer default 1,
  p_page_size integer default 10
)
returns table (
  record_id text,
  record_kind text,
  practice_type text,
  item_id text,
  full_set_id text,
  category text,
  title text,
  display_number text,
  correct_points integer,
  total_points integer,
  accuracy numeric,
  elapsed_seconds integer,
  elapsed_reliable boolean,
  completed_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_filter text := lower(btrim(coalesce(p_filter, 'all')));
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 10), 1), 50);
begin
  if p_student_id is null then
    raise exception using errcode = '22023', message = 'STUDENT_ID_REQUIRED';
  end if;
  if v_filter not in ('all', 'bas', 'ctw', 'rdl', 'rap', 'full_set', 'specialty') then
    raise exception using errcode = '22023', message = 'INVALID_HISTORY_FILTER';
  end if;

  return query
  with
  history_rows as (
    select
      fact.group_attempt_id as record_id,
      fact.source_kind as record_kind,
      case
        when fact.source_kind = 'bas_formal' then 'bas'
        else fact.practice_type
      end as practice_type,
      fact.item_id,
      null::text as full_set_id,
      null::text as category,
      coalesce(bas_item.display_title, reading_item.title) as title,
      bas_item.display_number,
      fact.effective_correct::integer as correct_points,
      fact.effective_total::integer as total_points,
      fact.effective_accuracy as accuracy,
      fact.elapsed_seconds,
      coalesce(
        fact.elapsed_seconds_complete and fact.elapsed_seconds is not null,
        false
      ) as elapsed_reliable,
      fact.completed_at
    from public.admin_stats_student_group_attempts(p_student_id) fact
    left join public.practice_items bas_item
      on bas_item.item_id::text = fact.item_id
     and fact.source_kind = 'bas_formal'
    left join public.reading_logical_items reading_item
      on reading_item.logical_item_id = fact.item_id
     and fact.source_kind = 'reading_independent'
    where fact.is_complete
      and fact.source_kind in ('bas_formal', 'reading_independent')
      and (p_from is null
        or (fact.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
      and (
        v_filter = 'all'
        or (v_filter = 'bas' and fact.source_kind = 'bas_formal')
        or (
          v_filter in ('ctw', 'rdl', 'rap')
          and fact.source_kind = 'reading_independent'
          and fact.practice_type = v_filter
        )
      )

    union all

    select
      'full_set:' || attempt.full_set_attempt_id::text as record_id,
      'reading_full_set'::text as record_kind,
      'full_set'::text as practice_type,
      null::text as item_id,
      attempt.full_set_id,
      null::text as category,
      null::text as title,
      null::text as display_number,
      attempt.total_correct::integer as correct_points,
      attempt.total_points::integer as total_points,
      attempt.accuracy,
      attempt.practice_elapsed_seconds as elapsed_seconds,
      coalesce(
        attempt.practice_elapsed_complete
          and attempt.practice_elapsed_seconds is not null,
        false
      ) as elapsed_reliable,
      attempt.completed_at
    from public.admin_stats_student_full_set_attempts(p_student_id) attempt
    where attempt.is_complete
      and (p_from is null
        or (attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
      and v_filter in ('all', 'full_set')

    union all

    select
      session.practice_id as record_id,
      session.specialty_kind as record_kind,
      session.specialty_kind as practice_type,
      null::text as item_id,
      null::text as full_set_id,
      session.category,
      null::text as title,
      null::text as display_number,
      session.correct_points::integer as correct_points,
      session.total_points::integer as total_points,
      session.accuracy,
      session.elapsed_seconds,
      session.elapsed_seconds is not null as elapsed_reliable,
      session.completed_at
    from public.admin_statistics_specialty_sessions session
    where session.student_id = p_student_id
      and (p_from is null
        or (session.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (session.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
      and v_filter in ('all', 'specialty')
  )
  select
    history_rows.record_id,
    history_rows.record_kind,
    history_rows.practice_type,
    history_rows.item_id,
    history_rows.full_set_id,
    history_rows.category,
    history_rows.title,
    history_rows.display_number,
    history_rows.correct_points,
    history_rows.total_points,
    history_rows.accuracy,
    history_rows.elapsed_seconds,
    history_rows.elapsed_reliable,
    history_rows.completed_at,
    (count(*) over ())::bigint as total_count
  from history_rows
  order by
    history_rows.completed_at desc nulls last,
    history_rows.record_id desc
  limit v_page_size
  offset (v_page - 1) * v_page_size;
end;
$$;

-- ---------------------------------------------------------------------------
-- 11. Permissions: service_role only
-- ---------------------------------------------------------------------------
revoke all on function public.admin_stats_student_group_attempts(uuid)
  from public, anon, authenticated;
revoke all on function public.admin_stats_student_group_selected(uuid, text)
  from public, anon, authenticated;
revoke all on function public.admin_stats_student_full_set_attempts(uuid)
  from public, anon, authenticated;
revoke all on function public.admin_stats_student_full_set_selected(uuid, text)
  from public, anon, authenticated;
revoke all on function public.admin_stats_student_practice_summary_v2(uuid, date, date)
  from public, anon, authenticated;
revoke all on function public.admin_stats_student_ability_summary_v2(uuid, text, date, date)
  from public, anon, authenticated;
revoke all on function public.admin_stats_student_full_set_ability_v2(uuid, text, date, date)
  from public, anon, authenticated;
revoke all on function public.admin_stats_student_reading_category_ability_v2(
  uuid, text, text, text, date, date
) from public, anon, authenticated;
revoke all on function public.admin_stats_student_full_set_type_ability_v2(uuid, date, date)
  from public, anon, authenticated;
revoke all on function public.admin_stats_student_weak_items_v2(
  uuid, date, date, text, integer, integer
) from public, anon, authenticated;
revoke all on function public.admin_stats_student_practice_history_v2(
  uuid, date, date, text, integer, integer
) from public, anon, authenticated;

grant execute on function public.admin_stats_student_group_attempts(uuid)
  to service_role;
grant execute on function public.admin_stats_student_group_selected(uuid, text)
  to service_role;
grant execute on function public.admin_stats_student_full_set_attempts(uuid)
  to service_role;
grant execute on function public.admin_stats_student_full_set_selected(uuid, text)
  to service_role;
grant execute on function public.admin_stats_student_practice_summary_v2(uuid, date, date)
  to service_role;
grant execute on function public.admin_stats_student_ability_summary_v2(uuid, text, date, date)
  to service_role;
grant execute on function public.admin_stats_student_full_set_ability_v2(uuid, text, date, date)
  to service_role;
grant execute on function public.admin_stats_student_reading_category_ability_v2(
  uuid, text, text, text, date, date
) to service_role;
grant execute on function public.admin_stats_student_full_set_type_ability_v2(uuid, date, date)
  to service_role;
grant execute on function public.admin_stats_student_weak_items_v2(
  uuid, date, date, text, integer, integer
) to service_role;
grant execute on function public.admin_stats_student_practice_history_v2(
  uuid, date, date, text, integer, integer
) to service_role;

comment on function public.admin_stats_student_group_attempts(uuid) is
  'Student-scoped resolved group facts. Same rows as Phase 1 for one student, with student_id applied before grouping and ranking. Read-only.';
comment on function public.admin_stats_student_group_selected(uuid, text) is
  'Student-scoped first/all/latest complete group rows. Identity is selected over the full history before any date filter. Read-only.';
comment on function public.admin_stats_student_full_set_attempts(uuid) is
  'Student-scoped Full Set parent facts with the Phase 1 timing completeness rules. Read-only.';
comment on function public.admin_stats_student_full_set_selected(uuid, text) is
  'Student-scoped first/all/latest complete Full Set parent rows. Identity is selected over the full history before any date filter. Read-only.';
comment on function public.admin_stats_student_practice_summary_v2(uuid, date, date) is
  'Phase 6 cumulative practice summary contract, computed from student-scoped facts. Read-only.';
comment on function public.admin_stats_student_ability_summary_v2(uuid, text, date, date) is
  'Phase 6 personal BAS/CTW/RDL/RAP ability contract, computed from student-scoped first/all/latest facts. Read-only.';
comment on function public.admin_stats_student_full_set_ability_v2(uuid, text, date, date) is
  'Phase 6 personal Full Set ability contract, computed from student-scoped parent facts. Read-only.';
comment on function public.admin_stats_student_reading_category_ability_v2(
  uuid, text, text, text, date, date
) is
  'Phase 6 personal material category contract, computed from student-scoped first/all/latest facts. Read-only.';
comment on function public.admin_stats_student_full_set_type_ability_v2(uuid, date, date) is
  'Phase 6 personal Full Set child-type contract, with the expected occurrence scan restricted to the student first sets. Read-only.';
comment on function public.admin_stats_student_weak_items_v2(
  uuid, date, date, text, integer, integer
) is
  'Phase 6 paged personal weak object contract, computed from student-scoped facts. Read-only.';
comment on function public.admin_stats_student_practice_history_v2(
  uuid, date, date, text, integer, integer
) is
  'Phase 6 paged personal practice history contract, computed from student-scoped facts. Read-only.';

notify pgrst, 'reload schema';

commit;
