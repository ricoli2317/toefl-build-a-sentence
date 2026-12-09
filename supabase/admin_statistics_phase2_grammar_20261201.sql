-- TPS Admin Statistics Phase 2 - BAS grammar category/question read-only RPCs
--
-- MANUAL, additive, read-only. Do NOT run this migration automatically.
-- It is a proposed fix for the Phase 2 grammar path:
--   * category and question ranking are aggregated, de-duplicated and paged in
--     PostgreSQL instead of transferring every BAS question aggregate to
--     Next.js and aggregating in memory;
--   * the five-student threshold uses distinct valid students, not valid
--     answer rows;
--   * a question with multiple grammar tags contributes once to each tag,
--     not twice to any one tag.
--
-- No tables, indexes, materialized views, triggers or historical rows change.
-- BAS formal set ranking is untouched.
--
-- Apply after the three Phase 1 migrations when approved.

begin;

do $guard$
begin
  if to_regclass('public.admin_statistics_answer_facts') is null
     or to_regclass('public.questions') is null
     or to_regclass('public.practice_item_sources') is null
     or to_regclass('public.practice_item_question_map') is null then
    raise exception 'TPS_ADMIN_STATS_PHASE2_GRAMMAR_REQUIRED_OBJECT_MISSING';
  end if;
end;
$guard$;

-- Mirrors lib/grammarPractice.ts parseGrammarTags:
--   JSON array -> elements; otherwise semicolon-separated tags; blanks and
--   duplicate tags are removed. The full-width "－" remains part of a tag.
create or replace function public.admin_statistics_grammar_tags(p_value text)
returns text[]
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v_trimmed text := btrim(coalesce(p_value, ''));
  v_parsed jsonb;
  v_tags text[];
begin
  if v_trimmed = '' or v_trimmed = '[]' then
    return '{}';
  end if;

  if left(v_trimmed, 1) = '[' and right(v_trimmed, 1) = ']' then
    begin
      v_parsed := v_trimmed::jsonb;
    exception when others then
      return '{}';
    end;
    if jsonb_typeof(v_parsed) = 'array' then
      select coalesce(array_agg(distinct btrim(value)), '{}')
      into v_tags
      from jsonb_array_elements_text(v_parsed) value
      where btrim(value) <> '' and btrim(value) <> '[]';
      return coalesce(v_tags, '{}');
    end if;
  end if;

  select coalesce(array_agg(distinct btrim(value)), '{}')
  into v_tags
  from regexp_split_to_table(v_trimmed, ';') value
  where btrim(value) <> '' and btrim(value) <> '[]';
  return coalesce(v_tags, '{}');
end;
$$;

create or replace function public.admin_stats_bas_grammar_categories(
  p_from date default null,
  p_to date default null,
  p_include_specialty boolean default true,
  p_min_students integer default 5
)
returns table (
  category text,
  valid_answers bigint,
  correct_answers bigint,
  student_count bigint,
  item_count bigint,
  question_count bigint,
  sampled_item_count bigint,
  sampled_question_count bigint,
  accuracy numeric,
  accuracy_rank integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  with
  bank_questions as (
    select distinct
      source.item_id::text as item_id,
      mapping.logical_question_order,
      question.question_id::text as question_id,
      tag.category
    from public.practice_item_sources source
    join public.practice_item_question_map mapping
      on mapping.source_id = source.source_id
    join public.questions question
      on question.question_id::text = mapping.source_question_id
    cross join lateral unnest(
      public.admin_statistics_grammar_tags(question.grammar_tags_text)
    ) tag(category)
    where source.task_type = 'build_sentence'
      and source.is_canonical
  ),
  bank_categories as (
    select
      bank.category,
      count(distinct bank.item_id)::bigint as item_count,
      count(distinct (
        bank.item_id || '|' || coalesce(bank.logical_question_order::text, bank.question_id)
      ))::bigint as question_count
    from bank_questions bank
    group by bank.category
  ),
  answer_rows as (
    select
      fact.student_id,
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
    where fact.source_kind in ('bas_formal', 'bas_grammar')
      and (p_include_specialty or fact.source_kind = 'bas_formal')
      and fact.is_valid_sample
      and fact.group_completed_at is not null
      and (p_from is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  answer_categories as (
    select
      answer.category,
      count(*)::bigint as valid_answers,
      count(*) filter (where answer.is_correct)::bigint as correct_answers,
      count(distinct answer.student_id)::bigint as student_count,
      count(distinct answer.item_id)::bigint as sampled_item_count,
      count(distinct (answer.item_id || '|' || answer.question_identity))::bigint
        as sampled_question_count
    from answer_rows answer
    group by answer.category
  ),
  combined as (
    select
      coalesce(bank.category, answer.category) as category,
      coalesce(answer.valid_answers, 0)::bigint as valid_answers,
      coalesce(answer.correct_answers, 0)::bigint as correct_answers,
      coalesce(answer.student_count, 0)::bigint as student_count,
      coalesce(bank.item_count, 0)::bigint as item_count,
      coalesce(bank.question_count, 0)::bigint as question_count,
      coalesce(answer.sampled_item_count, 0)::bigint as sampled_item_count,
      coalesce(answer.sampled_question_count, 0)::bigint as sampled_question_count,
      case
        when coalesce(answer.valid_answers, 0) > 0
          then round(answer.correct_answers::numeric / answer.valid_answers, 6)
        else null
      end as accuracy
    from bank_categories bank
    full join answer_categories answer using (category)
  ),
  ranked as (
    select
      combined.*,
      case
        when combined.student_count >= greatest(coalesce(p_min_students, 5), 1)
          then (
            rank() over (
              order by case
                when combined.student_count >= greatest(coalesce(p_min_students, 5), 1)
                  then combined.accuracy
              end asc nulls last
            )
          )::integer
        else null
      end as accuracy_rank
    from combined
  )
  select
    ranked.category,
    ranked.valid_answers,
    ranked.correct_answers,
    ranked.student_count,
    ranked.item_count,
    ranked.question_count,
    ranked.sampled_item_count,
    ranked.sampled_question_count,
    ranked.accuracy,
    ranked.accuracy_rank
  from ranked
  order by
    case when ranked.accuracy_rank is null then 1 else 0 end,
    ranked.accuracy_rank asc,
    ranked.student_count desc,
    ranked.category asc;
$$;

create or replace function public.admin_stats_bas_grammar_questions(
  p_category text,
  p_from date default null,
  p_to date default null,
  p_include_specialty boolean default true,
  p_min_students integer default 5,
  p_page integer default 1,
  p_page_size integer default 10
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
  total_count bigint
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
      greatest(coalesce(p_min_students, 5), 1) as min_students,
      greatest(coalesce(p_page, 1), 1) as page,
      least(greatest(coalesce(p_page_size, 10), 1), 200) as page_size
  ),
  answer_rows as (
    select
      fact.item_id,
      fact.question_identity,
      fact.question_order,
      question.prompt,
      fact.student_id,
      fact.is_correct
    from public.admin_statistics_answer_facts fact
    join public.questions question
      on question.question_id::text = fact.question_id
    where fact.source_kind in ('bas_formal', 'bas_grammar')
      and (p_include_specialty or fact.source_kind = 'bas_formal')
      and fact.is_valid_sample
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
  grouped as (
    select
      answer.item_id,
      answer.question_identity,
      min(answer.question_order)::integer as question_order,
      min(answer.prompt) as prompt,
      count(*)::bigint as valid_answers,
      count(*) filter (where answer.is_correct)::bigint as correct_answers,
      count(distinct answer.student_id)::bigint as student_count,
      case
        when count(*) > 0
          then round(
            (count(*) filter (where answer.is_correct))::numeric / count(*),
            6
          )
        else null
      end as accuracy
    from answer_rows answer
    group by answer.item_id, answer.question_identity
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
  filtered as (
    select ranked.*
    from ranked
    where ranked.student_count >= (select params.min_students from params)
  ),
  counted as (
    select filtered.*, (count(*) over ())::bigint as total_count
    from filtered
  )
  select
    counted.item_id,
    counted.question_identity,
    counted.question_order,
    counted.prompt,
    counted.valid_answers,
    counted.correct_answers,
    counted.student_count,
    counted.accuracy,
    counted.accuracy_rank,
    counted.total_count
  from counted
  order by
    counted.accuracy asc,
    counted.student_count desc,
    counted.item_id asc,
    counted.question_order asc,
    counted.question_identity asc
  limit (select params.page_size from params)
  offset (
    ((select params.page from params) - 1)
    * (select params.page_size from params)
  );
$$;

revoke all on function public.admin_statistics_grammar_tags(text)
  from public, anon, authenticated;
grant execute on function public.admin_statistics_grammar_tags(text)
  to service_role;

revoke all on function public.admin_stats_bas_grammar_categories(
  date, date, boolean, integer
) from public, anon, authenticated;
grant execute on function public.admin_stats_bas_grammar_categories(
  date, date, boolean, integer
) to service_role;

revoke all on function public.admin_stats_bas_grammar_questions(
  text, date, date, boolean, integer, integer, integer
) from public, anon, authenticated;
grant execute on function public.admin_stats_bas_grammar_questions(
  text, date, date, boolean, integer, integer, integer
) to service_role;

comment on function public.admin_stats_bas_grammar_categories(
  date, date, boolean, integer
) is
  'BAS grammar categories: per-question valid/correct answers, exact distinct valid students, bank coverage and difficulty rank. Read-only.';

comment on function public.admin_stats_bas_grammar_questions(
  text, date, date, boolean, integer, integer, integer
) is
  'BAS grammar category question ranking with exact distinct-student threshold and database pagination. Read-only.';

notify pgrst, 'reload schema';

commit;
