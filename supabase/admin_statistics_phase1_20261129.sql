-- TPS Admin Statistics Phase 1: unified statistics scope, group/answer facts,
-- first/all/latest selection, and base read-only RPCs.
--
-- MANUAL, additive migration. Apply in the Supabase SQL Editor before using the
-- Phase 1 data layer. It does not change student practice submission paths,
-- existing RLS policies, existing statistics APIs, or historical scores.
--
-- Design boundaries:
--   * PostgreSQL real-time aggregation only; no materialized views, statistic
--     tables, or triggers.
--   * Row-level fact views; first/latest selection is a dedicated selection
--     layer, not a generic global aggregation.
--   * Rankings use attempt-layer scores; answer rows are read only for
--     anomalous rows whose saved score is not reliable.
--   * BAS / CTW answer grouping uses SQL ports of the existing JS split,
--     formatting, casing and CTW normalization rules. Raw answers are kept and
--     answer_group_key is the standardized grouping identity.
--   * Full Set parent first practice is selected by student_id + full_set_id
--     over full history; child detail reuses that first attempt.
--   * Reading catalogue is_active is intentionally never used as a filter.
--   * Full Set parent attempts are counted only by the Full Set overview view;
--     Full Set child groups participate in normal Reading group statistics.
--   * BAS Grammar and RAP Question Category sessions are specialty practice:
--     included in all-answer error analysis, excluded from complete-group first
--     practice, and counted once between new session rows and legacy attempts.

begin;

-- ---------------------------------------------------------------------------
-- 0. Production-shape guards
-- ---------------------------------------------------------------------------
do $guard$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.attempts') is null
     or to_regclass('public.attempt_answers') is null
     or to_regclass('public.questions') is null
     or to_regclass('public.practice_item_sources') is null
     or to_regclass('public.practice_item_question_map') is null
     or to_regclass('public.reading_logical_items') is null
     or to_regclass('public.reading_questions') is null
     or to_regclass('public.reading_ctw_slots') is null
     or to_regclass('public.reading_question_options') is null
     or to_regclass('public.reading_attempts') is null
     or to_regclass('public.reading_attempt_answers') is null
     or to_regclass('public.reading_full_set_attempts') is null
     or to_regclass('public.reading_full_set_module_attempts') is null
     or to_regclass('public.reading_full_set_answers') is null
     or to_regclass('public.reading_question_category_sessions') is null
     or to_regclass('public.reading_question_category_session_answers') is null
     or to_regclass('public.bas_grammar_practice_sessions') is null then
    raise exception 'TPS_ADMIN_STATS_PHASE1_REQUIRED_TABLE_MISSING';
  end if;

  if exists (
    select 1
    from (values
      ('profiles', 'id'),
      ('profiles', 'role'),
      ('profiles', 'is_active'),
      ('profiles', 'full_name'),
      ('profiles', 'email'),
      ('profiles', 'created_at'),
      ('attempts', 'attempt_id'),
      ('attempts', 'student_id'),
      ('attempts', 'set_id'),
      ('attempts', 'correct_count'),
      ('attempts', 'total_questions'),
      ('attempts', 'time_spent_seconds'),
      ('attempts', 'started_at'),
      ('attempts', 'submitted_at'),
      ('attempt_answers', 'attempt_answer_id'),
      ('attempt_answers', 'attempt_id'),
      ('attempt_answers', 'question_id'),
      ('attempt_answers', 'student_id'),
      ('attempt_answers', 'set_id'),
      ('attempt_answers', 'question_order'),
      ('attempt_answers', 'submitted_order_text'),
      ('attempt_answers', 'is_correct'),
      ('attempt_answers', 'question_time_seconds'),
      ('attempt_answers', 'grammar_tags_text'),
      ('attempt_answers', 'answered_at'),
      ('questions', 'question_id'),
      ('questions', 'options_text'),
      ('questions', 'correct_order_text'),
      ('questions', 'grammar_tags_text'),
      ('practice_item_sources', 'source_id'),
      ('practice_item_sources', 'item_id'),
      ('practice_item_sources', 'task_type'),
      ('practice_item_sources', 'source_set_id'),
      ('practice_item_sources', 'source_question_id'),
      ('practice_item_sources', 'is_canonical'),
      ('practice_item_question_map', 'source_id'),
      ('practice_item_question_map', 'source_question_id'),
      ('practice_item_question_map', 'logical_question_order'),
      ('reading_logical_items', 'logical_item_id'),
      ('reading_logical_items', 'module'),
      ('reading_logical_items', 'scored_item_count'),
      ('reading_logical_items', 'is_active'),
      ('reading_questions', 'question_id'),
      ('reading_questions', 'logical_item_id'),
      ('reading_questions', 'question_order'),
      ('reading_questions', 'module'),
      ('reading_questions', 'question_category'),
      ('reading_ctw_slots', 'question_id'),
      ('reading_ctw_slots', 'slot_id'),
      ('reading_ctw_slots', 'slot_order'),
      ('reading_question_options', 'question_id'),
      ('reading_question_options', 'option_id'),
      ('reading_question_options', 'option_order'),
      ('reading_question_options', 'option_text'),
      ('reading_attempts', 'attempt_id'),
      ('reading_attempts', 'student_id'),
      ('reading_attempts', 'logical_item_id'),
      ('reading_attempts', 'task_type'),
      ('reading_attempts', 'status'),
      ('reading_attempts', 'elapsed_seconds'),
      ('reading_attempts', 'started_at'),
      ('reading_attempts', 'submitted_at'),
      ('reading_attempts', 'total_points'),
      ('reading_attempts', 'correct_points'),
      ('reading_attempt_answers', 'attempt_answer_id'),
      ('reading_attempt_answers', 'attempt_id'),
      ('reading_attempt_answers', 'logical_item_id'),
      ('reading_attempt_answers', 'question_id'),
      ('reading_attempt_answers', 'slot_id'),
      ('reading_attempt_answers', 'answer_kind'),
      ('reading_attempt_answers', 'student_answer'),
      ('reading_attempt_answers', 'is_correct'),
      ('reading_attempt_answers', 'question_time_seconds'),
      ('reading_attempt_answers', 'created_at'),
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
      ('reading_full_set_answers', 'answer_id'),
      ('reading_full_set_answers', 'module_attempt_id'),
      ('reading_full_set_answers', 'occurrence_id'),
      ('reading_full_set_answers', 'logical_item_id'),
      ('reading_full_set_answers', 'question_id'),
      ('reading_full_set_answers', 'slot_id'),
      ('reading_full_set_answers', 'answer_kind'),
      ('reading_full_set_answers', 'student_answer'),
      ('reading_full_set_answers', 'is_correct'),
      ('reading_full_set_answers', 'question_time_seconds'),
      ('reading_full_set_answers', 'created_at'),
      ('reading_full_set_answers', 'updated_at'),
      ('reading_question_category_sessions', 'session_id'),
      ('reading_question_category_sessions', 'student_id'),
      ('reading_question_category_sessions', 'question_category'),
      ('reading_question_category_sessions', 'status'),
      ('reading_question_category_sessions', 'elapsed_seconds'),
      ('reading_question_category_sessions', 'total_points'),
      ('reading_question_category_sessions', 'correct_points'),
      ('reading_question_category_sessions', 'completed_at'),
      ('reading_question_category_session_answers', 'answer_id'),
      ('reading_question_category_session_answers', 'session_id'),
      ('reading_question_category_session_answers', 'logical_item_id'),
      ('reading_question_category_session_answers', 'question_id'),
      ('reading_question_category_session_answers', 'answer_kind'),
      ('reading_question_category_session_answers', 'student_answer'),
      ('reading_question_category_session_answers', 'is_correct'),
      ('reading_question_category_session_answers', 'question_time_seconds'),
      ('reading_question_category_session_answers', 'created_at'),
      ('bas_grammar_practice_sessions', 'session_id'),
      ('bas_grammar_practice_sessions', 'student_id'),
      ('bas_grammar_practice_sessions', 'category'),
      ('bas_grammar_practice_sessions', 'status'),
      ('bas_grammar_practice_sessions', 'elapsed_seconds'),
      ('bas_grammar_practice_sessions', 'total_questions'),
      ('bas_grammar_practice_sessions', 'correct_count'),
      ('bas_grammar_practice_sessions', 'attempt_id'),
      ('bas_grammar_practice_sessions', 'started_at'),
      ('bas_grammar_practice_sessions', 'completed_at')
    ) required(table_name, column_name)
    where not exists (
      select 1
      from information_schema.columns existing
      where existing.table_schema = 'public'
        and existing.table_name = required.table_name
        and existing.column_name = required.column_name
    )
  ) then
    raise exception 'TPS_ADMIN_STATS_PHASE1_REQUIRED_COLUMN_MISSING';
  end if;
end;
$guard$;

-- ---------------------------------------------------------------------------
-- 1. Central statistics account scope
-- ---------------------------------------------------------------------------
create table if not exists public.admin_statistics_excluded_accounts (
  account_id uuid primary key references public.profiles(id) on delete cascade,
  reason text not null check (nullif(btrim(reason), '') is not null),
  created_at timestamptz not null default now()
);

alter table public.admin_statistics_excluded_accounts enable row level security;

comment on table public.admin_statistics_excluded_accounts is
  'Accounts excluded from every Admin statistics object in addition to non-student, inactive and Admin/Teacher roles.';

-- The two Phase 0 test accounts. Insert only when the profile exists so this
-- migration stays safe in local databases that do not contain that history.
insert into public.admin_statistics_excluded_accounts (account_id, reason)
select candidate.account_id, candidate.reason
from (values
  ('523be430-1f13-4660-8f11-1d263fc1438e'::uuid, 'phase0 test account: jiangzhuocheng2'),
  ('aefbd636-e118-40b4-a7fd-4b2492bc17a3'::uuid, 'phase0 test account: xiongmaoyan2')
) candidate(account_id, reason)
where exists (
  select 1 from public.profiles profile where profile.id = candidate.account_id
)
on conflict (account_id) do nothing;

-- The single formal student scope. Admin, Teacher, inactive students and the
-- centrally excluded test accounts never enter any Phase 1 fact view or RPC.
create or replace view public.admin_statistics_students
with (security_invoker = true)
as
select
  profile.id as student_id,
  profile.full_name,
  profile.email,
  profile.created_at
from public.profiles profile
where profile.role::text = 'student'
  and profile.is_active
  and not exists (
    select 1
    from public.admin_statistics_excluded_accounts excluded
    where excluded.account_id = profile.id
  );

comment on view public.admin_statistics_students is
  'Formal Admin statistics student scope: active students minus centrally excluded accounts.';

-- ---------------------------------------------------------------------------
-- 2. Item metadata used for completeness and coverage
-- ---------------------------------------------------------------------------
create or replace view public.admin_statistics_bas_item_question_counts
with (security_invoker = true)
as
select
  source.item_id::text as item_id,
  count(distinct mapping.logical_question_order)::integer as question_count
from public.practice_item_sources source
join public.practice_item_question_map mapping
  on mapping.source_id = source.source_id
where source.task_type = 'build_sentence'
  and mapping.logical_question_order between 1 and 10
group by source.item_id;

create or replace view public.admin_statistics_item_expected_points
with (security_invoker = true)
as
select
  counts.item_id,
  'build_sentence'::text as practice_type,
  counts.question_count as expected_points
from public.admin_statistics_bas_item_question_counts counts
union all
select
  item.logical_item_id as item_id,
  item.module as practice_type,
  item.scored_item_count as expected_points
from public.reading_logical_items item;

-- ---------------------------------------------------------------------------
-- 3. Answer standardization helpers
-- ---------------------------------------------------------------------------
-- These helpers mirror the existing JS rules:
--   * questionText.splitTextItems / formatTextItems
--   * questionText.standardizeOrderTextCasing
--   * reading/ctwLogicalIdentity.normalizeCtwAnswer
-- The SQL layer produces a canonical grouping identity before any aggregation,
-- student de-duplication, sorting, or pagination. Raw answers are never
-- rewritten in the fact views.
create or replace function public.admin_statistics_normalize_inline_spacing(p_value text)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select nullif(
    btrim(regexp_replace(coalesce(p_value, ''), '[[:space:]]+', ' ', 'g')),
    ''
  );
$$;

create or replace function public.admin_statistics_flatten_text_items(p_value jsonb)
returns text[]
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v_result text[] := '{}';
  v_item jsonb;
  v_text text;
  v_nested jsonb;
begin
  if p_value is null then
    return v_result;
  end if;

  if jsonb_typeof(p_value) = 'array' then
    for v_item in select value from jsonb_array_elements(p_value) loop
      v_result := v_result || public.admin_statistics_flatten_text_items(v_item);
    end loop;
    return v_result;
  end if;

  if jsonb_typeof(p_value) not in ('string', 'number') then
    return v_result;
  end if;

  v_text := btrim(p_value #>> '{}');
  if v_text = '' then
    return v_result;
  end if;

  if (left(v_text, 1) = '[' and right(v_text, 1) = ']')
     or (left(v_text, 1) = '"' and right(v_text, 1) = '"') then
    begin
      v_nested := v_text::jsonb;
      if jsonb_typeof(v_nested) = 'array' then
        return public.admin_statistics_flatten_text_items(v_nested);
      elsif jsonb_typeof(v_nested) = 'string'
        and (v_nested #>> '{}') <> v_text then
        return public.admin_statistics_flatten_text_items(jsonb_build_array(v_nested));
      end if;
    exception when others then
      null;
    end;
  end if;

  return array[v_text];
end;
$$;

create or replace function public.admin_statistics_parse_text_items(p_value text)
returns text[]
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v_trimmed text := btrim(coalesce(p_value, ''));
  v_parsed jsonb;
begin
  if v_trimmed = '' then
    return '{}';
  end if;

  if left(v_trimmed, 1) = '[' and right(v_trimmed, 1) = ']' then
    begin
      v_parsed := v_trimmed::jsonb;
    exception when others then
      -- JS splitTextItems returns [] for malformed bracketed input.
      return '{}';
    end;
    if jsonb_typeof(v_parsed) = 'array' then
      return public.admin_statistics_flatten_text_items(v_parsed);
    end if;
  end if;

  if position('|' in v_trimmed) > 0 then
    return array(
      select btrim(item)
      from regexp_split_to_table(v_trimmed, '\|') item
      where btrim(item) <> ''
    );
  elsif position(E'\n' in v_trimmed) > 0 then
    return array(
      select btrim(item)
      from regexp_split_to_table(v_trimmed, E'\n') item
      where btrim(item) <> ''
    );
  end if;

  return array(
    select btrim(item)
    from regexp_split_to_table(v_trimmed, ',') item
    where btrim(item) <> ''
  );
end;
$$;

create or replace function public.admin_statistics_standardize_order_answer(
  p_submitted text,
  p_options text,
  p_correct text
)
returns text
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v_submitted text[] := public.admin_statistics_parse_text_items(p_submitted);
  v_options text[] := public.admin_statistics_parse_text_items(p_options);
  v_correct text[] := public.admin_statistics_parse_text_items(p_correct);
  v_canonical jsonb := '{}'::jsonb;
  v_correct_occurrence jsonb := '{}'::jsonb;
  v_used_occurrence jsonb := '{}'::jsonb;
  v_result text[] := '{}';
  v_chunk text;
  v_key text;
  v_chunk_array jsonb;
  v_occurrence integer;
  v_rendered text;
begin
  if coalesce(array_length(v_submitted, 1), 0) = 0 then
    return null;
  end if;

  foreach v_chunk in array v_options loop
    v_key := lower(public.admin_statistics_normalize_inline_spacing(v_chunk));
    v_chunk_array := coalesce(v_canonical -> v_key, '[]'::jsonb);
    v_canonical := jsonb_set(
      v_canonical,
      array[v_key],
      v_chunk_array || to_jsonb(v_chunk),
      true
    );
  end loop;

  foreach v_chunk in array v_correct loop
    v_key := lower(public.admin_statistics_normalize_inline_spacing(v_chunk));
    v_occurrence := coalesce((v_correct_occurrence ->> v_key)::integer, 0);
    v_chunk_array := coalesce(v_canonical -> v_key, '[]'::jsonb);
    while jsonb_array_length(v_chunk_array) <= v_occurrence loop
      v_chunk_array := v_chunk_array || 'null'::jsonb;
    end loop;
    v_chunk_array := jsonb_set(
      v_chunk_array,
      array[v_occurrence::text],
      to_jsonb(v_chunk),
      false
    );
    v_canonical := jsonb_set(v_canonical, array[v_key], v_chunk_array, true);
    v_correct_occurrence := jsonb_set(
      v_correct_occurrence,
      array[v_key],
      to_jsonb(v_occurrence + 1),
      true
    );
  end loop;

  foreach v_chunk in array v_submitted loop
    v_key := lower(public.admin_statistics_normalize_inline_spacing(v_chunk));
    v_occurrence := coalesce((v_used_occurrence ->> v_key)::integer, 0);
    v_chunk_array := v_canonical -> v_key;
    if v_chunk_array is not null
       and jsonb_typeof(v_chunk_array) = 'array'
       and jsonb_array_length(v_chunk_array) > v_occurrence
       and (v_chunk_array -> v_occurrence) <> 'null'::jsonb then
      v_chunk := v_chunk_array ->> v_occurrence;
    else
      v_chunk := public.admin_statistics_normalize_inline_spacing(v_chunk);
    end if;
    v_used_occurrence := jsonb_set(
      v_used_occurrence,
      array[v_key],
      to_jsonb(v_occurrence + 1),
      true
    );
    if v_chunk is not null then
      v_result := v_result || v_chunk;
    end if;
  end loop;

  if coalesce(array_length(v_result, 1), 0) = 0 then
    return null;
  end if;

  v_rendered := array_to_string(v_result, ' ');
  v_rendered := replace(replace(replace(v_rendered, '[', ''), ']', ''), '"', '');
  v_rendered := btrim(regexp_replace(v_rendered, '[[:space:]]+', ' ', 'g'));
  return nullif(v_rendered, '');
end;
$$;

create or replace function public.admin_statistics_ctw_answer_key(p_value text)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select case
    when nullif(btrim(coalesce(p_value, '')), '') is null then null
    else lower(btrim(regexp_replace(
      normalize(btrim(p_value), NFKC),
      '[[:space:]]+',
      ' ',
      'g'
    )))
  end;
$$;

create or replace function public.admin_statistics_plain_answer_key(p_value text)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select nullif(btrim(coalesce(p_value, '')), '');
$$;

-- ---------------------------------------------------------------------------
-- 4. Row-level GroupAttempt facts
-- ---------------------------------------------------------------------------
-- Saved-score facts only. Answer rows are deliberately absent from this view
-- so BAS / Reading rankings can stay on the attempt layer.
create or replace view public.admin_statistics_group_attempts
with (security_invoker = true)
as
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
  null::integer as correct_answer_rows
from public.attempts attempt
join public.admin_statistics_students scoped
  on scoped.student_id = attempt.student_id
join lateral (
  select candidate.item_id
  from public.practice_item_sources candidate
  where candidate.task_type = 'build_sentence'
    and candidate.source_set_id = attempt.set_id::text
  order by candidate.is_canonical desc nulls last, candidate.source_id
  limit 1
) source on true
left join public.admin_statistics_bas_item_question_counts counts
  on counts.item_id = source.item_id::text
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
  null::integer as correct_answer_rows
from public.reading_attempts attempt
join public.admin_statistics_students scoped
  on scoped.student_id = attempt.student_id
join public.reading_logical_items item
  on item.logical_item_id = attempt.logical_item_id
where attempt.status = 'submitted'
  and attempt.submitted_at is not null

union all

select
  'full_set:' || module.module_attempt_id::text || ':' || answers.occurrence_id
    as group_attempt_id,
  'reading_full_set'::text as source_kind,
  item.module as practice_type,
  full_set.student_id,
  answers.logical_item_id as item_id,
  full_set.attempt_id as parent_attempt_id,
  module.module_attempt_id,
  full_set.full_set_id,
  module.module_number,
  answers.occurrence_id,
  module.started_at,
  module.submitted_at as completed_at,
  case
    when answers.elapsed_seconds_complete
      and coalesce(item.scored_item_count, 0) > 0
      and answers.answer_rows = item.scored_item_count
      then answers.elapsed_seconds
    else null
  end as elapsed_seconds,
  (
    answers.elapsed_seconds_complete
    and coalesce(item.scored_item_count, 0) > 0
    and answers.answer_rows = item.scored_item_count
  ) as elapsed_seconds_complete,
  coalesce(item.scored_item_count, 0) as expected_points,
  answers.correct_answer_rows as attempt_correct,
  answers.answer_rows as attempt_total,
  case
    when answers.answer_rows > 0
      then round(answers.correct_answer_rows::numeric / answers.answer_rows, 6)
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
      and answers.distinct_answer_rows = answers.answer_rows
      and answers.graded_answer_rows = answers.answer_rows
      and answers.ungraded_answer_rows = 0,
    false
  ) as saved_score_valid,
  'scoring_points'::text as score_origin,
  answers.answer_rows,
  answers.graded_answer_rows,
  answers.correct_answer_rows
from (
  select
    question_answer.module_attempt_id,
    question_answer.occurrence_id,
    question_answer.logical_item_id,
    sum(question_answer.answer_rows)::integer as answer_rows,
    sum(question_answer.graded_answer_rows)::integer as graded_answer_rows,
    sum(question_answer.correct_answer_rows)::integer as correct_answer_rows,
    sum(question_answer.distinct_slot_rows)::integer as distinct_answer_rows,
    sum(question_answer.ungraded_answer_rows)::integer as ungraded_answer_rows,
    count(*)::integer as question_count,
    count(*) filter (where question_answer.question_time_seconds is not null)::integer
      as timed_question_count,
    case
      when count(*) > 0
        and count(*) filter (where question_answer.question_time_seconds is not null) = count(*)
        then sum(question_answer.question_time_seconds)::integer
      else null
    end as elapsed_seconds,
    (
      count(*) > 0
      and count(*) filter (where question_answer.question_time_seconds is not null) = count(*)
    ) as elapsed_seconds_complete
  from (
    select
      answer.module_attempt_id,
      answer.occurrence_id,
      answer.logical_item_id,
      answer.question_id,
      count(*)::integer as answer_rows,
      count(*) filter (where answer.is_correct is not null)::integer
        as graded_answer_rows,
      count(*) filter (where answer.is_correct)::integer as correct_answer_rows,
      count(distinct coalesce(answer.slot_id, ''))::integer as distinct_slot_rows,
      count(*) filter (where answer.is_correct is null)::integer
        as ungraded_answer_rows,
      -- The app stores the same question time on every CTW slot row. Require
      -- every row of the question to be timed, then take one value per question
      -- so slots never multiply the same question's time.
      case
        when count(*) = count(*) filter (where answer.question_time_seconds is not null)
          then max(answer.question_time_seconds)::integer
        else null
      end as question_time_seconds
    from public.reading_full_set_answers answer
    group by
      answer.module_attempt_id,
      answer.occurrence_id,
      answer.logical_item_id,
      answer.question_id
  ) question_answer
  group by
    question_answer.module_attempt_id,
    question_answer.occurrence_id,
    question_answer.logical_item_id
) answers
join public.reading_full_set_module_attempts module
  on module.module_attempt_id = answers.module_attempt_id
 and module.status = 'submitted'
join public.reading_full_set_attempts full_set
  on full_set.attempt_id = module.attempt_id
 and full_set.status = 'completed'
join public.admin_statistics_students scoped
  on scoped.student_id = full_set.student_id
join public.reading_logical_items item
  on item.logical_item_id = answers.logical_item_id;

-- ---------------------------------------------------------------------------
-- 5. Row-level Answer facts
-- ---------------------------------------------------------------------------
create or replace view public.admin_statistics_answer_facts
with (security_invoker = true)
as
-- 4a. Formal BAS answers. The logical question identity comes from the
-- practice item's canonical/reused source mapping; raw question ids stay intact.
select
  'bas_formal:' || answer.attempt_answer_id::text as answer_fact_id,
  'bas_formal'::text as source_kind,
  'build_sentence'::text as practice_type,
  false as is_specialty,
  attempt.student_id,
  source.item_id::text as item_id,
  'bas:' || attempt.attempt_id::text as group_attempt_id,
  attempt.attempt_id::text as source_attempt_id,
  null::uuid as parent_attempt_id,
  null::smallint as module_number,
  answer.question_id::text as question_id,
  case
    when mapping.logical_question_order is not null
      then 'q:' || lpad(mapping.logical_question_order::text, 2, '0')
    else 'q:' || answer.question_id::text
  end as question_identity,
  case
    when mapping.logical_question_order is not null
      then 'q:' || lpad(mapping.logical_question_order::text, 2, '0')
    else 'q:' || answer.question_id::text
  end as point_identity,
  coalesce(mapping.logical_question_order, answer.question_order) as question_order,
  coalesce(mapping.logical_question_order, answer.question_order) as point_order,
  'order_text'::text as answer_kind,
  answer.submitted_order_text as raw_answer,
  case
    when nullif(btrim(coalesce(answer.submitted_order_text, '')), '') is not null
      then public.admin_statistics_standardize_order_answer(
        answer.submitted_order_text,
        question.options_text,
        question.correct_order_text
      )
    else null
  end as answer_group_key,
  answer.is_correct is not null as is_graded,
  nullif(btrim(coalesce(answer.submitted_order_text, '')), '') is not null
    as is_answered,
  answer.is_correct,
  coalesce(
    answer.is_correct is not null
      and nullif(btrim(coalesce(answer.submitted_order_text, '')), '') is not null,
    false
  ) as is_valid_sample,
  mapping.logical_question_order is not null as identity_reliable,
  coalesce(
    nullif(btrim(answer.grammar_tags_text), ''),
    nullif(btrim(question.grammar_tags_text), '')
  ) as grammar_tags,
  case
    when nullif(btrim(answer.grammar_tags_text), '') is not null then 'snapshot'
    when nullif(btrim(question.grammar_tags_text), '') is not null then 'question'
    else null
  end as grammar_tags_source,
  null::text as question_category,
  null::text as session_question_category,
  null::text as specialty_category,
  answer.answered_at,
  answer.question_time_seconds,
  attempt.submitted_at as group_completed_at
from public.attempt_answers answer
join public.attempts attempt
  on attempt.attempt_id = answer.attempt_id
join public.admin_statistics_students scoped
  on scoped.student_id = attempt.student_id
join lateral (
  select candidate.source_id, candidate.item_id
  from public.practice_item_sources candidate
  where candidate.task_type = 'build_sentence'
    and candidate.source_set_id = attempt.set_id::text
  order by candidate.is_canonical desc nulls last, candidate.source_id
  limit 1
) source on true
left join lateral (
  select mapping.logical_question_order
  from public.practice_item_question_map mapping
  where mapping.source_id = source.source_id
    and mapping.source_question_id = answer.question_id::text
  order by mapping.logical_question_order
  limit 1
) mapping on true
left join public.questions question
  on question.question_id::text = answer.question_id::text

union all

-- 4b. BAS Grammar specialty answers. They keep their canonical logical
-- question identity for all-error analysis but never enter a group attempt.
select
  'bas_grammar:' || answer.attempt_answer_id::text as answer_fact_id,
  'bas_grammar'::text as source_kind,
  'build_sentence'::text as practice_type,
  true as is_specialty,
  attempt.student_id,
  coalesce(source.item_id::text, 'grammar_unmapped:' || coalesce(answer.set_id::text, ''))
    as item_id,
  'bas_grammar:' || attempt.attempt_id::text as group_attempt_id,
  attempt.attempt_id::text as source_attempt_id,
  null::uuid as parent_attempt_id,
  null::smallint as module_number,
  answer.question_id::text as question_id,
  case
    when mapping.logical_question_order is not null
      then 'q:' || lpad(mapping.logical_question_order::text, 2, '0')
    else 'q:' || answer.question_id::text
  end as question_identity,
  case
    when mapping.logical_question_order is not null
      then 'q:' || lpad(mapping.logical_question_order::text, 2, '0')
    else 'q:' || answer.question_id::text
  end as point_identity,
  coalesce(mapping.logical_question_order, answer.question_order) as question_order,
  coalesce(mapping.logical_question_order, answer.question_order) as point_order,
  'order_text'::text as answer_kind,
  answer.submitted_order_text as raw_answer,
  case
    when nullif(btrim(coalesce(answer.submitted_order_text, '')), '') is not null
      then public.admin_statistics_standardize_order_answer(
        answer.submitted_order_text,
        question.options_text,
        question.correct_order_text
      )
    else null
  end as answer_group_key,
  answer.is_correct is not null as is_graded,
  nullif(btrim(coalesce(answer.submitted_order_text, '')), '') is not null
    as is_answered,
  answer.is_correct,
  coalesce(
    answer.is_correct is not null
      and nullif(btrim(coalesce(answer.submitted_order_text, '')), '') is not null,
    false
  ) as is_valid_sample,
  mapping.logical_question_order is not null as identity_reliable,
  coalesce(
    nullif(btrim(answer.grammar_tags_text), ''),
    nullif(btrim(question.grammar_tags_text), '')
  ) as grammar_tags,
  case
    when nullif(btrim(answer.grammar_tags_text), '') is not null then 'snapshot'
    when nullif(btrim(question.grammar_tags_text), '') is not null then 'question'
    else null
  end as grammar_tags_source,
  null::text as question_category,
  null::text as session_question_category,
  grammar_session.category as specialty_category,
  answer.answered_at,
  answer.question_time_seconds,
  attempt.submitted_at as group_completed_at
from public.attempt_answers answer
join public.attempts attempt
  on attempt.attempt_id = answer.attempt_id
join public.admin_statistics_students scoped
  on scoped.student_id = attempt.student_id
left join lateral (
  select candidate.source_id, candidate.item_id
  from public.practice_item_sources candidate
  where candidate.task_type = 'build_sentence'
    and candidate.source_set_id = answer.set_id::text
  order by candidate.is_canonical desc nulls last, candidate.source_id
  limit 1
) source on true
left join lateral (
  select mapping.logical_question_order
  from public.practice_item_question_map mapping
  where mapping.source_id = source.source_id
    and mapping.source_question_id = answer.question_id::text
  order by mapping.logical_question_order
  limit 1
) mapping on true
left join public.questions question
  on question.question_id::text = answer.question_id::text
left join public.bas_grammar_practice_sessions grammar_session
  on grammar_session.attempt_id = attempt.attempt_id
 and grammar_session.status = 'completed'
where attempt.set_id::text like 'grammar-%'
  and attempt.submitted_at is not null

union all

-- 4c. Independent Reading answers.
select
  'reading_independent:' || answer.attempt_answer_id::text as answer_fact_id,
  'reading_independent'::text as source_kind,
  attempt.task_type as practice_type,
  false as is_specialty,
  attempt.student_id,
  attempt.logical_item_id as item_id,
  'reading:' || attempt.attempt_id::text as group_attempt_id,
  attempt.attempt_id::text as source_attempt_id,
  null::uuid as parent_attempt_id,
  null::smallint as module_number,
  answer.question_id as question_id,
  'q:' || answer.question_id as question_identity,
  case
    when answer.answer_kind = 'ctw_slot'
      then 'q:' || answer.question_id || ':' || coalesce(answer.slot_id, '')
    else 'q:' || answer.question_id
  end as point_identity,
  question.question_order as question_order,
  coalesce(slot.slot_order, question.question_order) as point_order,
  answer.answer_kind,
  answer.student_answer as raw_answer,
  case
    when answer.answer_kind = 'ctw_slot'
      then public.admin_statistics_ctw_answer_key(answer.student_answer)
    else public.admin_statistics_plain_answer_key(answer.student_answer)
  end as answer_group_key,
  answer.is_correct is not null as is_graded,
  nullif(btrim(coalesce(answer.student_answer, '')), '') is not null as is_answered,
  answer.is_correct,
  coalesce(
    answer.is_correct is not null
      and nullif(btrim(coalesce(answer.student_answer, '')), '') is not null,
    false
  ) as is_valid_sample,
  question.question_id is not null as identity_reliable,
  null::text as grammar_tags,
  null::text as grammar_tags_source,
  question.question_category,
  null::text as session_question_category,
  null::text as specialty_category,
  answer.created_at as answered_at,
  answer.question_time_seconds,
  attempt.submitted_at as group_completed_at
from public.reading_attempt_answers answer
join public.reading_attempts attempt
  on attempt.attempt_id = answer.attempt_id
 and attempt.status = 'submitted'
join public.admin_statistics_students scoped
  on scoped.student_id = attempt.student_id
left join public.reading_questions question
  on question.question_id = answer.question_id
 and question.logical_item_id = answer.logical_item_id
left join public.reading_ctw_slots slot
  on answer.answer_kind = 'ctw_slot'
 and slot.question_id = answer.question_id
 and slot.slot_id = answer.slot_id

union all

-- 4d. Full Set child-group answers. The occurrence id is kept as its own
-- identity; the historical reading_occurrence_full_set_id helper is not used,
-- so a NULL legacy identity can never merge two occurrences.
select
  'reading_full_set:' || answer.answer_id::text as answer_fact_id,
  'reading_full_set'::text as source_kind,
  item.module as practice_type,
  false as is_specialty,
  full_set.student_id,
  answer.logical_item_id as item_id,
  'full_set:' || answer.module_attempt_id::text || ':' || answer.occurrence_id
    as group_attempt_id,
  answer.module_attempt_id::text as source_attempt_id,
  full_set.attempt_id as parent_attempt_id,
  module.module_number,
  answer.question_id as question_id,
  'q:' || answer.question_id as question_identity,
  case
    when answer.answer_kind = 'ctw_slot'
      then 'q:' || answer.question_id || ':' || coalesce(answer.slot_id, '')
    else 'q:' || answer.question_id
  end as point_identity,
  question.question_order as question_order,
  coalesce(slot.slot_order, question.question_order) as point_order,
  answer.answer_kind,
  answer.student_answer as raw_answer,
  case
    when answer.answer_kind = 'ctw_slot'
      then public.admin_statistics_ctw_answer_key(answer.student_answer)
    else public.admin_statistics_plain_answer_key(answer.student_answer)
  end as answer_group_key,
  answer.is_correct is not null as is_graded,
  nullif(btrim(coalesce(answer.student_answer, '')), '') is not null as is_answered,
  answer.is_correct,
  coalesce(
    answer.is_correct is not null
      and nullif(btrim(coalesce(answer.student_answer, '')), '') is not null,
    false
  ) as is_valid_sample,
  question.question_id is not null as identity_reliable,
  null::text as grammar_tags,
  null::text as grammar_tags_source,
  question.question_category,
  null::text as session_question_category,
  null::text as specialty_category,
  coalesce(answer.updated_at, answer.created_at) as answered_at,
  answer.question_time_seconds,
  module.submitted_at as group_completed_at
from public.reading_full_set_answers answer
join public.reading_full_set_module_attempts module
  on module.module_attempt_id = answer.module_attempt_id
 and module.status = 'submitted'
join public.reading_full_set_attempts full_set
  on full_set.attempt_id = module.attempt_id
 and full_set.status = 'completed'
join public.admin_statistics_students scoped
  on scoped.student_id = full_set.student_id
join public.reading_logical_items item
  on item.logical_item_id = answer.logical_item_id
left join public.reading_questions question
  on question.question_id = answer.question_id
 and question.logical_item_id = answer.logical_item_id
left join public.reading_ctw_slots slot
  on answer.answer_kind = 'ctw_slot'
 and slot.question_id = answer.question_id
 and slot.slot_id = answer.slot_id

union all

-- 4e. RAP Question Category specialty answers. Current question category is
-- kept next to the historical session category for audit; neither excludes an
-- answer from all-error analysis.
select
  'rap_category:' || answer.answer_id::text as answer_fact_id,
  'rap_category'::text as source_kind,
  'rap'::text as practice_type,
  true as is_specialty,
  session.student_id,
  answer.logical_item_id as item_id,
  'rap_category:' || session.session_id::text as group_attempt_id,
  session.session_id::text as source_attempt_id,
  null::uuid as parent_attempt_id,
  null::smallint as module_number,
  answer.question_id as question_id,
  'q:' || answer.question_id as question_identity,
  'q:' || answer.question_id as point_identity,
  question.question_order as question_order,
  question.question_order as point_order,
  answer.answer_kind,
  answer.student_answer as raw_answer,
  case
    when answer.answer_kind = 'ctw_slot'
      then public.admin_statistics_ctw_answer_key(answer.student_answer)
    else public.admin_statistics_plain_answer_key(answer.student_answer)
  end as answer_group_key,
  answer.is_correct is not null as is_graded,
  nullif(btrim(coalesce(answer.student_answer, '')), '') is not null as is_answered,
  answer.is_correct,
  coalesce(
    answer.is_correct is not null
      and nullif(btrim(coalesce(answer.student_answer, '')), '') is not null,
    false
  ) as is_valid_sample,
  question.question_id is not null as identity_reliable,
  null::text as grammar_tags,
  null::text as grammar_tags_source,
  question.question_category,
  session.question_category as session_question_category,
  session.question_category as specialty_category,
  answer.created_at as answered_at,
  answer.question_time_seconds,
  session.completed_at as group_completed_at
from public.reading_question_category_session_answers answer
join public.reading_question_category_sessions session
  on session.session_id = answer.session_id
 and session.status = 'completed'
join public.admin_statistics_students scoped
  on scoped.student_id = session.student_id
left join public.reading_questions question
  on question.question_id = answer.question_id
 and question.logical_item_id = answer.logical_item_id;

-- ---------------------------------------------------------------------------
-- 6. Resolved group scores
-- ---------------------------------------------------------------------------
-- Branch 1 is the normal attempt-layer path. Branch 2 reads answers only for
-- rows whose saved score is not reliable, and only accepts complete, graded,
-- duplicate-free answer rows with reliable logical identity.
create or replace view public.admin_statistics_group_attempts_resolved
with (security_invoker = true)
as
select
  attempt.group_attempt_id,
  attempt.source_kind,
  attempt.practice_type,
  attempt.student_id,
  attempt.item_id,
  attempt.parent_attempt_id,
  attempt.module_attempt_id,
  attempt.full_set_id,
  attempt.module_number,
  attempt.occurrence_id,
  attempt.started_at,
  attempt.completed_at,
  attempt.elapsed_seconds,
  attempt.elapsed_seconds_complete,
  attempt.expected_points,
  attempt.attempt_correct,
  attempt.attempt_total,
  attempt.attempt_accuracy,
  attempt.attempt_total_matches,
  attempt.saved_score_valid,
  attempt.score_origin,
  attempt.answer_rows,
  attempt.graded_answer_rows,
  attempt.correct_answer_rows,
  attempt.answer_rows as observed_answer_rows,
  attempt.graded_answer_rows as observed_graded_rows,
  attempt.correct_answer_rows as observed_correct_rows,
  true as is_complete,
  attempt.attempt_correct as effective_correct,
  attempt.attempt_total as effective_total,
  attempt.attempt_accuracy as effective_accuracy,
  case
    when attempt.score_origin = 'scoring_points' then 'scoring_points'
    else 'saved_score'
  end as score_status
from public.admin_statistics_group_attempts attempt
where attempt.saved_score_valid

union all

select
  attempt.group_attempt_id,
  attempt.source_kind,
  attempt.practice_type,
  attempt.student_id,
  attempt.item_id,
  attempt.parent_attempt_id,
  attempt.module_attempt_id,
  attempt.full_set_id,
  attempt.module_number,
  attempt.occurrence_id,
  attempt.started_at,
  attempt.completed_at,
  attempt.elapsed_seconds,
  attempt.elapsed_seconds_complete,
  attempt.expected_points,
  attempt.attempt_correct,
  attempt.attempt_total,
  attempt.attempt_accuracy,
  attempt.attempt_total_matches,
  attempt.saved_score_valid,
  attempt.score_origin,
  coalesce(coverage.answer_rows, 0),
  coalesce(coverage.graded_rows, 0),
  coalesce(coverage.correct_rows, 0),
  coalesce(coverage.answer_rows, 0) as observed_answer_rows,
  coalesce(coverage.graded_rows, 0) as observed_graded_rows,
  coalesce(coverage.correct_rows, 0) as observed_correct_rows,
  coalesce(
    attempt.attempt_total_matches or coverage.answer_complete,
    false
  ) as is_complete,
  case when coverage.answer_complete then coverage.correct_rows end
    as effective_correct,
  case when coverage.answer_complete then attempt.expected_points end
    as effective_total,
  case
    when coverage.answer_complete and attempt.expected_points > 0
      then round(coverage.correct_rows::numeric / attempt.expected_points, 6)
    else null
  end as effective_accuracy,
  case
    when coverage.answer_complete then 'answer_fallback'
    when coalesce(attempt.attempt_total_matches, false) then 'unavailable'
    else 'incomplete'
  end as score_status
from (
  select *
  from public.admin_statistics_group_attempts
  where not saved_score_valid
) attempt
left join lateral (
  select
    stats.answer_rows,
    stats.distinct_points,
    stats.graded_rows,
    stats.correct_rows,
    stats.ungraded_rows,
    (
      attempt.expected_points > 0
      and stats.answer_rows = attempt.expected_points
      and stats.distinct_points = attempt.expected_points
      and stats.ungraded_rows = 0
      and stats.graded_rows = stats.answer_rows
    ) as answer_complete
  from (
    select
      count(*)::integer as answer_rows,
      count(distinct fact.point_identity)::integer as distinct_points,
      count(*) filter (where fact.is_graded)::integer as graded_rows,
      count(*) filter (where fact.is_graded and fact.is_correct)::integer
        as correct_rows,
      count(*) filter (where not fact.is_graded)::integer as ungraded_rows
    from public.admin_statistics_answer_facts fact
    where fact.group_attempt_id = attempt.group_attempt_id
      and fact.identity_reliable
  ) stats
) coverage on true;

-- First and latest complete group attempts are fixed over the FULL history for
-- each student/item/practice type. Callers apply a time range only afterwards.
create or replace view public.admin_statistics_group_first_attempts
with (security_invoker = true)
as
select distinct on (attempt.student_id, attempt.item_id, attempt.practice_type)
  attempt.*
from public.admin_statistics_group_attempts_resolved attempt
where attempt.is_complete
order by
  attempt.student_id,
  attempt.item_id,
  attempt.practice_type,
  attempt.completed_at asc nulls last,
  attempt.group_attempt_id asc;

create or replace view public.admin_statistics_group_latest_attempts
with (security_invoker = true)
as
select distinct on (attempt.student_id, attempt.item_id, attempt.practice_type)
  attempt.*
from public.admin_statistics_group_attempts_resolved attempt
where attempt.is_complete
order by
  attempt.student_id,
  attempt.item_id,
  attempt.practice_type,
  attempt.completed_at desc nulls last,
  attempt.group_attempt_id desc;

-- ---------------------------------------------------------------------------
-- 7. Full Set parent facts (one row per completed Full Set attempt)
-- ---------------------------------------------------------------------------
create or replace view public.admin_statistics_full_set_attempts
with (security_invoker = true)
as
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
  -- Audit only. Never present this as actual practice time.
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

-- Full Set parent first-practice selection. Identity is fixed over the FULL
-- history for each student + full_set_id before any time range is applied.
create or replace view public.admin_statistics_full_set_first_attempts
with (security_invoker = true)
as
select distinct on (attempt.student_id, attempt.full_set_id)
  attempt.*
from public.admin_statistics_full_set_attempts attempt
where attempt.is_complete
order by
  attempt.student_id,
  attempt.full_set_id,
  attempt.completed_at asc nulls last,
  attempt.full_set_attempt_id asc;

-- Child groups belonging to each student's first completion of a Full Set.
-- Full Set detail must use these rows, not the global CTW/RDL/RAP first group.
create or replace view public.admin_statistics_full_set_first_group_attempts
with (security_invoker = true)
as
select
  group_attempt.*,
  first_attempt.full_set_attempt_id,
  first_attempt.completed_at as full_set_completed_at
from public.admin_statistics_full_set_first_attempts first_attempt
join public.admin_statistics_group_attempts_resolved group_attempt
  on group_attempt.parent_attempt_id = first_attempt.full_set_attempt_id
where group_attempt.source_kind = 'reading_full_set';

-- ---------------------------------------------------------------------------
-- 8. Specialty practice sessions (BAS Grammar and RAP Question Category)
-- ---------------------------------------------------------------------------
create or replace view public.admin_statistics_specialty_sessions
with (security_invoker = true)
as
-- 7a. New BAS Grammar persisted session: authoritative count/time row.
select
  'bas_grammar'::text as specialty_kind,
  'session'::text as record_kind,
  session.student_id,
  'bas_grammar_session:' || session.session_id::text as practice_id,
  session.session_id,
  session.attempt_id,
  session.category,
  session.elapsed_seconds,
  session.total_questions as total_points,
  session.correct_count as correct_points,
  case
    when session.total_questions > 0
      then round(session.correct_count::numeric / session.total_questions, 6)
    else null
  end as accuracy,
  session.completed_at
from public.bas_grammar_practice_sessions session
join public.admin_statistics_students scoped
  on scoped.student_id = session.student_id
where session.status = 'completed'
  and session.completed_at is not null

union all

-- 7b. Legacy / unlinked grammar attempts. A completed new session's attempt is
-- explicitly removed here, so session + attempt cannot be counted twice.
select
  'bas_grammar'::text as specialty_kind,
  'legacy_attempt'::text as record_kind,
  attempt.student_id,
  'bas_grammar_attempt:' || attempt.attempt_id::text as practice_id,
  null::uuid as session_id,
  attempt.attempt_id,
  null::text as category,
  attempt.time_spent_seconds,
  attempt.total_questions as total_points,
  attempt.correct_count as correct_points,
  case
    when attempt.total_questions > 0
      then round(attempt.correct_count::numeric / attempt.total_questions, 6)
    else null
  end as accuracy,
  attempt.submitted_at as completed_at
from public.attempts attempt
join public.admin_statistics_students scoped
  on scoped.student_id = attempt.student_id
where attempt.set_id::text like 'grammar-%'
  and attempt.submitted_at is not null
  and not exists (
    select 1
    from public.bas_grammar_practice_sessions session
    where session.status = 'completed'
      and (
        session.attempt_id = attempt.attempt_id
        or attempt.set_id::text = 'grammar-random-' || session.session_id::text
      )
  )

union all

-- 7c. RAP Question Category sessions.
select
  'rap_category'::text as specialty_kind,
  'category_session'::text as record_kind,
  session.student_id,
  'rap_category_session:' || session.session_id::text as practice_id,
  session.session_id,
  null::uuid as attempt_id,
  session.question_category as category,
  session.elapsed_seconds,
  session.total_points,
  session.correct_points,
  case
    when session.total_points > 0
      then round(session.correct_points::numeric / session.total_points, 6)
    else null
  end as accuracy,
  session.completed_at
from public.reading_question_category_sessions session
join public.admin_statistics_students scoped
  on scoped.student_id = session.student_id
where session.status = 'completed'
  and session.completed_at is not null;

-- ---------------------------------------------------------------------------
-- 9. Base RPCs
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_scope_summary()
returns table (
  active_student_count integer,
  scope_student_count integer,
  total_excluded_count integer,
  excluded_test_account_count integer,
  excluded_admin_count integer,
  excluded_teacher_count integer,
  excluded_inactive_student_count integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    (
      select count(*)::integer
      from public.profiles profile
      where profile.role::text = 'student' and profile.is_active
    ) as active_student_count,
    (select count(*)::integer from public.admin_statistics_students) as scope_student_count,
    (
      select count(*)::integer
      from public.profiles profile
      where profile.role::text = 'student'
        and (
          not profile.is_active
          or exists (
            select 1 from public.admin_statistics_excluded_accounts excluded
            where excluded.account_id = profile.id
          )
        )
    ) as total_excluded_count,
    (
      select count(*)::integer
      from public.admin_statistics_excluded_accounts excluded
      join public.profiles profile on profile.id = excluded.account_id
      where profile.role::text = 'student' and profile.is_active
    ) as excluded_test_account_count,
    (
      select count(*)::integer
      from public.profiles profile
      where profile.role::text = 'admin'
    ) as excluded_admin_count,
    (
      select count(*)::integer
      from public.profiles profile
      where profile.role::text = 'teacher'
    ) as excluded_teacher_count,
    (
      select count(*)::integer
      from public.profiles profile
      where profile.role::text = 'student' and not profile.is_active
    ) as excluded_inactive_student_count;
$$;

create or replace function public.admin_stats_group_activity(
  p_student_ids uuid[] default null,
  p_item_ids text[] default null,
  p_practice_types text[] default null,
  p_source_kinds text[] default null,
  p_from date default null,
  p_to date default null,
  p_search text default null,
  p_page integer default 1,
  p_page_size integer default 25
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
  v_page_size integer := least(greatest(coalesce(p_page_size, 25), 1), 200);
begin
  return query
  with scoped_attempts as (
    select fact.*
    from public.admin_statistics_group_attempts_resolved fact
    where (p_student_ids is null or fact.student_id = any(p_student_ids))
      and (p_practice_types is null or fact.practice_type = any(p_practice_types))
      and (p_source_kinds is null or fact.source_kind = any(p_source_kinds))
  ),
  ranged_attempts as (
    select fact.*
    from scoped_attempts fact
    where (p_from is null or (fact.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null or (fact.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  item_scope as (
    select distinct fact.item_id, fact.practice_type
    from ranged_attempts fact
  ),
  all_aggregate as (
    select
      fact.item_id,
      fact.practice_type,
      count(*)::bigint as group_attempt_count,
      count(*) filter (where fact.is_complete)::bigint as complete_attempt_count,
      count(distinct fact.student_id) filter (where fact.is_complete)::bigint
        as participant_count,
      count(*) filter (where fact.is_complete and fact.effective_accuracy is not null)::bigint
        as scored_attempt_count,
      coalesce(sum(fact.effective_correct) filter (
        where fact.is_complete and fact.effective_accuracy is not null
      ), 0)::bigint as all_correct,
      coalesce(sum(fact.effective_total) filter (
        where fact.is_complete and fact.effective_accuracy is not null
      ), 0)::bigint as all_total
    from ranged_attempts fact
    group by fact.item_id, fact.practice_type
  ),
  first_aggregate as (
    select
      first_attempt.item_id,
      first_attempt.practice_type,
      count(*)::bigint as first_sample_students,
      count(*) filter (where first_attempt.effective_accuracy is not null)::bigint
        as first_valid_students,
      coalesce(sum(first_attempt.effective_correct) filter (
        where first_attempt.effective_accuracy is not null
      ), 0)::bigint as first_correct,
      coalesce(sum(first_attempt.effective_total) filter (
        where first_attempt.effective_accuracy is not null
      ), 0)::bigint as first_total
    from public.admin_statistics_group_first_attempts first_attempt
    where (p_student_ids is null or first_attempt.student_id = any(p_student_ids))
      and (p_practice_types is null or first_attempt.practice_type = any(p_practice_types))
      and (p_from is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
    group by first_attempt.item_id, first_attempt.practice_type
  ),
  latest_aggregate as (
    select
      latest_attempt.item_id,
      latest_attempt.practice_type,
      count(*)::bigint as latest_sample_students,
      count(*) filter (where latest_attempt.effective_accuracy is not null)::bigint
        as latest_valid_students,
      coalesce(sum(latest_attempt.effective_correct) filter (
        where latest_attempt.effective_accuracy is not null
      ), 0)::bigint as latest_correct,
      coalesce(sum(latest_attempt.effective_total) filter (
        where latest_attempt.effective_accuracy is not null
      ), 0)::bigint as latest_total
    from public.admin_statistics_group_latest_attempts latest_attempt
    where (p_student_ids is null or latest_attempt.student_id = any(p_student_ids))
      and (p_practice_types is null or latest_attempt.practice_type = any(p_practice_types))
      and (p_from is null
        or (latest_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (latest_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
    group by latest_attempt.item_id, latest_attempt.practice_type
  ),
  combined as (
    select
      item_scope.item_id,
      item_scope.practice_type,
      coalesce(all_aggregate.group_attempt_count, 0)::bigint as group_attempt_count,
      coalesce(all_aggregate.complete_attempt_count, 0)::bigint as complete_attempt_count,
      coalesce(all_aggregate.participant_count, 0)::bigint as participant_count,
      coalesce(all_aggregate.scored_attempt_count, 0)::bigint as scored_attempt_count,
      coalesce(all_aggregate.all_correct, 0)::bigint as all_correct,
      coalesce(all_aggregate.all_total, 0)::bigint as all_total,
      case
        when coalesce(all_aggregate.all_total, 0) > 0
          then round(all_aggregate.all_correct::numeric / all_aggregate.all_total, 6)
        else null
      end as all_accuracy,
      coalesce(first_aggregate.first_sample_students, 0)::bigint
        as first_sample_students,
      coalesce(first_aggregate.first_valid_students, 0)::bigint
        as first_valid_students,
      coalesce(first_aggregate.first_correct, 0)::bigint as first_correct,
      coalesce(first_aggregate.first_total, 0)::bigint as first_total,
      case
        when coalesce(first_aggregate.first_total, 0) > 0
          then round(first_aggregate.first_correct::numeric / first_aggregate.first_total, 6)
        else null
      end as first_accuracy,
      coalesce(latest_aggregate.latest_sample_students, 0)::bigint
        as latest_sample_students,
      coalesce(latest_aggregate.latest_valid_students, 0)::bigint
        as latest_valid_students,
      coalesce(latest_aggregate.latest_correct, 0)::bigint as latest_correct,
      coalesce(latest_aggregate.latest_total, 0)::bigint as latest_total,
      case
        when coalesce(latest_aggregate.latest_total, 0) > 0
          then round(latest_aggregate.latest_correct::numeric / latest_aggregate.latest_total, 6)
        else null
      end as latest_accuracy
    from item_scope
    left join all_aggregate
      on all_aggregate.item_id = item_scope.item_id
     and all_aggregate.practice_type = item_scope.practice_type
    left join first_aggregate
      on first_aggregate.item_id = item_scope.item_id
     and first_aggregate.practice_type = item_scope.practice_type
    left join latest_aggregate
      on latest_aggregate.item_id = item_scope.item_id
     and latest_aggregate.practice_type = item_scope.practice_type
  ),
  ranked as (
    select
      combined.*,
      case
        when combined.first_valid_students >= 5
          then (
            rank() over (
              partition by combined.practice_type
              order by case
                when combined.first_valid_students >= 5 then combined.first_accuracy
              end desc nulls last
            )
          )::integer
        else null
      end as accuracy_rank
    from combined
  ),
  filtered as (
    select ranked.*
    from ranked
    where (p_item_ids is null or ranked.item_id = any(p_item_ids))
      and (
        p_search is null
        or nullif(btrim(p_search), '') is null
        or ranked.item_id ilike '%' || btrim(p_search) || '%'
        or ranked.practice_type ilike '%' || btrim(p_search) || '%'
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
    counted.first_valid_students desc,
    counted.participant_count desc,
    counted.item_id asc,
    counted.practice_type asc
  limit v_page_size
  offset ((v_page::bigint - 1) * v_page_size);
end;
$$;

create or replace function public.admin_stats_student_ability(
  p_student_id uuid,
  p_selection text default 'first',
  p_item_ids text[] default null,
  p_practice_types text[] default null,
  p_source_kinds text[] default null,
  p_from date default null,
  p_to date default null
)
returns table (
  student_id uuid,
  item_id text,
  practice_type text,
  selection text,
  attempt_count bigint,
  scored_attempt_count bigint,
  correct_points bigint,
  total_points bigint,
  accuracy numeric,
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
      first_attempt.student_id,
      first_attempt.item_id,
      first_attempt.practice_type,
      first_attempt.completed_at,
      first_attempt.effective_correct,
      first_attempt.effective_total,
      first_attempt.effective_accuracy
    from public.admin_statistics_group_first_attempts first_attempt
    where v_selection = 'first'
      and first_attempt.student_id = p_student_id
      and (p_item_ids is null or first_attempt.item_id = any(p_item_ids))
      and (p_practice_types is null or first_attempt.practice_type = any(p_practice_types))
      and (p_source_kinds is null or first_attempt.source_kind = any(p_source_kinds))
      and (p_from is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)

    union all

    select
      latest_attempt.student_id,
      latest_attempt.item_id,
      latest_attempt.practice_type,
      latest_attempt.completed_at,
      latest_attempt.effective_correct,
      latest_attempt.effective_total,
      latest_attempt.effective_accuracy
    from public.admin_statistics_group_latest_attempts latest_attempt
    where v_selection = 'latest'
      and latest_attempt.student_id = p_student_id
      and (p_item_ids is null or latest_attempt.item_id = any(p_item_ids))
      and (p_practice_types is null or latest_attempt.practice_type = any(p_practice_types))
      and (p_source_kinds is null or latest_attempt.source_kind = any(p_source_kinds))
      and (p_from is null
        or (latest_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (latest_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)

    union all

    select
      fact.student_id,
      fact.item_id,
      fact.practice_type,
      fact.completed_at,
      fact.effective_correct,
      fact.effective_total,
      fact.effective_accuracy
    from public.admin_statistics_group_attempts_resolved fact
    where v_selection = 'all'
      and fact.is_complete
      and fact.student_id = p_student_id
      and (p_item_ids is null or fact.item_id = any(p_item_ids))
      and (p_practice_types is null or fact.practice_type = any(p_practice_types))
      and (p_source_kinds is null or fact.source_kind = any(p_source_kinds))
      and (p_from is null
        or (fact.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  )
  select
    selected.student_id,
    selected.item_id,
    selected.practice_type,
    v_selection,
    count(*)::bigint as attempt_count,
    count(*) filter (where selected.effective_accuracy is not null)::bigint
      as scored_attempt_count,
    coalesce(sum(selected.effective_correct) filter (
      where selected.effective_accuracy is not null
    ), 0)::bigint as correct_points,
    coalesce(sum(selected.effective_total) filter (
      where selected.effective_accuracy is not null
    ), 0)::bigint as total_points,
    case
      when coalesce(sum(selected.effective_total) filter (
        where selected.effective_accuracy is not null
      ), 0) > 0
        then round(
          sum(selected.effective_correct) filter (
            where selected.effective_accuracy is not null
          )::numeric
            / sum(selected.effective_total) filter (
              where selected.effective_accuracy is not null
            ),
          6
        )
      else null
    end as accuracy,
    min(selected.completed_at) as first_practiced_at,
    max(selected.completed_at) as last_practiced_at
  from selected
  group by selected.student_id, selected.item_id, selected.practice_type
  order by selected.item_id, selected.practice_type;
end;
$$;

create or replace function public.admin_stats_question_performance(
  p_student_ids uuid[] default null,
  p_item_ids text[] default null,
  p_practice_types text[] default null,
  p_source_kinds text[] default null,
  p_from date default null,
  p_to date default null,
  p_selection text default 'first',
  p_include_specialty boolean default false,
  p_point_ids text[] default null
)
returns table (
  item_id text,
  practice_type text,
  question_identity text,
  point_identity text,
  question_order integer,
  point_order integer,
  expected_points integer,
  observed_points bigint,
  answer_rows bigint,
  valid_answers bigint,
  correct_answers bigint,
  student_count bigint,
  unanswered_answers bigint,
  ungraded_answers bigint,
  accuracy numeric,
  sample_scope text
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_selection text := lower(btrim(coalesce(p_selection, 'first')));
begin
  if v_selection not in ('first', 'all') then
    raise exception using errcode = '22023', message = 'INVALID_QUESTION_SELECTION';
  end if;

  return query
  with sample_rows as (
    select fact.*
    from public.admin_statistics_answer_facts fact
    join public.admin_statistics_group_first_attempts first_attempt
      on first_attempt.group_attempt_id = fact.group_attempt_id
    where v_selection = 'first'
      and fact.identity_reliable
      and (p_student_ids is null or fact.student_id = any(p_student_ids))
      and (p_item_ids is null or fact.item_id = any(p_item_ids))
      and (p_practice_types is null or fact.practice_type = any(p_practice_types))
      and (p_source_kinds is null or fact.source_kind = any(p_source_kinds))
      and (p_point_ids is null or fact.point_identity = any(p_point_ids))
      and (p_from is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)

    union all

    select fact.*
    from public.admin_statistics_answer_facts fact
    where v_selection = 'all'
      and fact.identity_reliable
      and (p_student_ids is null or fact.student_id = any(p_student_ids))
      and (p_item_ids is null or fact.item_id = any(p_item_ids))
      and (p_practice_types is null or fact.practice_type = any(p_practice_types))
      and (p_source_kinds is null or fact.source_kind = any(p_source_kinds))
      and (p_point_ids is null or fact.point_identity = any(p_point_ids))
      and (p_from is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date <= p_to)
      and (p_include_specialty or not fact.is_specialty)
  ),
  grouped as (
    select
      fact.item_id,
      fact.practice_type,
      fact.question_identity,
      fact.point_identity,
      min(fact.question_order) as question_order,
      min(fact.point_order) as point_order,
      count(*)::bigint as answer_rows,
      count(*) filter (where fact.is_valid_sample)::bigint as valid_answers,
      count(*) filter (where fact.is_valid_sample and fact.is_correct)::bigint
        as correct_answers,
      count(distinct fact.student_id) filter (where fact.is_valid_sample)::bigint
        as student_count,
      count(*) filter (where not fact.is_answered)::bigint as unanswered_answers,
      count(*) filter (where not fact.is_graded)::bigint as ungraded_answers
    from sample_rows fact
    group by fact.item_id, fact.practice_type, fact.question_identity, fact.point_identity
  )
  select
    grouped.item_id,
    grouped.practice_type,
    grouped.question_identity,
    grouped.point_identity,
    grouped.question_order,
    grouped.point_order,
    coalesce(expected.expected_points, 0) as expected_points,
    (count(grouped.point_identity) over (
      partition by grouped.item_id, grouped.practice_type
    ))::bigint as observed_points,
    grouped.answer_rows,
    grouped.valid_answers,
    grouped.correct_answers,
    grouped.student_count,
    grouped.unanswered_answers,
    grouped.ungraded_answers,
    case
      when grouped.valid_answers > 0
        then round(grouped.correct_answers::numeric / grouped.valid_answers, 6)
      else null
    end as accuracy,
    v_selection as sample_scope
  from grouped
  left join public.admin_statistics_item_expected_points expected
    on expected.item_id = grouped.item_id
   and expected.practice_type = grouped.practice_type
  order by grouped.item_id, grouped.practice_type, grouped.question_order, grouped.point_order;
end;
$$;

create or replace function public.admin_stats_answer_distribution(
  p_student_ids uuid[] default null,
  p_item_ids text[] default null,
  p_practice_types text[] default null,
  p_source_kinds text[] default null,
  p_from date default null,
  p_to date default null,
  p_selection text default 'all',
  p_include_specialty boolean default true,
  p_point_ids text[] default null,
  p_page integer default 1,
  p_page_size integer default 50
)
returns table (
  item_id text,
  practice_type text,
  question_identity text,
  point_identity text,
  question_order integer,
  point_order integer,
  answer_kind text,
  answer_group_key text,
  raw_answer text,
  raw_variants text[],
  raw_variant_count integer,
  is_answered boolean,
  is_correct boolean,
  option_id text,
  option_text text,
  option_order integer,
  answer_count bigint,
  student_count bigint,
  specialty_answer_count bigint,
  sample_scope text,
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
  v_page_size integer := least(greatest(coalesce(p_page_size, 50), 1), 200);
begin
  if v_selection not in ('first', 'all') then
    raise exception using errcode = '22023', message = 'INVALID_DISTRIBUTION_SELECTION';
  end if;

  return query
  with sample_rows as (
    select fact.*
    from public.admin_statistics_answer_facts fact
    join public.admin_statistics_group_first_attempts first_attempt
      on first_attempt.group_attempt_id = fact.group_attempt_id
    where v_selection = 'first'
      and fact.identity_reliable
      and fact.is_valid_sample
      and (p_student_ids is null or fact.student_id = any(p_student_ids))
      and (p_item_ids is null or fact.item_id = any(p_item_ids))
      and (p_practice_types is null or fact.practice_type = any(p_practice_types))
      and (p_source_kinds is null or fact.source_kind = any(p_source_kinds))
      and (p_point_ids is null or fact.point_identity = any(p_point_ids))
      and (p_from is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)

    union all

    select fact.*
    from public.admin_statistics_answer_facts fact
    where v_selection = 'all'
      and fact.identity_reliable
      and fact.is_valid_sample
      and (p_student_ids is null or fact.student_id = any(p_student_ids))
      and (p_item_ids is null or fact.item_id = any(p_item_ids))
      and (p_practice_types is null or fact.practice_type = any(p_practice_types))
      and (p_source_kinds is null or fact.source_kind = any(p_source_kinds))
      and (p_point_ids is null or fact.point_identity = any(p_point_ids))
      and (p_from is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date <= p_to)
      and (p_include_specialty or not fact.is_specialty)
  ),
  grouped as (
    select
      fact.item_id,
      fact.practice_type,
      fact.question_identity,
      fact.point_identity,
      min(fact.question_order) as question_order,
      min(fact.point_order) as point_order,
      fact.answer_kind,
      fact.answer_group_key,
      min(fact.raw_answer) as raw_answer,
      array_agg(distinct fact.raw_answer order by fact.raw_answer) as raw_variants,
      count(distinct fact.raw_answer)::integer as raw_variant_count,
      true as is_answered,
      fact.is_correct,
      option.option_id,
      option.option_text,
      option.option_order,
      count(*)::bigint as answer_count,
      count(distinct fact.student_id)::bigint as student_count,
      count(*) filter (where fact.is_specialty)::bigint as specialty_answer_count,
      v_selection as sample_scope
    from sample_rows fact
    left join public.reading_question_options option
      on fact.answer_kind = 'option'
     and option.question_id = fact.question_id
     and option.option_id = fact.answer_group_key
    group by
      fact.item_id,
      fact.practice_type,
      fact.question_identity,
      fact.point_identity,
      fact.answer_kind,
      fact.answer_group_key,
      fact.is_correct,
      option.option_id,
      option.option_text,
      option.option_order
  ),
  counted as (
    select grouped.*, (count(*) over ())::bigint as total_count
    from grouped
  )
  select
    counted.item_id,
    counted.practice_type,
    counted.question_identity,
    counted.point_identity,
    counted.question_order,
    counted.point_order,
    counted.answer_kind,
    counted.answer_group_key,
    counted.raw_answer,
    counted.raw_variants,
    counted.raw_variant_count,
    counted.is_answered,
    counted.is_correct,
    counted.option_id,
    counted.option_text,
    counted.option_order,
    counted.answer_count,
    counted.student_count,
    counted.specialty_answer_count,
    counted.sample_scope,
    counted.total_count
  from counted
  order by
    counted.answer_count desc,
    counted.is_correct asc,
    counted.item_id,
    counted.practice_type,
    counted.question_order,
    counted.point_order,
    counted.answer_group_key nulls last
  limit v_page_size
  offset ((v_page::bigint - 1) * v_page_size);
end;
$$;

create or replace function public.admin_stats_specialty_summary(
  p_student_ids uuid[] default null,
  p_from date default null,
  p_to date default null
)
returns table (
  specialty_kind text,
  student_id uuid,
  practice_count bigint,
  session_practice_count bigint,
  legacy_practice_count bigint,
  total_correct bigint,
  total_points bigint,
  accuracy numeric,
  total_elapsed_seconds bigint,
  answer_rows bigint,
  valid_answers bigint,
  correct_answers bigint,
  first_completed_at timestamptz,
  last_completed_at timestamptz
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  return query
  with sessions as (
    select session.*
    from public.admin_statistics_specialty_sessions session
    where (p_student_ids is null or session.student_id = any(p_student_ids))
      and (p_from is null
        or (session.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (session.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  answer_rollup as (
    select
      fact.student_id,
      fact.source_kind,
      count(*)::bigint as answer_rows,
      count(*) filter (where fact.is_valid_sample)::bigint as valid_answers,
      count(*) filter (where fact.is_valid_sample and fact.is_correct)::bigint
        as correct_answers
    from public.admin_statistics_answer_facts fact
    where fact.is_specialty
      and fact.identity_reliable
      and (p_student_ids is null or fact.student_id = any(p_student_ids))
      and (p_from is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date <= p_to)
    group by fact.student_id, fact.source_kind
  )
  select
    sessions.specialty_kind,
    sessions.student_id,
    count(*)::bigint as practice_count,
    count(*) filter (where sessions.record_kind in ('session', 'category_session'))::bigint
      as session_practice_count,
    count(*) filter (where sessions.record_kind = 'legacy_attempt')::bigint
      as legacy_practice_count,
    coalesce(sum(sessions.correct_points), 0)::bigint as total_correct,
    coalesce(sum(sessions.total_points), 0)::bigint as total_points,
    case
      when coalesce(sum(sessions.total_points), 0) > 0
        then round(sum(sessions.correct_points)::numeric / sum(sessions.total_points), 6)
      else null
    end as accuracy,
    coalesce(sum(sessions.elapsed_seconds), 0)::bigint as total_elapsed_seconds,
    coalesce(max(answers.answer_rows), 0)::bigint as answer_rows,
    coalesce(max(answers.valid_answers), 0)::bigint as valid_answers,
    coalesce(max(answers.correct_answers), 0)::bigint as correct_answers,
    min(sessions.completed_at) as first_completed_at,
    max(sessions.completed_at) as last_completed_at
  from sessions
  left join answer_rollup answers
    on answers.student_id = sessions.student_id
   and answers.source_kind = sessions.specialty_kind
  group by sessions.specialty_kind, sessions.student_id
  order by sessions.specialty_kind, sessions.student_id;
end;
$$;

create or replace function public.admin_stats_full_set_overview(
  p_student_ids uuid[] default null,
  p_from date default null,
  p_to date default null
)
returns table (
  student_id uuid,
  full_set_count bigint,
  total_correct bigint,
  total_points bigint,
  accuracy numeric,
  total_practice_elapsed_seconds bigint,
  full_sets_with_reliable_elapsed bigint,
  full_sets_without_reliable_elapsed bigint,
  first_completed_at timestamptz,
  last_completed_at timestamptz
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  return query
  select
    attempt.student_id,
    count(*)::bigint as full_set_count,
    coalesce(sum(attempt.total_correct), 0)::bigint as total_correct,
    coalesce(sum(attempt.total_points), 0)::bigint as total_points,
    case
      when coalesce(sum(attempt.total_points), 0) > 0
        then round(sum(attempt.total_correct)::numeric / sum(attempt.total_points), 6)
      else null
    end as accuracy,
    case
      when count(*) = count(attempt.practice_elapsed_seconds)
        then coalesce(sum(attempt.practice_elapsed_seconds), 0)::bigint
      else null
    end as total_practice_elapsed_seconds,
    count(*) filter (where attempt.practice_elapsed_seconds is not null)::bigint
      as full_sets_with_reliable_elapsed,
    count(*) filter (where attempt.practice_elapsed_seconds is null)::bigint
      as full_sets_without_reliable_elapsed,
    min(attempt.completed_at) as first_completed_at,
    max(attempt.completed_at) as last_completed_at
  from public.admin_statistics_full_set_attempts attempt
  where attempt.is_complete
    and (p_student_ids is null or attempt.student_id = any(p_student_ids))
    and (p_from is null
      or (attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
    and (p_to is null
      or (attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  group by attempt.student_id
  order by attempt.student_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. Permissions: service_role only, no PUBLIC / anon / authenticated access
-- ---------------------------------------------------------------------------
revoke all on table public.admin_statistics_excluded_accounts
  from public, anon, authenticated;
grant select on table public.admin_statistics_excluded_accounts
  to service_role;

revoke all on table public.admin_statistics_students,
  public.admin_statistics_bas_item_question_counts,
  public.admin_statistics_item_expected_points,
  public.admin_statistics_group_attempts,
  public.admin_statistics_answer_facts,
  public.admin_statistics_group_attempts_resolved,
  public.admin_statistics_group_first_attempts,
  public.admin_statistics_group_latest_attempts,
  public.admin_statistics_full_set_attempts,
  public.admin_statistics_full_set_first_attempts,
  public.admin_statistics_full_set_first_group_attempts,
  public.admin_statistics_specialty_sessions
  from public, anon, authenticated;

grant select on table public.admin_statistics_students,
  public.admin_statistics_bas_item_question_counts,
  public.admin_statistics_item_expected_points,
  public.admin_statistics_group_attempts,
  public.admin_statistics_answer_facts,
  public.admin_statistics_group_attempts_resolved,
  public.admin_statistics_group_first_attempts,
  public.admin_statistics_group_latest_attempts,
  public.admin_statistics_full_set_attempts,
  public.admin_statistics_full_set_first_attempts,
  public.admin_statistics_full_set_first_group_attempts,
  public.admin_statistics_specialty_sessions
  to service_role;

revoke all on function public.admin_statistics_normalize_inline_spacing(text)
  from public, anon, authenticated;
revoke all on function public.admin_statistics_flatten_text_items(jsonb)
  from public, anon, authenticated;
revoke all on function public.admin_statistics_parse_text_items(text)
  from public, anon, authenticated;
revoke all on function public.admin_statistics_standardize_order_answer(text, text, text)
  from public, anon, authenticated;
revoke all on function public.admin_statistics_ctw_answer_key(text)
  from public, anon, authenticated;
revoke all on function public.admin_statistics_plain_answer_key(text)
  from public, anon, authenticated;

revoke all on function public.admin_stats_scope_summary()
  from public, anon, authenticated;
revoke all on function public.admin_stats_group_activity(
  uuid[], text[], text[], text[], date, date, text, integer, integer
) from public, anon, authenticated;
revoke all on function public.admin_stats_student_ability(
  uuid, text, text[], text[], text[], date, date
) from public, anon, authenticated;
revoke all on function public.admin_stats_question_performance(
  uuid[], text[], text[], text[], date, date, text, boolean, text[]
) from public, anon, authenticated;
revoke all on function public.admin_stats_answer_distribution(
  uuid[], text[], text[], text[], date, date, text, boolean, text[], integer, integer
) from public, anon, authenticated;
revoke all on function public.admin_stats_specialty_summary(
  uuid[], date, date
) from public, anon, authenticated;
revoke all on function public.admin_stats_full_set_overview(
  uuid[], date, date
) from public, anon, authenticated;

grant execute on function public.admin_statistics_normalize_inline_spacing(text)
  to service_role;
grant execute on function public.admin_statistics_flatten_text_items(jsonb)
  to service_role;
grant execute on function public.admin_statistics_parse_text_items(text)
  to service_role;
grant execute on function public.admin_statistics_standardize_order_answer(text, text, text)
  to service_role;
grant execute on function public.admin_statistics_ctw_answer_key(text)
  to service_role;
grant execute on function public.admin_statistics_plain_answer_key(text)
  to service_role;

grant execute on function public.admin_stats_scope_summary()
  to service_role;
grant execute on function public.admin_stats_group_activity(
  uuid[], text[], text[], text[], date, date, text, integer, integer
) to service_role;
grant execute on function public.admin_stats_student_ability(
  uuid, text, text[], text[], text[], date, date
) to service_role;
grant execute on function public.admin_stats_question_performance(
  uuid[], text[], text[], text[], date, date, text, boolean, text[]
) to service_role;
grant execute on function public.admin_stats_answer_distribution(
  uuid[], text[], text[], text[], date, date, text, boolean, text[], integer, integer
) to service_role;
grant execute on function public.admin_stats_specialty_summary(
  uuid[], date, date
) to service_role;
grant execute on function public.admin_stats_full_set_overview(
  uuid[], date, date
) to service_role;

comment on view public.admin_statistics_group_attempts is
  'Row-level GroupAttempt facts from attempt/module saved scores; no answer joins. elapsed_seconds_complete marks reliable complete timing.';
comment on view public.admin_statistics_answer_facts is
  'Row-level Answer facts for BAS, Reading, Full Set, and specialty practice. raw_answer is preserved and answer_group_key is the standardized grouping identity.';
comment on view public.admin_statistics_group_attempts_resolved is
  'GroupAttempt scores resolved from saved attempt data, or from complete answer rows only when the saved score is not reliable.';
comment on view public.admin_statistics_group_first_attempts is
  'First complete GroupAttempt per student/item/type over full history; apply time ranges after this view.';
comment on view public.admin_statistics_group_latest_attempts is
  'Latest complete GroupAttempt per student/item/type over full history; apply time ranges after this view.';
comment on view public.admin_statistics_full_set_first_attempts is
  'First completed Full Set per student/full_set_id over full history; time ranges are applied after this view.';
comment on view public.admin_statistics_full_set_first_group_attempts is
  'Child groups belonging to each student first completed attempt of a Full Set; use for Full Set detail sub-group accuracy.';
comment on function public.admin_stats_group_activity(
  uuid[], text[], text[], text[], date, date, text, integer, integer
) is
  'Paged group accuracy with cumulative participants, first/latest samples and first-valid-only ranking (minimum 5). First/latest identity is fixed across independent Reading and Full Set child groups before any time range or source filter; p_source_kinds affects all-practice aggregates only.';
comment on function public.admin_stats_question_performance(
  uuid[], text[], text[], text[], date, date, text, boolean, text[]
) is
  'Per scoring point accuracy with valid/unanswered/ungraded/missing coverage. First selection uses first complete group attempts fixed over full history; specialty answers are excluded from first and optional for all.';
comment on function public.admin_stats_answer_distribution(
  uuid[], text[], text[], text[], date, date, text, boolean, text[], integer, integer
) is
  'Standardized answer distribution for valid samples. Grouping, student de-duplication, ordering and pagination happen after answer_group_key canonicalization; raw variants are returned. Specialty answers join all-practice error analysis only.';

notify pgrst, 'reload schema';

commit;
