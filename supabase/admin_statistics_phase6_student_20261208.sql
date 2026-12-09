-- TPS Admin Statistics Phase 6 - unified student statistics read-only RPCs
--
-- MANUAL, additive, read-only migration. Apply only after Phase 1-5 have been
-- installed. Do NOT run it automatically.
--
-- Scope:
--   * personal cumulative practice volume and reliable elapsed time;
--   * first/all/latest personal ability for BAS / CTW / RDL / RAP;
--   * first/all/latest Full Set ability keyed by student_id + full_set_id;
--   * personal material category analysis that follows the ability mode;
--   * personal BAS grammar and RAP question-category analysis using existing
--     all-valid-answer specialty scopes;
--   * personal Full Set child-type performance using the Phase 4 first-set rule;
--   * paged personal weak practice objects and paged personal practice history.
--
-- Boundaries:
--   * PostgreSQL real-time aggregation only; no cache table, trigger,
--     materialized view, index or pre-aggregation is added here.
--   * All functions are STABLE, SECURITY INVOKER, use an empty search_path and
--     are executable only by service_role.
--   * Phase 1-5 statistical rules are reused, not modified. In particular the
--     first/latest identity views are consumed before the date range is applied.
--   * Full Set parent attempts are counted once by the practice summary and are
--     never mixed with Full Set child group counts. Child groups are shown only
--     as an informational count inside the Full Set record.
--   * Practice history excludes Full Set child groups so the parent completion
--     is not repeated as several independent practices.
--   * Personal weak objects use all valid practice in the selected range and do
--     not follow the first/all/latest ability mode; this is the minimal rule
--     consistent with the existing all-answer error analysis.

begin;

-- ---------------------------------------------------------------------------
-- 0. Production-shape guards
-- ---------------------------------------------------------------------------
do $guard$
begin
  if to_regclass('public.admin_statistics_students') is null
     or to_regclass('public.admin_statistics_group_attempts_resolved') is null
     or to_regclass('public.admin_statistics_group_first_attempts') is null
     or to_regclass('public.admin_statistics_group_latest_attempts') is null
     or to_regclass('public.admin_statistics_answer_facts') is null
     or to_regclass('public.admin_statistics_full_set_attempts') is null
     or to_regclass('public.admin_statistics_full_set_first_attempts') is null
     or to_regclass('public.admin_statistics_full_set_first_group_attempts') is null
     or to_regclass('public.admin_statistics_specialty_sessions') is null
     or to_regclass('public.practice_items') is null
     or to_regclass('public.questions') is null
     or to_regclass('public.reading_logical_items') is null
     or to_regclass('public.reading_questions') is null
     or to_regclass('public.reading_materials') is null
     or to_regclass('public.reading_source_occurrences') is null
     or to_regprocedure('public.admin_statistics_grammar_tags(text)') is null then
    raise exception 'TPS_ADMIN_STATS_PHASE6_REQUIRED_OBJECT_MISSING';
  end if;

  if exists (
    select 1
    from (values
      ('admin_statistics_students', 'student_id'),
      ('admin_statistics_students', 'full_name'),
      ('admin_statistics_students', 'email'),
      ('admin_statistics_students', 'created_at'),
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
      ('admin_statistics_group_first_attempts', 'group_attempt_id'),
      ('admin_statistics_group_first_attempts', 'source_kind'),
      ('admin_statistics_group_first_attempts', 'practice_type'),
      ('admin_statistics_group_first_attempts', 'student_id'),
      ('admin_statistics_group_first_attempts', 'item_id'),
      ('admin_statistics_group_first_attempts', 'completed_at'),
      ('admin_statistics_group_first_attempts', 'elapsed_seconds'),
      ('admin_statistics_group_first_attempts', 'elapsed_seconds_complete'),
      ('admin_statistics_group_first_attempts', 'effective_correct'),
      ('admin_statistics_group_first_attempts', 'effective_total'),
      ('admin_statistics_group_first_attempts', 'effective_accuracy'),
      ('admin_statistics_group_latest_attempts', 'group_attempt_id'),
      ('admin_statistics_group_latest_attempts', 'source_kind'),
      ('admin_statistics_group_latest_attempts', 'practice_type'),
      ('admin_statistics_group_latest_attempts', 'student_id'),
      ('admin_statistics_group_latest_attempts', 'item_id'),
      ('admin_statistics_group_latest_attempts', 'completed_at'),
      ('admin_statistics_group_latest_attempts', 'elapsed_seconds'),
      ('admin_statistics_group_latest_attempts', 'elapsed_seconds_complete'),
      ('admin_statistics_group_latest_attempts', 'effective_correct'),
      ('admin_statistics_group_latest_attempts', 'effective_total'),
      ('admin_statistics_group_latest_attempts', 'effective_accuracy'),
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
      ('admin_statistics_full_set_first_attempts', 'full_set_attempt_id'),
      ('admin_statistics_full_set_first_attempts', 'student_id'),
      ('admin_statistics_full_set_first_attempts', 'full_set_id'),
      ('admin_statistics_full_set_first_attempts', 'completed_at'),
      ('admin_statistics_full_set_first_attempts', 'total_correct'),
      ('admin_statistics_full_set_first_attempts', 'total_points'),
      ('admin_statistics_full_set_first_attempts', 'accuracy'),
      ('admin_statistics_full_set_first_attempts', 'practice_elapsed_seconds'),
      ('admin_statistics_full_set_first_attempts', 'practice_elapsed_complete'),
      ('admin_statistics_full_set_first_group_attempts', 'full_set_attempt_id'),
      ('admin_statistics_full_set_first_group_attempts', 'practice_type'),
      ('admin_statistics_full_set_first_group_attempts', 'occurrence_id'),
      ('admin_statistics_full_set_first_group_attempts', 'item_id'),
      ('admin_statistics_full_set_first_group_attempts', 'effective_total'),
      ('admin_statistics_full_set_first_group_attempts', 'effective_correct'),
      ('admin_statistics_full_set_first_group_attempts', 'effective_accuracy'),
      ('admin_statistics_specialty_sessions', 'practice_id'),
      ('admin_statistics_specialty_sessions', 'specialty_kind'),
      ('admin_statistics_specialty_sessions', 'student_id'),
      ('admin_statistics_specialty_sessions', 'category'),
      ('admin_statistics_specialty_sessions', 'elapsed_seconds'),
      ('admin_statistics_specialty_sessions', 'correct_points'),
      ('admin_statistics_specialty_sessions', 'total_points'),
      ('admin_statistics_specialty_sessions', 'accuracy'),
      ('admin_statistics_specialty_sessions', 'completed_at'),
      ('practice_items', 'item_id'),
      ('practice_items', 'display_number'),
      ('practice_items', 'display_title'),
      ('questions', 'question_id'),
      ('questions', 'prompt'),
      ('questions', 'grammar_tags_text'),
      ('reading_logical_items', 'logical_item_id'),
      ('reading_logical_items', 'module'),
      ('reading_logical_items', 'title'),
      ('reading_logical_items', 'catalog_category'),
      ('reading_logical_items', 'scored_item_count'),
      ('reading_questions', 'question_id'),
      ('reading_questions', 'logical_item_id'),
      ('reading_questions', 'module'),
      ('reading_questions', 'stem'),
      ('reading_questions', 'question_category'),
      ('reading_questions', 'material_id'),
      ('reading_materials', 'material_id'),
      ('reading_materials', 'material_type'),
      ('reading_source_occurrences', 'occurrence_id'),
      ('reading_source_occurrences', 'logical_item_id'),
      ('reading_source_occurrences', 'occurrence_date'),
      ('reading_source_occurrences', 'source_label')
    ) required(table_name, column_name)
    where not exists (
      select 1
      from information_schema.columns column_row
      where column_row.table_schema = 'public'
        and column_row.table_name = required.table_name
        and column_row.column_name = required.column_name
    )
  ) then
    raise exception 'TPS_ADMIN_STATS_PHASE6_REQUIRED_COLUMN_MISSING';
  end if;
end;
$guard$;

-- ---------------------------------------------------------------------------
-- 1. Personal cumulative practice summary
-- ---------------------------------------------------------------------------
-- One row per bucket:
--   bas | ctw | rdl | rap   complete independent / formal group attempts
--   full_set                complete Full Set parent attempts (counted once)
--   full_set_internal       child groups already contained in the parent record
--   bas_grammar | rap_category   specialty practice sessions
--   total                   independent groups + Full Set parents + specialty
-- Reliable elapsed time is summed separately from practice count: a record
-- without reliable timing is still counted, and never treated as 0 seconds.
create or replace function public.admin_stats_student_practice_summary(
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
    from public.admin_statistics_group_attempts_resolved fact
    where fact.student_id = p_student_id
      and fact.is_complete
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
    from public.admin_statistics_full_set_attempts attempt
    where attempt.student_id = p_student_id
      and attempt.is_complete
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
    from public.admin_statistics_group_attempts_resolved fact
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
-- 2. Personal main ability summary (BAS / CTW / RDL / RAP)
-- ---------------------------------------------------------------------------
-- First/latest identities are selected by the Phase 1 views over the full
-- history and only then filtered by the requested Beijing date range. A first
-- or latest record without a valid score stays in sample_count but contributes
-- no correct/total points and is not replaced by another attempt.
create or replace function public.admin_stats_student_ability_summary(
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
    from public.admin_statistics_group_first_attempts selected_row
    where v_selection = 'first'
      and selected_row.student_id = p_student_id
      and selected_row.source_kind in ('bas_formal', 'reading_independent', 'reading_full_set')
      and (p_from is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date <= p_to)

    union all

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
    from public.admin_statistics_group_latest_attempts selected_row
    where v_selection = 'latest'
      and selected_row.student_id = p_student_id
      and selected_row.source_kind in ('bas_formal', 'reading_independent', 'reading_full_set')
      and (p_from is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date <= p_to)

    union all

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
    from public.admin_statistics_group_attempts_resolved selected_row
    where v_selection = 'all'
      and selected_row.student_id = p_student_id
      and selected_row.is_complete
      and selected_row.source_kind in ('bas_formal', 'reading_independent', 'reading_full_set')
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
-- 3. Personal Full Set ability (student_id + full_set_id identity)
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_student_full_set_ability(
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
    from public.admin_statistics_full_set_first_attempts selected_row
    where v_selection = 'first'
      and selected_row.student_id = p_student_id
      and selected_row.full_set_id is not null
      and (p_from is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date <= p_to)

    union all

    select
      latest_row.full_set_id,
      latest_row.completed_at,
      latest_row.total_correct,
      latest_row.total_points,
      latest_row.accuracy,
      latest_row.practice_elapsed_seconds,
      coalesce(
        latest_row.practice_elapsed_complete
          and latest_row.practice_elapsed_seconds is not null,
        false
      ) as elapsed_reliable
    from (
      select distinct on (attempt.full_set_id)
        attempt.full_set_id,
        attempt.completed_at,
        attempt.total_correct,
        attempt.total_points,
        attempt.accuracy,
        attempt.practice_elapsed_seconds,
        attempt.practice_elapsed_complete
      from public.admin_statistics_full_set_attempts attempt
      where v_selection = 'latest'
        and attempt.student_id = p_student_id
        and attempt.is_complete
        and attempt.full_set_id is not null
      order by
        attempt.full_set_id,
        attempt.completed_at desc nulls last,
        attempt.full_set_attempt_id desc
    ) latest_row
    where v_selection = 'latest'
      and (p_from is null
        or (latest_row.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (latest_row.completed_at at time zone 'Asia/Shanghai')::date <= p_to)

    union all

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
    from public.admin_statistics_full_set_attempts selected_row
    where v_selection = 'all'
      and selected_row.student_id = p_student_id
      and selected_row.is_complete
      and selected_row.full_set_id is not null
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
-- 4. Personal material category ability (follows the ability mode)
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_student_reading_category_ability(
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
    from public.admin_statistics_group_first_attempts selected_row
    where v_selection = 'first'
      and selected_row.student_id = p_student_id
      and selected_row.practice_type = v_practice_type
      and selected_row.source_kind in ('reading_independent', 'reading_full_set')
      and (p_from is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date <= p_to)

    union all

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
    from public.admin_statistics_group_latest_attempts selected_row
    where v_selection = 'latest'
      and selected_row.student_id = p_student_id
      and selected_row.practice_type = v_practice_type
      and selected_row.source_kind in ('reading_independent', 'reading_full_set')
      and (p_from is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (selected_row.completed_at at time zone 'Asia/Shanghai')::date <= p_to)

    union all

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
    from public.admin_statistics_group_attempts_resolved selected_row
    where v_selection = 'all'
      and selected_row.student_id = p_student_id
      and selected_row.is_complete
      and selected_row.practice_type = v_practice_type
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
-- 5. Personal Full Set child-type performance (Phase 4 first-set rule)
-- ---------------------------------------------------------------------------
-- Mirrors admin_stats_full_set_type_performance for one student: only the
-- student's first complete attempt per full_set_id, and only when the expected
-- child groups and points exactly match, is counted.
create or replace function public.admin_stats_student_full_set_type_ability(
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
    from public.admin_statistics_full_set_first_attempts first_attempt
    where first_attempt.student_id = p_student_id
      and (p_from is null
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
  ),
  expected_groups as materialized (
    select distinct
      source_group.full_set_id,
      source_group.occurrence_id,
      source_group.logical_item_id as item_id,
      item.module as practice_type,
      item.scored_item_count as expected_points
    from source_groups source_group
    join universe
      on universe.full_set_id = source_group.full_set_id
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
    from public.admin_statistics_full_set_first_group_attempts group_attempt
    join first_sets first_set
      on first_set.full_set_attempt_id = group_attempt.full_set_attempt_id
    where group_attempt.practice_type in ('ctw', 'rdl', 'rap')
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
-- 6. Personal BAS grammar category ability (all valid single-question answers)
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_student_grammar_categories(
  p_student_id uuid,
  p_from date default null,
  p_to date default null
)
returns table (
  category text,
  valid_answers bigint,
  correct_answers bigint,
  sampled_item_count bigint,
  sampled_question_count bigint,
  accuracy numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with
  answer_rows as (
    select
      fact.item_id,
      fact.question_identity,
      fact.is_correct,
      tag.category
    from public.admin_statistics_answer_facts fact
    join public.questions question
      on question.question_id::text = fact.question_id
    cross join lateral unnest(
      public.admin_statistics_grammar_tags(question.grammar_tags_text)
    ) tag(category)
    where fact.student_id = p_student_id
      and fact.source_kind in ('bas_formal', 'bas_grammar')
      and fact.identity_reliable
      and fact.is_valid_sample
      and fact.group_completed_at is not null
      and (p_from is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  )
  select
    answer_rows.category,
    count(*)::bigint as valid_answers,
    count(*) filter (where answer_rows.is_correct)::bigint as correct_answers,
    count(distinct answer_rows.item_id)::bigint as sampled_item_count,
    count(distinct (answer_rows.item_id || '|' || answer_rows.question_identity))::bigint
      as sampled_question_count,
    round(count(*) filter (where answer_rows.is_correct)::numeric / count(*), 6)
      as accuracy
  from answer_rows
  group by answer_rows.category
  having count(*) > 0
  order by
    round(count(*) filter (where answer_rows.is_correct)::numeric / count(*), 6) asc,
    count(*) desc,
    answer_rows.category asc;
$$;

-- ---------------------------------------------------------------------------
-- 7. Personal RAP question-category ability (all valid single-question answers)
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_student_rap_question_categories(
  p_student_id uuid,
  p_from date default null,
  p_to date default null
)
returns table (
  category text,
  valid_answers bigint,
  correct_answers bigint,
  sampled_item_count bigint,
  sampled_question_count bigint,
  accuracy numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with
  answer_rows as (
    select
      fact.item_id,
      fact.question_identity,
      fact.is_correct,
      nullif(btrim(fact.question_category), '') as category
    from public.admin_statistics_answer_facts fact
    where fact.student_id = p_student_id
      and fact.practice_type = 'rap'
      and fact.source_kind in ('reading_independent', 'reading_full_set', 'rap_category')
      and fact.identity_reliable
      and fact.is_valid_sample
      and fact.group_completed_at is not null
      and (p_from is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  )
  select
    answer_rows.category,
    count(*)::bigint as valid_answers,
    count(*) filter (where answer_rows.is_correct)::bigint as correct_answers,
    count(distinct answer_rows.item_id)::bigint as sampled_item_count,
    count(distinct (answer_rows.item_id || '|' || answer_rows.question_identity))::bigint
      as sampled_question_count,
    round(count(*) filter (where answer_rows.is_correct)::numeric / count(*), 6)
      as accuracy
  from answer_rows
  where answer_rows.category is not null
  group by answer_rows.category
  having count(*) > 0
  order by
    round(count(*) filter (where answer_rows.is_correct)::numeric / count(*), 6) asc,
    count(*) desc,
    answer_rows.category asc;
$$;

-- ---------------------------------------------------------------------------
-- 8. Personal weak practice objects (paged, all valid samples, no 5-student gate)
-- ---------------------------------------------------------------------------
-- Units follow the existing statistical unit:
--   bas_question    one logical BAS question
--   reading_material one logical CTW/RDL/RAP material
--   rap_question    one RAP single question (question category included)
-- Sorted by ascending accuracy, then larger sample count. The sample count is
-- always returned so a one-sample 0% result cannot be read as stable ability.
create or replace function public.admin_stats_student_weak_items(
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
    from public.admin_statistics_group_attempts_resolved fact
    where fact.student_id = p_student_id
      and fact.is_complete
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
-- 9. Personal practice history (paged, repeats retained, Full Set parent once)
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_student_practice_history(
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
    from public.admin_statistics_group_attempts_resolved fact
    left join public.practice_items bas_item
      on bas_item.item_id::text = fact.item_id
     and fact.source_kind = 'bas_formal'
    left join public.reading_logical_items reading_item
      on reading_item.logical_item_id = fact.item_id
     and fact.source_kind = 'reading_independent'
    where fact.student_id = p_student_id
      and fact.is_complete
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
    from public.admin_statistics_full_set_attempts attempt
    where attempt.student_id = p_student_id
      and attempt.is_complete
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
-- 10. Permissions: service_role only
-- ---------------------------------------------------------------------------
revoke all on function public.admin_stats_student_practice_summary(uuid, date, date)
  from public, anon, authenticated;
revoke all on function public.admin_stats_student_ability_summary(uuid, text, date, date)
  from public, anon, authenticated;
revoke all on function public.admin_stats_student_full_set_ability(uuid, text, date, date)
  from public, anon, authenticated;
revoke all on function public.admin_stats_student_reading_category_ability(
  uuid, text, text, text, date, date
) from public, anon, authenticated;
revoke all on function public.admin_stats_student_full_set_type_ability(uuid, date, date)
  from public, anon, authenticated;
revoke all on function public.admin_stats_student_grammar_categories(uuid, date, date)
  from public, anon, authenticated;
revoke all on function public.admin_stats_student_rap_question_categories(uuid, date, date)
  from public, anon, authenticated;
revoke all on function public.admin_stats_student_weak_items(
  uuid, date, date, text, integer, integer
) from public, anon, authenticated;
revoke all on function public.admin_stats_student_practice_history(
  uuid, date, date, text, integer, integer
) from public, anon, authenticated;

grant execute on function public.admin_stats_student_practice_summary(uuid, date, date)
  to service_role;
grant execute on function public.admin_stats_student_ability_summary(uuid, text, date, date)
  to service_role;
grant execute on function public.admin_stats_student_full_set_ability(uuid, text, date, date)
  to service_role;
grant execute on function public.admin_stats_student_reading_category_ability(
  uuid, text, text, text, date, date
) to service_role;
grant execute on function public.admin_stats_student_full_set_type_ability(uuid, date, date)
  to service_role;
grant execute on function public.admin_stats_student_grammar_categories(uuid, date, date)
  to service_role;
grant execute on function public.admin_stats_student_rap_question_categories(uuid, date, date)
  to service_role;
grant execute on function public.admin_stats_student_weak_items(
  uuid, date, date, text, integer, integer
) to service_role;
grant execute on function public.admin_stats_student_practice_history(
  uuid, date, date, text, integer, integer
) to service_role;

comment on function public.admin_stats_student_practice_summary(uuid, date, date) is
  'Personal cumulative practice buckets: independent groups, Full Set parent (counted once), Full Set child count under the parent completion date (informational), specialty and total. Reliable elapsed time and practice count are reported separately; distinct Full Set count uses full_set_id. Read-only.';

comment on function public.admin_stats_student_ability_summary(uuid, text, date, date) is
  'Personal BAS/CTW/RDL/RAP ability for first/all/latest. First/latest identity comes from Phase 1 views before the range; missing valid scores are not replaced. Read-only.';

comment on function public.admin_stats_student_full_set_ability(uuid, text, date, date) is
  'Personal Full Set ability keyed by student_id + full_set_id for first/all/latest; latest is selected over full history before the range. Records without a reliable full_set_id are excluded from set ability rather than merged into a synthetic set. Read-only.';

comment on function public.admin_stats_student_reading_category_ability(
  uuid, text, text, text, date, date
) is
  'Personal Reading material category ability. Material categories follow the same first/all/latest selection as main ability; unknown category is shown as 未分类. Read-only.';

comment on function public.admin_stats_student_full_set_type_ability(uuid, date, date) is
  'Personal CTW/RDL/RAP child-type performance inside the first complete Full Set per full_set_id, using the Phase 4 expected-group validation. Read-only.';

comment on function public.admin_stats_student_grammar_categories(uuid, date, date) is
  'Personal BAS grammar categories from all valid single-question answers (formal + grammar specialty), without the global 5-student gate. Read-only.';

comment on function public.admin_stats_student_rap_question_categories(uuid, date, date) is
  'Personal RAP question categories from all valid single-question answers (independent + Full Set + RAP specialty), without the global 5-student gate. Read-only.';

comment on function public.admin_stats_student_weak_items(
  uuid, date, date, text, integer, integer
) is
  'Paged personal weak objects: BAS question, CTW/RDL/RAP material and RAP question. Uses all valid practice in range, never the global 5-student gate, excludes 100% correct objects, always returns sample size and orders by a complete logical identity. Read-only.';

comment on function public.admin_stats_student_practice_history(
  uuid, date, date, text, integer, integer
) is
  'Paged personal practice history with repeated attempts retained, Full Set child groups folded into the parent completion, and category/specialty filters. Read-only.';

notify pgrst, 'reload schema';

commit;
