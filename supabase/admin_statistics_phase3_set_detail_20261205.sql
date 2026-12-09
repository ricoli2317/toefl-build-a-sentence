-- TPS Admin Statistics Phase 3: BAS set/question detail read-only RPCs
--
-- MANUAL, additive, read-only. Do NOT run this migration automatically.
--
-- Scope:
--   * first-practice elapsed time for one logical BAS set (set detail overview);
--   * wrong-answer distribution for one logical BAS question with the correct
--     answer removed BEFORE grouping, ordering, total counting and pagination;
--   * the paged student list behind one standardized wrong-answer group;
--   * one grammar-category question detail that keeps the Phase 2 category
--     accuracy/rank/valid-answer/student definition exactly.
--
-- No tables, indexes, materialized views, triggers or historical rows change.
-- Existing Phase 1/2 RPC signatures and callers are untouched.
--
-- Apply after the three Phase 1 migrations and the Phase 2 grammar migration.

begin;

do $guard$
begin
  if to_regclass('public.admin_statistics_answer_facts') is null
     or to_regclass('public.admin_statistics_group_first_attempts') is null
     or to_regclass('public.admin_statistics_students') is null
     or to_regclass('public.questions') is null
     or to_regprocedure('public.admin_statistics_grammar_tags(text)') is null
     or to_regprocedure('public.admin_stats_bas_grammar_questions(text,date,date,boolean,integer,integer,integer)') is null then
    raise exception 'TPS_ADMIN_STATS_PHASE3_REQUIRED_OBJECT_MISSING';
  end if;
end;
$guard$;

-- ---------------------------------------------------------------------------
-- 1. First-practice elapsed time for one logical BAS set
-- ---------------------------------------------------------------------------
-- Identity is already fixed over full history by group_first_attempts. The
-- time range only removes first attempts completed outside the selected range;
-- a later attempt is never substituted when the first attempt has no valid
-- elapsed time. BAS valid elapsed time is the Phase 1 rule: a non-null
-- time_spent_seconds captured by the attempt row.
create or replace function public.admin_stats_bas_set_first_elapsed(
  p_item_id text,
  p_from date default null,
  p_to date default null
)
returns table (
  first_timed_students bigint,
  first_elapsed_seconds bigint,
  first_average_elapsed_seconds numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with first_timed as (
    select
      first_attempt.elapsed_seconds
    from public.admin_statistics_group_first_attempts first_attempt
    where first_attempt.item_id = p_item_id
      and first_attempt.practice_type = 'build_sentence'
      and first_attempt.source_kind = 'bas_formal'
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
$$;

-- ---------------------------------------------------------------------------
-- 2. Wrong-answer distribution for one logical BAS question
-- ---------------------------------------------------------------------------
-- The Phase 1 distribution RPC intentionally returns correct and wrong groups
-- together. A frontend cannot take 10 then filter, because a correct group can
-- occupy one of the 10 database rows. This function removes correct rows, rows
-- whose standardized key is NULL (unparseable) and every non-valid sample
-- BEFORE grouping/pagination.
--
-- participant_count is the denominator: distinct students with a valid graded
-- answer for the same question, range and selection. It includes correct
-- answers and valid graded answers whose standardized key is NULL (unparseable),
-- and excludes missing, unanswered, ungraded and unreliable-identity rows. A
-- student can appear in more than one wrong group, so displayed group
-- percentages need not sum to 100%.
create or replace function public.admin_stats_bas_error_answers(
  p_item_id text,
  p_question_identity text,
  p_from date default null,
  p_to date default null,
  p_selection text default 'all',
  p_include_specialty boolean default true,
  p_page integer default 1,
  p_page_size integer default 10
)
returns table (
  answer_group_key text,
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
  v_selection text := lower(btrim(coalesce(p_selection, 'all')));
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 10), 1), 50);
begin
  if v_selection not in ('first', 'all') then
    raise exception using errcode = '22023', message = 'INVALID_ERROR_ANSWER_SELECTION';
  end if;
  if nullif(btrim(coalesce(p_item_id, '')), '') is null
     or nullif(btrim(coalesce(p_question_identity, '')), '') is null then
    raise exception using errcode = '22023', message = 'ITEM_AND_QUESTION_REQUIRED';
  end if;

  return query
  with sample_rows as materialized (
    select
      fact.student_id,
      fact.is_correct,
      fact.answer_group_key,
      fact.raw_answer
    from public.admin_statistics_answer_facts fact
    join public.admin_statistics_group_first_attempts first_attempt
      on first_attempt.group_attempt_id = fact.group_attempt_id
    where v_selection = 'first'
      and fact.source_kind = 'bas_formal'
      and fact.identity_reliable
      and fact.is_valid_sample
      and fact.item_id = p_item_id
      and fact.question_identity = p_question_identity
      and (p_from is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)

    union all

    select
      fact.student_id,
      fact.is_correct,
      fact.answer_group_key,
      fact.raw_answer
    from public.admin_statistics_answer_facts fact
    where v_selection = 'all'
      and fact.source_kind in ('bas_formal', 'bas_grammar')
      and (p_include_specialty or fact.source_kind = 'bas_formal')
      and fact.identity_reliable
      and fact.is_valid_sample
      and fact.item_id = p_item_id
      and fact.question_identity = p_question_identity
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
-- 3. Students behind one standardized wrong-answer group
-- ---------------------------------------------------------------------------
-- Uses exactly the same sample scope and standardized wrong-answer key as
-- admin_stats_bas_error_answers. One student appears once with submit_count;
-- total_count is the number of distinct students in that group and therefore
-- must equal the distribution row's student_count.
create or replace function public.admin_stats_bas_error_answer_students(
  p_item_id text,
  p_question_identity text,
  p_answer_group_key text,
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
  v_selection text := lower(btrim(coalesce(p_selection, 'all')));
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 20), 1), 100);
begin
  if v_selection not in ('first', 'all') then
    raise exception using errcode = '22023', message = 'INVALID_ERROR_ANSWER_SELECTION';
  end if;
  if nullif(btrim(coalesce(p_item_id, '')), '') is null
     or nullif(btrim(coalesce(p_question_identity, '')), '') is null
     or nullif(btrim(coalesce(p_answer_group_key, '')), '') is null then
    raise exception using errcode = '22023', message = 'QUESTION_AND_ANSWER_KEY_REQUIRED';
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
      and fact.source_kind = 'bas_formal'
      and fact.identity_reliable
      and fact.is_valid_sample
      and fact.item_id = p_item_id
      and fact.question_identity = p_question_identity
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
      and fact.source_kind in ('bas_formal', 'bas_grammar')
      and (p_include_specialty or fact.source_kind = 'bas_formal')
      and fact.identity_reliable
      and fact.is_valid_sample
      and fact.item_id = p_item_id
      and fact.question_identity = p_question_identity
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
-- 4. Grammar-category single-question detail
-- ---------------------------------------------------------------------------
-- Mirrors the Phase 2 category question ranking:
--   * only BAS formal and BAS Grammar answer facts;
--   * optional specialty inclusion;
--   * valid graded samples only for accuracy/valid-answer/student/rank;
--   * one multi-tag question contributes once to this category;
--   * accuracy_rank is computed across the whole category before the target
--     question is selected, so it matches the source ranking row.
-- Coverage counts (answer rows, unanswered, ungraded) are extra read-only
-- context and never enter accuracy or rank.
create or replace function public.admin_stats_bas_grammar_question_detail(
  p_category text,
  p_item_id text,
  p_question_identity text,
  p_from date default null,
  p_to date default null,
  p_include_specialty boolean default true,
  p_min_students integer default 5
)
returns table (
  item_id text,
  question_identity text,
  question_order integer,
  prompt text,
  valid_answers bigint,
  correct_answers bigint,
  student_count bigint,
  accuracy numeric,
  accuracy_rank integer,
  answer_rows bigint,
  unanswered_answers bigint,
  ungraded_answers bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with
  params as (
    select
      btrim(coalesce(p_category, '')) as category,
      greatest(coalesce(p_min_students, 5), 1) as min_students
  ),
  scope_rows as materialized (
    select
      fact.item_id,
      fact.question_identity,
      fact.question_order,
      question.prompt,
      fact.student_id,
      fact.is_correct,
      fact.is_graded,
      fact.is_answered,
      fact.is_valid_sample
    from public.admin_statistics_answer_facts fact
    join public.questions question
      on question.question_id::text = fact.question_id
    where fact.source_kind in ('bas_formal', 'bas_grammar')
      and (p_include_specialty or fact.source_kind = 'bas_formal')
      and fact.group_completed_at is not null
      and (select params.category from params) <> ''
      and (select params.category from params) = any(
        public.admin_statistics_grammar_tags(question.grammar_tags_text)
      )
      and (p_from is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  valid_rows as (
    select scope.*
    from scope_rows scope
    where scope.is_valid_sample
  ),
  grouped as (
    select
      valid.item_id,
      valid.question_identity,
      min(valid.question_order)::integer as question_order,
      min(valid.prompt) as prompt,
      count(*)::bigint as valid_answers,
      count(*) filter (where valid.is_correct)::bigint as correct_answers,
      count(distinct valid.student_id)::bigint as student_count,
      case
        when count(*) > 0
          then round(
            (count(*) filter (where valid.is_correct))::numeric / count(*),
            6
          )
        else null
      end as accuracy
    from valid_rows valid
    group by valid.item_id, valid.question_identity
  ),
  ranked as (
    select
      grouped.*,
      case
        when grouped.student_count >= (select params.min_students from params)
          then (
            rank() over (
              order by case
                when grouped.student_count >= (select params.min_students from params)
                  then grouped.accuracy
              end asc nulls last
            )
          )::integer
        else null
      end as accuracy_rank
    from grouped
  ),
  coverage as (
    select
      scope.item_id,
      scope.question_identity,
      min(scope.question_order)::integer as question_order,
      min(scope.prompt) as prompt,
      count(*)::bigint as answer_rows,
      count(*) filter (where not scope.is_answered)::bigint as unanswered_answers,
      count(*) filter (where not scope.is_graded)::bigint as ungraded_answers
    from scope_rows scope
    group by scope.item_id, scope.question_identity
  )
  select
    coverage.item_id,
    coverage.question_identity,
    coverage.question_order,
    coverage.prompt,
    coalesce(ranked.valid_answers, 0)::bigint,
    coalesce(ranked.correct_answers, 0)::bigint,
    coalesce(ranked.student_count, 0)::bigint,
    ranked.accuracy,
    ranked.accuracy_rank,
    coverage.answer_rows,
    coverage.unanswered_answers,
    coverage.ungraded_answers
  from coverage
  left join ranked
    on ranked.item_id = coverage.item_id
   and ranked.question_identity = coverage.question_identity
  where coverage.item_id = p_item_id
    and coverage.question_identity = p_question_identity;
$$;

revoke all on function public.admin_stats_bas_set_first_elapsed(text, date, date)
  from public, anon, authenticated;
grant execute on function public.admin_stats_bas_set_first_elapsed(text, date, date)
  to service_role;

revoke all on function public.admin_stats_bas_error_answers(
  text, text, date, date, text, boolean, integer, integer
) from public, anon, authenticated;
grant execute on function public.admin_stats_bas_error_answers(
  text, text, date, date, text, boolean, integer, integer
) to service_role;

revoke all on function public.admin_stats_bas_error_answer_students(
  text, text, text, date, date, text, boolean, integer, integer
) from public, anon, authenticated;
grant execute on function public.admin_stats_bas_error_answer_students(
  text, text, text, date, date, text, boolean, integer, integer
) to service_role;

revoke all on function public.admin_stats_bas_grammar_question_detail(
  text, text, text, date, date, boolean, integer
) from public, anon, authenticated;
grant execute on function public.admin_stats_bas_grammar_question_detail(
  text, text, text, date, date, boolean, integer
) to service_role;

comment on function public.admin_stats_bas_set_first_elapsed(text, date, date) is
  'First-practice average elapsed time for one logical BAS set; first identity is fixed before the range. Read-only.';

comment on function public.admin_stats_bas_error_answers(
  text, text, date, date, text, boolean, integer, integer
) is
  'BAS wrong-answer groups for one question: correct/unparseable answers removed before aggregation, ordering, total count and pagination. Read-only.';

comment on function public.admin_stats_bas_error_answer_students(
  text, text, text, date, date, text, boolean, integer, integer
) is
  'Distinct students behind one standardized BAS wrong-answer group, with submission counts and database pagination. Read-only.';

comment on function public.admin_stats_bas_grammar_question_detail(
  text, text, text, date, date, boolean, integer
) is
  'One BAS grammar-category question detail using the Phase 2 category accuracy/rank/student definition. Read-only.';

notify pgrst, 'reload schema';

commit;
