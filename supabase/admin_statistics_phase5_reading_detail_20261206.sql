-- TPS Admin Statistics Phase 5 - Reading material / question / Full Set detail
--
-- MANUAL, additive, read-only. Do NOT run this migration automatically.
--
-- Apply after:
--   * the three Phase 1 migrations
--   * admin_statistics_phase2_grammar_20261201.sql
--   * admin_statistics_phase3_set_detail_20261205.sql
--   * admin_statistics_phase4_reading_20261205.sql
--
-- Scope:
--   * First-practice elapsed time for one logical Reading material.
--   * Single-question detail for a material-first sample scope and for the
--     Phase 4 RAP question-category scope (including RAP specialty answers).
--   * Wrong-answer groups and the paged student list behind one group. Correct
--     answers, unparseable answers and invalid samples are removed BEFORE
--     grouping, ordering, total counting and pagination.
--   * Child-group performance inside each student's first complete Full Set,
--     keeping the Phase 4 identity/count/points completeness rules.
--
-- Reused, already accepted objects:
--   * admin_statistics_group_first_attempts
--   * admin_statistics_answer_facts
--   * admin_statistics_full_set_first_attempts
--   * admin_statistics_full_set_first_group_attempts
--   * admin_statistics_students
--   * reading_logical_items / reading_source_occurrences
--
-- Statistical boundaries:
--   * Material first identity is fixed by the Phase 1 view over the FULL
--     history before a date range is applied. Independent material practice and
--     Full Set child groups share that identity.
--   * Material detail never includes RAP specialty practice or corrections.
--   * RAP question-category detail mirrors the Phase 4 single-question ranking:
--     independent, Full Set and RAP specialty answers, current question category
--     labels, valid graded samples only.
--   * Error "first" scope is the answer rows inside the student's first material
--     practice. It never searches a different historical first answer per point.
--   * Error "all" scope includes every valid graded answer in range. RAP
--     specialty answers are included only for RAP. Corrections never enter.
--   * Full Set group detail uses only the child groups of that student's first
--     complete Full Set. A later Full Set or independent material practice never
--     fills a missing child group.
--
-- No tables, indexes, materialized views, triggers or historical rows change.
-- No Phase 1/2/3/4 function is replaced.

begin;

do $guard$
begin
  if to_regclass('public.reading_logical_items') is null
     or to_regclass('public.reading_source_occurrences') is null
     or to_regclass('public.reading_questions') is null
     or to_regclass('public.admin_statistics_students') is null
     or to_regclass('public.admin_statistics_group_first_attempts') is null
     or to_regclass('public.admin_statistics_answer_facts') is null
     or to_regclass('public.admin_statistics_full_set_first_attempts') is null
     or to_regclass('public.admin_statistics_full_set_first_group_attempts') is null
     or to_regprocedure('public.admin_stats_group_activity(uuid[],text[],text[],text[],date,date,text,integer,integer)') is null
     or to_regprocedure('public.admin_stats_question_performance(uuid[],text[],text[],text[],date,date,text,boolean,text[])') is null
     or to_regprocedure('public.admin_stats_full_set_ranking(text[],date,date,text,boolean,integer,integer,integer)') is null
     or to_regprocedure('public.admin_stats_full_set_type_performance(text[],date,date)') is null then
    raise exception 'TPS_ADMIN_STATS_PHASE5_REQUIRED_OBJECT_MISSING';
  end if;
end;
$guard$;

do $guard$
begin
  if exists (
    select 1
    from (values
      ('reading_logical_items', 'logical_item_id'),
      ('reading_logical_items', 'module'),
      ('reading_logical_items', 'scored_item_count'),
      ('reading_source_occurrences', 'occurrence_id'),
      ('reading_source_occurrences', 'logical_item_id'),
      ('reading_source_occurrences', 'source_label'),
      ('reading_source_occurrences', 'occurrence_date'),
      ('reading_source_occurrences', 'source_module'),
      ('reading_source_occurrences', 'source_order'),
      ('reading_source_occurrences', 'source_question_start'),
      ('reading_source_occurrences', 'source_question_end'),
      ('admin_statistics_students', 'student_id'),
      ('admin_statistics_students', 'full_name'),
      ('admin_statistics_students', 'email'),
      ('admin_statistics_group_first_attempts', 'group_attempt_id'),
      ('admin_statistics_group_first_attempts', 'item_id'),
      ('admin_statistics_group_first_attempts', 'practice_type'),
      ('admin_statistics_group_first_attempts', 'source_kind'),
      ('admin_statistics_group_first_attempts', 'completed_at'),
      ('admin_statistics_group_first_attempts', 'elapsed_seconds'),
      ('admin_statistics_group_first_attempts', 'elapsed_seconds_complete'),
      ('admin_statistics_full_set_first_attempts', 'full_set_attempt_id'),
      ('admin_statistics_full_set_first_attempts', 'student_id'),
      ('admin_statistics_full_set_first_attempts', 'full_set_id'),
      ('admin_statistics_full_set_first_attempts', 'completed_at'),
      ('admin_statistics_full_set_first_group_attempts', 'full_set_attempt_id'),
      ('admin_statistics_full_set_first_group_attempts', 'occurrence_id'),
      ('admin_statistics_full_set_first_group_attempts', 'item_id'),
      ('admin_statistics_full_set_first_group_attempts', 'practice_type'),
      ('admin_statistics_full_set_first_group_attempts', 'effective_correct'),
      ('admin_statistics_full_set_first_group_attempts', 'effective_total'),
      ('admin_statistics_full_set_first_group_attempts', 'effective_accuracy'),
      ('admin_statistics_answer_facts', 'student_id'),
      ('admin_statistics_answer_facts', 'item_id'),
      ('admin_statistics_answer_facts', 'group_attempt_id'),
      ('admin_statistics_answer_facts', 'question_id'),
      ('admin_statistics_answer_facts', 'question_identity'),
      ('admin_statistics_answer_facts', 'point_identity'),
      ('admin_statistics_answer_facts', 'question_order'),
      ('admin_statistics_answer_facts', 'point_order'),
      ('admin_statistics_answer_facts', 'practice_type'),
      ('admin_statistics_answer_facts', 'source_kind'),
      ('admin_statistics_answer_facts', 'is_valid_sample'),
      ('admin_statistics_answer_facts', 'is_correct'),
      ('admin_statistics_answer_facts', 'is_graded'),
      ('admin_statistics_answer_facts', 'is_answered'),
      ('admin_statistics_answer_facts', 'identity_reliable'),
      ('admin_statistics_answer_facts', 'answer_group_key'),
      ('admin_statistics_answer_facts', 'raw_answer'),
      ('admin_statistics_answer_facts', 'answer_kind'),
      ('admin_statistics_answer_facts', 'question_category'),
      ('admin_statistics_answer_facts', 'group_completed_at')
    ) required(table_name, column_name)
    where not exists (
      select 1
      from information_schema.columns existing
      where existing.table_schema = 'public'
        and existing.table_name = required.table_name
        and existing.column_name = required.column_name
    )
  ) then
    raise exception 'TPS_ADMIN_STATS_PHASE5_REQUIRED_COLUMN_MISSING';
  end if;
end;
$guard$;

-- ---------------------------------------------------------------------------
-- 1. First-practice elapsed time for one logical Reading material
-- ---------------------------------------------------------------------------
-- Identity is already fixed over full history by group_first_attempts. The time
-- range only removes first attempts completed outside the selected range; a
-- later attempt is never substituted when the first attempt has no valid
-- elapsed time. Full Set child groups expose elapsed time only when every
-- question of the group was timed and the answer count matches expected points.
create or replace function public.admin_stats_reading_material_first_elapsed(
  p_item_id text,
  p_practice_type text,
  p_from date default null,
  p_to date default null
)
returns table (
  first_timed_students bigint,
  first_elapsed_seconds bigint,
  first_average_elapsed_seconds numeric
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_practice_type text := lower(btrim(coalesce(p_practice_type, '')));
begin
  if nullif(btrim(coalesce(p_item_id, '')), '') is null then
    raise exception using errcode = '22023', message = 'READING_ITEM_REQUIRED';
  end if;
  if v_practice_type not in ('ctw', 'rdl', 'rap') then
    raise exception using errcode = '22023', message = 'INVALID_READING_PRACTICE_TYPE';
  end if;

  return query
  with first_timed as (
    select
      first_attempt.elapsed_seconds
    from public.admin_statistics_group_first_attempts first_attempt
    where first_attempt.item_id = p_item_id
      and first_attempt.practice_type = v_practice_type
      and first_attempt.source_kind in ('reading_independent', 'reading_full_set')
      and first_attempt.elapsed_seconds is not null
      and first_attempt.elapsed_seconds_complete
      and (p_from is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  )
  select
    count(*)::bigint as first_timed_students,
    coalesce(sum(first_timed.elapsed_seconds), 0)::bigint as first_elapsed_seconds,
    case
      when count(*) > 0 then round(avg(first_timed.elapsed_seconds)::numeric, 0)
      else null
    end as first_average_elapsed_seconds
  from first_timed;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Single-question detail for one logical Reading material
-- ---------------------------------------------------------------------------
-- sample_context = 'material':
--   * only the answer rows inside each student's first complete material
--     practice over full history (independent or Full Set child group);
--   * the range filters that first practice's completion date;
--   * specialty practice and corrections never enter.
--
-- sample_context = 'rap_category':
--   * mirrors the Phase 4 RAP question ranking: independent, Full Set and RAP
--     specialty answers with a non-empty current question category;
--   * accuracy_rank is computed over the WHOLE category before the target is
--     selected, so it equals the source ranking row;
--   * the five-student threshold uses distinct valid students.
--
-- Coverage columns (answer rows, unanswered, ungraded, unparseable wrong) are
-- extra read-only context and never enter accuracy or rank.
create or replace function public.admin_stats_reading_question_detail(
  p_item_id text,
  p_point_identity text,
  p_practice_type text,
  p_context text default 'material',
  p_category text default null,
  p_from date default null,
  p_to date default null,
  p_min_students integer default 5
)
returns table (
  item_id text,
  point_identity text,
  question_identity text,
  question_order integer,
  point_order integer,
  sample_context text,
  category text,
  valid_answers bigint,
  correct_answers bigint,
  wrong_answers bigint,
  student_count bigint,
  accuracy numeric,
  accuracy_rank integer,
  answer_rows bigint,
  unanswered_answers bigint,
  ungraded_answers bigint,
  unparseable_wrong_answers bigint,
  first_sample_students bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_practice_type text := lower(btrim(coalesce(p_practice_type, '')));
  v_context text := lower(btrim(coalesce(p_context, 'material')));
  v_category text := nullif(btrim(coalesce(p_category, '')), '');
  v_min_students integer := greatest(coalesce(p_min_students, 5), 1);
begin
  if nullif(btrim(coalesce(p_item_id, '')), '') is null
     or nullif(btrim(coalesce(p_point_identity, '')), '') is null then
    raise exception using errcode = '22023', message = 'ITEM_AND_POINT_REQUIRED';
  end if;
  if v_practice_type not in ('ctw', 'rdl', 'rap') then
    raise exception using errcode = '22023', message = 'INVALID_READING_PRACTICE_TYPE';
  end if;
  if v_context not in ('material', 'rap_category') then
    raise exception using errcode = '22023', message = 'INVALID_READING_QUESTION_CONTEXT';
  end if;
  if v_context = 'rap_category'
     and (v_practice_type <> 'rap' or v_category is null) then
    raise exception using errcode = '22023', message = 'RAP_CATEGORY_REQUIRED';
  end if;

  if v_context = 'material' then
    return query
    with
    scope_rows as materialized (
      select
        fact.is_valid_sample,
        fact.is_correct,
        fact.answer_group_key,
        fact.is_answered,
        fact.is_graded,
        fact.question_id,
        fact.question_identity,
        fact.question_order,
        fact.point_order,
        fact.student_id
      from public.admin_statistics_answer_facts fact
      join public.admin_statistics_group_first_attempts first_attempt
        on first_attempt.group_attempt_id = fact.group_attempt_id
      where fact.identity_reliable
        and fact.item_id = p_item_id
        and fact.point_identity = p_point_identity
        and fact.practice_type = v_practice_type
        and fact.source_kind in ('reading_independent', 'reading_full_set')
        and (p_from is null
          or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
        and (p_to is null
          or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
    ),
    coverage as (
      select
        count(*)::bigint as answer_rows,
        count(*) filter (where not scope.is_answered)::bigint as unanswered_answers,
        count(*) filter (where not scope.is_graded)::bigint as ungraded_answers,
        count(*) filter (
          where scope.is_valid_sample
            and scope.is_correct = false
            and scope.answer_group_key is null
        )::bigint as unparseable_wrong_answers
      from scope_rows scope
    ),
    valid as (
      select
        count(*) filter (where scope.is_valid_sample)::bigint as valid_answers,
        count(*) filter (
          where scope.is_valid_sample and scope.is_correct
        )::bigint as correct_answers,
        count(*) filter (
          where scope.is_valid_sample and scope.is_correct = false
        )::bigint as wrong_answers,
        count(distinct scope.student_id) filter (
          where scope.is_valid_sample
        )::bigint as student_count,
        min(scope.question_id) as question_id,
        min(scope.question_identity) as question_identity,
        min(scope.question_order)::integer as question_order,
        min(scope.point_order)::integer as point_order
      from scope_rows scope
    ),
    first_sample as (
      select count(*)::bigint as first_sample_students
      from public.admin_statistics_group_first_attempts first_attempt
      where first_attempt.item_id = p_item_id
        and first_attempt.practice_type = v_practice_type
        and first_attempt.source_kind in ('reading_independent', 'reading_full_set')
        and (p_from is null
          or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
        and (p_to is null
          or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
    )
    select
      p_item_id,
      p_point_identity,
      coalesce(
        valid.question_identity,
        case
          when p_point_identity ~ '^q:[^:]+:.+$'
            then split_part(p_point_identity, ':', 1)
              || ':' || split_part(p_point_identity, ':', 2)
          else p_point_identity
        end
      ),
      valid.question_order,
      valid.point_order,
      v_context,
      null::text,
      coalesce(valid.valid_answers, 0)::bigint,
      coalesce(valid.correct_answers, 0)::bigint,
      coalesce(valid.wrong_answers, 0)::bigint,
      coalesce(valid.student_count, 0)::bigint,
      case
        when coalesce(valid.valid_answers, 0) > 0
          then round(valid.correct_answers::numeric / valid.valid_answers, 6)
        else null
      end,
      null::integer,
      coalesce(coverage.answer_rows, 0)::bigint,
      coalesce(coverage.unanswered_answers, 0)::bigint,
      coalesce(coverage.ungraded_answers, 0)::bigint,
      coalesce(coverage.unparseable_wrong_answers, 0)::bigint,
      coalesce(first_sample.first_sample_students, 0)::bigint
    from valid
    cross join coverage
    cross join first_sample;

    return;
  end if;

  return query
  with
  scope_rows as materialized (
    select
      fact.item_id,
      fact.point_identity,
      fact.question_id,
      fact.question_identity,
      fact.question_order,
      fact.point_order,
      fact.student_id,
      fact.is_valid_sample,
      fact.is_correct,
      fact.answer_group_key,
      fact.is_answered,
      fact.is_graded
    from public.admin_statistics_answer_facts fact
    where fact.practice_type = 'rap'
      and fact.source_kind in (
        'reading_independent', 'reading_full_set', 'rap_category'
      )
      and fact.identity_reliable
      and fact.group_completed_at is not null
      and nullif(btrim(fact.question_category), '') = v_category
      and (p_from is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  valid_grouped as materialized (
    select
      scope.item_id,
      scope.point_identity,
      min(scope.question_id) as question_id,
      min(scope.question_identity) as question_identity,
      min(scope.question_order)::integer as question_order,
      min(scope.point_order)::integer as point_order,
      count(*) filter (where scope.is_valid_sample)::bigint as valid_answers,
      count(*) filter (
        where scope.is_valid_sample and scope.is_correct
      )::bigint as correct_answers,
      count(*) filter (
        where scope.is_valid_sample and scope.is_correct = false
      )::bigint as wrong_answers,
      count(distinct scope.student_id) filter (
        where scope.is_valid_sample
      )::bigint as student_count
    from scope_rows scope
    where scope.is_valid_sample
    group by scope.item_id, scope.point_identity
  ),
  ranked as (
    select
      grouped.*,
      case
        when grouped.valid_answers > 0
          then round(grouped.correct_answers::numeric / grouped.valid_answers, 6)
        else null
      end as accuracy,
      case
        when grouped.student_count >= v_min_students
          then (
            rank() over (
              order by case
                when grouped.student_count >= v_min_students
                  then case
                    when grouped.valid_answers > 0
                      then round(
                        grouped.correct_answers::numeric / grouped.valid_answers,
                        6
                      )
                  end
              end asc nulls last
            )
          )::integer
        else null
      end as accuracy_rank
    from valid_grouped grouped
  ),
  target as (
    select ranked.*
    from ranked
    where ranked.item_id = p_item_id
      and ranked.point_identity = p_point_identity
  ),
  coverage as (
    select
      count(*)::bigint as answer_rows,
      count(*) filter (where not scope.is_answered)::bigint as unanswered_answers,
      count(*) filter (where not scope.is_graded)::bigint as ungraded_answers,
      count(*) filter (
        where scope.is_valid_sample
          and scope.is_correct = false
          and scope.answer_group_key is null
      )::bigint as unparseable_wrong_answers,
      min(scope.question_id) as question_id,
      min(scope.question_identity) as question_identity,
      min(scope.question_order)::integer as question_order,
      min(scope.point_order)::integer as point_order
    from scope_rows scope
    where scope.item_id = p_item_id
      and scope.point_identity = p_point_identity
  )
  select
    p_item_id,
    p_point_identity,
    coalesce(
      target.question_identity,
      coverage.question_identity,
      p_point_identity
    ),
    coalesce(target.question_order, coverage.question_order),
    coalesce(target.point_order, coverage.point_order),
    v_context,
    v_category,
    coalesce(target.valid_answers, 0)::bigint,
    coalesce(target.correct_answers, 0)::bigint,
    coalesce(target.wrong_answers, 0)::bigint,
    coalesce(target.student_count, 0)::bigint,
    target.accuracy,
    target.accuracy_rank,
    coalesce(coverage.answer_rows, 0)::bigint,
    coalesce(coverage.unanswered_answers, 0)::bigint,
    coalesce(coverage.ungraded_answers, 0)::bigint,
    coalesce(coverage.unparseable_wrong_answers, 0)::bigint,
    null::bigint
  from coverage
  left join target on true;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Wrong-answer distribution for one Reading point
-- ---------------------------------------------------------------------------
-- Correct rows, rows whose standardized key is NULL (unparseable), invalid
-- samples and correction practice are removed BEFORE grouping, ordering, total
-- counting and pagination. Participant count is the distinct-student denominator
-- for the same point, range and selection; it includes correct answers and
-- valid unparseable answers but excludes unanswered, ungraded and unreliable
-- identity rows. A student can appear in more than one wrong group.
create or replace function public.admin_stats_reading_error_answers(
  p_item_id text,
  p_point_identity text,
  p_practice_type text,
  p_context text default 'material',
  p_category text default null,
  p_from date default null,
  p_to date default null,
  p_selection text default 'all',
  p_include_specialty boolean default true,
  p_page integer default 1,
  p_page_size integer default 10
)
returns table (
  answer_group_key text,
  answer_kind text,
  raw_answer text,
  raw_variant_count integer,
  answer_count bigint,
  student_count bigint,
  participant_count bigint,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_practice_type text := lower(btrim(coalesce(p_practice_type, '')));
  v_context text := lower(btrim(coalesce(p_context, 'material')));
  v_category text := nullif(btrim(coalesce(p_category, '')), '');
  v_selection text := lower(btrim(coalesce(p_selection, 'all')));
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 10), 1), 50);
begin
  if nullif(btrim(coalesce(p_item_id, '')), '') is null
     or nullif(btrim(coalesce(p_point_identity, '')), '') is null then
    raise exception using errcode = '22023', message = 'ITEM_AND_POINT_REQUIRED';
  end if;
  if v_practice_type not in ('ctw', 'rdl', 'rap') then
    raise exception using errcode = '22023', message = 'INVALID_READING_PRACTICE_TYPE';
  end if;
  if v_context not in ('material', 'rap_category') then
    raise exception using errcode = '22023', message = 'INVALID_READING_QUESTION_CONTEXT';
  end if;
  if v_selection not in ('first', 'all') then
    raise exception using errcode = '22023', message = 'INVALID_ERROR_ANSWER_SELECTION';
  end if;
  if v_context = 'rap_category'
     and (v_practice_type <> 'rap' or v_category is null) then
    raise exception using errcode = '22023', message = 'RAP_CATEGORY_REQUIRED';
  end if;

  return query
  with sample_rows as materialized (
    select
      fact.student_id,
      fact.is_correct,
      fact.answer_kind,
      fact.answer_group_key,
      fact.raw_answer
    from public.admin_statistics_answer_facts fact
    join public.admin_statistics_group_first_attempts first_attempt
      on first_attempt.group_attempt_id = fact.group_attempt_id
    where v_selection = 'first'
      and fact.identity_reliable
      and fact.is_valid_sample
      and fact.item_id = p_item_id
      and fact.point_identity = p_point_identity
      and fact.practice_type = v_practice_type
      and fact.source_kind in ('reading_independent', 'reading_full_set')
      and (v_context <> 'rap_category'
        or nullif(btrim(fact.question_category), '') = v_category)
      and (p_from is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)

    union all

    select
      fact.student_id,
      fact.is_correct,
      fact.answer_kind,
      fact.answer_group_key,
      fact.raw_answer
    from public.admin_statistics_answer_facts fact
    where v_selection = 'all'
      and fact.identity_reliable
      and fact.is_valid_sample
      and fact.item_id = p_item_id
      and fact.point_identity = p_point_identity
      and fact.practice_type = v_practice_type
      and (
        fact.source_kind in ('reading_independent', 'reading_full_set')
        or (
          p_include_specialty
          and v_practice_type = 'rap'
          and fact.source_kind = 'rap_category'
        )
      )
      and (v_context <> 'rap_category'
        or nullif(btrim(fact.question_category), '') = v_category)
      and fact.group_completed_at is not null
      and (p_from is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  participant as (
    select count(distinct sample.student_id)::bigint as participant_count
    from sample_rows sample
  ),
  wrong_rows as (
    select sample.*
    from sample_rows sample
    where sample.is_correct = false
      and sample.answer_group_key is not null
  ),
  grouped as (
    select
      wrong.answer_group_key,
      min(wrong.answer_kind) as answer_kind,
      min(wrong.raw_answer) as raw_answer,
      count(distinct wrong.raw_answer)::integer as raw_variant_count,
      count(*)::bigint as answer_count,
      count(distinct wrong.student_id)::bigint as student_count
    from wrong_rows wrong
    group by wrong.answer_group_key
  ),
  counted as (
    select grouped.*, (count(*) over ())::bigint as total_count
    from grouped
  )
  select
    counted.answer_group_key,
    counted.answer_kind,
    counted.raw_answer,
    counted.raw_variant_count,
    counted.answer_count,
    counted.student_count,
    (select participant.participant_count from participant) as participant_count,
    counted.total_count
  from counted
  order by
    counted.student_count desc,
    counted.answer_count desc,
    counted.answer_group_key asc
  limit v_page_size
  offset ((v_page::bigint - 1) * v_page_size);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Students behind one standardized Reading wrong-answer group
-- ---------------------------------------------------------------------------
-- Uses exactly the same sample scope and standardized wrong-answer key as
-- admin_stats_reading_error_answers. One student appears once with submit_count;
-- total_count is the number of distinct students in that group and therefore
-- equals the distribution row's student_count.
create or replace function public.admin_stats_reading_error_answer_students(
  p_item_id text,
  p_point_identity text,
  p_practice_type text,
  p_answer_group_key text,
  p_context text default 'material',
  p_category text default null,
  p_from date default null,
  p_to date default null,
  p_selection text default 'all',
  p_include_specialty boolean default true,
  p_page integer default 1,
  p_page_size integer default 20
)
returns table (
  student_id uuid,
  display_name text,
  account text,
  submit_count bigint,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_practice_type text := lower(btrim(coalesce(p_practice_type, '')));
  v_context text := lower(btrim(coalesce(p_context, 'material')));
  v_category text := nullif(btrim(coalesce(p_category, '')), '');
  v_selection text := lower(btrim(coalesce(p_selection, 'all')));
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 20), 1), 100);
begin
  if nullif(btrim(coalesce(p_item_id, '')), '') is null
     or nullif(btrim(coalesce(p_point_identity, '')), '') is null
     or nullif(btrim(coalesce(p_answer_group_key, '')), '') is null then
    raise exception using errcode = '22023', message = 'QUESTION_AND_ANSWER_KEY_REQUIRED';
  end if;
  if v_practice_type not in ('ctw', 'rdl', 'rap') then
    raise exception using errcode = '22023', message = 'INVALID_READING_PRACTICE_TYPE';
  end if;
  if v_context not in ('material', 'rap_category') then
    raise exception using errcode = '22023', message = 'INVALID_READING_QUESTION_CONTEXT';
  end if;
  if v_selection not in ('first', 'all') then
    raise exception using errcode = '22023', message = 'INVALID_ERROR_ANSWER_SELECTION';
  end if;
  if v_context = 'rap_category'
     and (v_practice_type <> 'rap' or v_category is null) then
    raise exception using errcode = '22023', message = 'RAP_CATEGORY_REQUIRED';
  end if;

  return query
  with sample_rows as materialized (
    select
      fact.student_id,
      fact.is_correct,
      fact.answer_group_key
    from public.admin_statistics_answer_facts fact
    join public.admin_statistics_group_first_attempts first_attempt
      on first_attempt.group_attempt_id = fact.group_attempt_id
    where v_selection = 'first'
      and fact.identity_reliable
      and fact.is_valid_sample
      and fact.item_id = p_item_id
      and fact.point_identity = p_point_identity
      and fact.practice_type = v_practice_type
      and fact.source_kind in ('reading_independent', 'reading_full_set')
      and (v_context <> 'rap_category'
        or nullif(btrim(fact.question_category), '') = v_category)
      and (p_from is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)

    union all

    select
      fact.student_id,
      fact.is_correct,
      fact.answer_group_key
    from public.admin_statistics_answer_facts fact
    where v_selection = 'all'
      and fact.identity_reliable
      and fact.is_valid_sample
      and fact.item_id = p_item_id
      and fact.point_identity = p_point_identity
      and fact.practice_type = v_practice_type
      and (
        fact.source_kind in ('reading_independent', 'reading_full_set')
        or (
          p_include_specialty
          and v_practice_type = 'rap'
          and fact.source_kind = 'rap_category'
        )
      )
      and (v_context <> 'rap_category'
        or nullif(btrim(fact.question_category), '') = v_category)
      and fact.group_completed_at is not null
      and (p_from is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  grouped as (
    select
      sample.student_id,
      count(*)::bigint as submit_count
    from sample_rows sample
    where sample.is_correct = false
      and sample.answer_group_key = p_answer_group_key
    group by sample.student_id
  ),
  counted as (
    select grouped.*, (count(*) over ())::bigint as total_count
    from grouped
  )
  select
    counted.student_id,
    coalesce(
      nullif(btrim(scoped.full_name), ''),
      nullif(btrim(scoped.email), ''),
      '未命名学生'
    ) as display_name,
    scoped.email as account,
    counted.submit_count,
    counted.total_count
  from counted
  join public.admin_statistics_students scoped
    on scoped.student_id = counted.student_id
  order by
    counted.submit_count desc,
    coalesce(nullif(btrim(scoped.full_name), ''), scoped.email, counted.student_id::text) asc,
    counted.student_id asc
  limit v_page_size
  offset ((v_page::bigint - 1) * v_page_size);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Child groups inside each student's first complete Full Set
-- ---------------------------------------------------------------------------
-- Expected group identity/count/points are derived from the occurrence
-- catalogue and reading_logical_items.scored_item_count, never hardcoded.
--
-- A student contributes to a child type only when that first complete Full Set
-- contains every expected group of the type exactly once, with matching
-- occurrence_id / item_id / practice_type and the expected scored points. This
-- is the accepted Phase 4 completeness rule. Missing, duplicate, extra and
-- mismatched groups are excluded; a later Full Set or independent practice never
-- fills them. Group rows keep the original module and source order.
create or replace function public.admin_stats_reading_full_set_groups(
  p_full_set_id text,
  p_from date default null,
  p_to date default null
)
returns table (
  source_module text,
  source_order integer,
  occurrence_id text,
  item_id text,
  practice_type text,
  source_question_start integer,
  source_question_end integer,
  expected_points integer,
  first_set_students bigint,
  type_valid_students bigint,
  valid_students bigint,
  correct_points bigint,
  total_points bigint,
  accuracy numeric
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_full_set_id text := btrim(coalesce(p_full_set_id, ''));
begin
  if v_full_set_id = '' or v_full_set_id !~ '^[0-9]{8}[A-Za-z]*$' then
    raise exception using errcode = '22023', message = 'INVALID_FULL_SET_ID';
  end if;

  return query
  with
  source_groups as materialized (
    select
      source.occurrence_id,
      source.logical_item_id,
      source.source_module,
      source.source_order,
      source.source_question_start,
      source.source_question_end,
      to_char(source.occurrence_date, 'YYYYMMDD')
        || coalesce(
          substring(source.source_label from '^[0-9]{1,2}\.[0-9]{1,2}([A-Za-z]*)$'),
          ''
        ) as full_set_id
    from public.reading_source_occurrences source
    where source.source_label ~ '^[0-9]{1,2}\.[0-9]{1,2}[A-Za-z]*$'
      and split_part(source.source_label, '.', 1)::integer
        = extract(month from source.occurrence_date)
      and regexp_replace(
        split_part(source.source_label, '.', 2),
        '[A-Za-z]+$',
        ''
      )::integer = extract(day from source.occurrence_date)
  ),
  expected_groups as materialized (
    select distinct
      source_group.occurrence_id,
      source_group.logical_item_id as item_id,
      item.module as practice_type,
      source_group.source_module,
      source_group.source_order,
      source_group.source_question_start,
      source_group.source_question_end,
      item.scored_item_count as expected_points
    from source_groups source_group
    join public.reading_logical_items item
      on item.logical_item_id = source_group.logical_item_id
    where source_group.full_set_id = v_full_set_id
      and source_group.source_module in ('m1', 'm2')
      and item.module in ('ctw', 'rdl', 'rap')
      and item.scored_item_count > 0
  ),
  expected_types as materialized (
    select
      expected.practice_type,
      count(*)::integer as expected_group_count,
      count(distinct expected.occurrence_id)::integer as expected_distinct_count,
      coalesce(sum(expected.expected_points), 0)::integer as expected_points
    from expected_groups expected
    group by expected.practice_type
  ),
  first_sets as materialized (
    select
      first_attempt.full_set_attempt_id,
      first_attempt.student_id
    from public.admin_statistics_full_set_first_attempts first_attempt
    where first_attempt.full_set_id = v_full_set_id
      and (p_from is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  actual_occurrence_rows as materialized (
    select
      first_set.student_id,
      first_set.full_set_attempt_id,
      group_attempt.practice_type,
      group_attempt.occurrence_id,
      count(*)::integer as row_count,
      min(group_attempt.item_id) as item_id,
      count(distinct group_attempt.item_id)::integer as distinct_item_count,
      count(*) filter (
        where group_attempt.effective_accuracy is not null
      )::integer as valid_row_count,
      min(group_attempt.effective_total)::integer as min_total,
      max(group_attempt.effective_total)::integer as max_total,
      coalesce(sum(group_attempt.effective_correct), 0)::bigint
        as correct_sum,
      coalesce(sum(group_attempt.effective_total), 0)::bigint
        as total_sum
    from public.admin_statistics_full_set_first_group_attempts group_attempt
    join first_sets first_set
      on first_set.full_set_attempt_id = group_attempt.full_set_attempt_id
    where group_attempt.practice_type in ('ctw', 'rdl', 'rap')
    group by
      first_set.student_id,
      first_set.full_set_attempt_id,
      group_attempt.practice_type,
      group_attempt.occurrence_id
  ),
  matched_occurrences as materialized (
    select
      actual.*,
      expected.expected_points
    from actual_occurrence_rows actual
    join expected_groups expected
      on expected.occurrence_id = actual.occurrence_id
     and expected.practice_type = actual.practice_type
    where actual.row_count = 1
      and actual.distinct_item_count = 1
      and actual.item_id = expected.item_id
      and actual.valid_row_count = 1
      and actual.min_total = expected.expected_points
      and actual.max_total = expected.expected_points
  ),
  type_rows as materialized (
    select
      first_set.student_id,
      first_set.full_set_attempt_id,
      expected.practice_type,
      expected.expected_group_count,
      expected.expected_distinct_count,
      expected.expected_points,
      (
        select count(*)::integer
        from matched_occurrences matched
        where matched.student_id = first_set.student_id
          and matched.full_set_attempt_id = first_set.full_set_attempt_id
          and matched.practice_type = expected.practice_type
      ) as matched_count,
      (
        select count(*)::integer
        from actual_occurrence_rows actual
        where actual.student_id = first_set.student_id
          and actual.full_set_attempt_id = first_set.full_set_attempt_id
          and actual.practice_type = expected.practice_type
      ) as actual_count
    from first_sets first_set
    cross join expected_types expected
  ),
  valid_type_rows as materialized (
    select type_row.*
    from type_rows type_row
    where type_row.expected_group_count > 0
      and type_row.expected_group_count = type_row.expected_distinct_count
      and type_row.matched_count = type_row.expected_group_count
      and type_row.actual_count = type_row.expected_group_count
  ),
  group_totals as materialized (
    select
      matched.practice_type,
      matched.occurrence_id,
      count(distinct matched.student_id)::bigint as valid_students,
      coalesce(sum(matched.correct_sum), 0)::bigint as correct_points,
      coalesce(sum(matched.total_sum), 0)::bigint as total_points
    from matched_occurrences matched
    join valid_type_rows valid
      on valid.student_id = matched.student_id
     and valid.full_set_attempt_id = matched.full_set_attempt_id
     and valid.practice_type = matched.practice_type
    group by matched.practice_type, matched.occurrence_id
  )
  select
    expected.source_module,
    expected.source_order,
    expected.occurrence_id,
    expected.item_id,
    expected.practice_type,
    expected.source_question_start,
    expected.source_question_end,
    expected.expected_points,
    (select count(*)::bigint from first_sets) as first_set_students,
    (
      select count(distinct valid.student_id)::bigint
      from valid_type_rows valid
      where valid.practice_type = expected.practice_type
    ) as type_valid_students,
    coalesce(group_total.valid_students, 0)::bigint as valid_students,
    coalesce(group_total.correct_points, 0)::bigint as correct_points,
    coalesce(group_total.total_points, 0)::bigint as total_points,
    case
      when coalesce(group_total.total_points, 0) > 0
        then round(
          group_total.correct_points::numeric / group_total.total_points,
          6
        )
      else null
    end as accuracy
  from expected_groups expected
  left join group_totals group_total
    on group_total.practice_type = expected.practice_type
   and group_total.occurrence_id = expected.occurrence_id
  order by
    case expected.source_module when 'm1' then 1 else 2 end,
    expected.source_order asc,
    expected.occurrence_id asc;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Permissions and comments
-- ---------------------------------------------------------------------------
revoke all on function public.admin_stats_reading_material_first_elapsed(
  text, text, date, date
) from public, anon, authenticated;
grant execute on function public.admin_stats_reading_material_first_elapsed(
  text, text, date, date
) to service_role;

revoke all on function public.admin_stats_reading_question_detail(
  text, text, text, text, text, date, date, integer
) from public, anon, authenticated;
grant execute on function public.admin_stats_reading_question_detail(
  text, text, text, text, text, date, date, integer
) to service_role;

revoke all on function public.admin_stats_reading_error_answers(
  text, text, text, text, text, date, date, text, boolean, integer, integer
) from public, anon, authenticated;
grant execute on function public.admin_stats_reading_error_answers(
  text, text, text, text, text, date, date, text, boolean, integer, integer
) to service_role;

revoke all on function public.admin_stats_reading_error_answer_students(
  text, text, text, text, text, text, date, date, text, boolean, integer, integer
) from public, anon, authenticated;
grant execute on function public.admin_stats_reading_error_answer_students(
  text, text, text, text, text, text, date, date, text, boolean, integer, integer
) to service_role;

revoke all on function public.admin_stats_reading_full_set_groups(
  text, date, date
) from public, anon, authenticated;
grant execute on function public.admin_stats_reading_full_set_groups(
  text, date, date
) to service_role;

comment on function public.admin_stats_reading_material_first_elapsed(
  text, text, date, date
) is
  'First-practice average elapsed time for one logical Reading material; first identity is fixed before the range. Read-only.';

comment on function public.admin_stats_reading_question_detail(
  text, text, text, text, text, date, date, integer
) is
  'One Reading point detail for material-first or Phase 4 RAP question-category scope, with coverage counts and category rank. Read-only.';

comment on function public.admin_stats_reading_error_answers(
  text, text, text, text, text, date, date, text, boolean, integer, integer
) is
  'Reading wrong-answer groups for one point: correct/unparseable/invalid answers removed before aggregation, ordering, total count and pagination. Read-only.';

comment on function public.admin_stats_reading_error_answer_students(
  text, text, text, text, text, text, date, date, text, boolean, integer, integer
) is
  'Distinct students behind one standardized Reading wrong-answer group, with submission counts and database pagination. Read-only.';

comment on function public.admin_stats_reading_full_set_groups(
  text, date, date
) is
  'Expected Full Set child groups with first-complete-set group performance, using Phase 4 identity/count/points completeness and original module order. Read-only.';

notify pgrst, 'reload schema';

commit;
