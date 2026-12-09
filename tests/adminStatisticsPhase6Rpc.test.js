const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { PGlite } = require("@electric-sql/pglite");

const ROOT = path.resolve(__dirname, "..");
const migration = fs.readFileSync(
  path.join(ROOT, "supabase/admin_statistics_phase6_student_20261208.sql"),
  "utf8"
);

const phase4TypeSql = `create or replace function public.admin_stats_full_set_type_performance(
  p_full_set_ids text[] default null,
  p_from date default null,
  p_to date default null
)
returns table (
  practice_type text,
  student_count bigint,
  full_set_count bigint,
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
  if p_full_set_ids is null then
    return query
    select
      candidate.practice_type,
      0::bigint,
      0::bigint,
      0::bigint,
      0::bigint,
      null::numeric
    from (values ('ctw'), ('rdl'), ('rap')) candidate(practice_type);
    return;
  end if;

  return query
  with
  universe as materialized (
    select distinct candidate.full_set_id
    from unnest(p_full_set_ids) candidate(full_set_id)
    where candidate.full_set_id ~ '^[0-9]{8}[A-Za-z]*$'
  ),
  -- Expected child-group identity comes from the same occurrence catalogue the
  -- Full Set definition uses. Expected count and points come from the logical
  -- item module/scored_item_count; no material count is hardcoded here.
  source_groups as materialized (
    select
      source.occurrence_id,
      source.occurrence_date,
      source.source_label,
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
  first_sets as materialized (
    select
      first_attempt.full_set_attempt_id,
      first_attempt.student_id,
      first_attempt.full_set_id,
      first_attempt.completed_at
    from public.admin_statistics_full_set_first_attempts first_attempt
    join universe on universe.full_set_id = first_attempt.full_set_id
    where (p_from is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  type_rows as materialized (
    select
      first_set.student_id,
      first_set.full_set_id,
      group_attempt.practice_type,
      group_attempt.full_set_attempt_id,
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
    group by
      first_set.student_id,
      first_set.full_set_id,
      group_attempt.practice_type,
      group_attempt.full_set_attempt_id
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
      count(distinct valid.student_id)::bigint as student_count,
      count(distinct valid.full_set_id)::bigint as full_set_count,
      coalesce(sum(valid.correct_points), 0)::bigint as correct_points,
      coalesce(sum(valid.total_points), 0)::bigint as total_points,
      case
        when coalesce(sum(valid.total_points), 0) > 0
          then round(sum(valid.correct_points)::numeric / sum(valid.total_points), 6)
        else null
      end as accuracy
    from valid_type_rows valid
    group by valid.practice_type
  )
  select
    candidate.practice_type,
    coalesce(aggregate.student_count, 0)::bigint,
    coalesce(aggregate.full_set_count, 0)::bigint,
    coalesce(aggregate.correct_points, 0)::bigint,
    coalesce(aggregate.total_points, 0)::bigint,
    aggregate.accuracy
  from (values ('ctw'), ('rdl'), ('rap')) candidate(practice_type)
  left join aggregate on aggregate.practice_type = candidate.practice_type
  order by array_position(array['ctw', 'rdl', 'rap'], candidate.practice_type);
end;
$$;`;

const phase1AbilitySql = `create or replace function public.admin_stats_student_ability(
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
$$;`;

const S1 = "20000000-0000-4000-8000-000000000001";
const S2 = "20000000-0000-4000-8000-000000000002";
const S3 = "20000000-0000-4000-8000-000000000003";
const S4 = "20000000-0000-4000-8000-000000000004";
const S5 = "20000000-0000-4000-8000-000000000005";

const BAS_ITEM = "40000000-0000-4000-8000-000000000001";
const BAS_Q1 = "40000000-0000-4000-8000-000000000002";
const BAS_Q2 = "40000000-0000-4000-8000-000000000003";
const CTW_ITEM = "reading-ctw-aaaaaaaaaaaaaaaaaaaaaaaa";
const RDL_ITEM = "reading-rdl-bbbbbbbbbbbbbbbbbbbbbbbb";
const RAP_ITEM = "reading-rap-cccccccccccccccccccccccc";
const FS_CTW_ITEM = "fs-ctw-1";
const FS_RDL_ITEM = "fs-rdl-1";
const FS_RAP_ITEM = "fs-rap-1";

const G1 = "bas:g1";
const G2 = "bas:g2";
const R1 = "reading:r1";
const R2 = "reading:r2";
const R3 = "reading:r3";
const FSG1 = "full_set:fg1:occ-ctw";
const FSG3 = "full_set:fg3:occ-ctw";
const FSG5 = "full_set:fg5:occ-ctw";
const R4 = "reading:r4";
const FA1 = "30000000-0000-4000-8000-000000000001";
const FA2 = "30000000-0000-4000-8000-000000000002";
const FA3 = "30000000-0000-4000-8000-000000000003";
const FA4 = "30000000-0000-4000-8000-000000000004";
const FA5 = "30000000-0000-4000-8000-000000000005";
const FA6 = "30000000-0000-4000-8000-000000000006";

const fixtureSql = `
  create role anon;
  create role authenticated;
  create role service_role bypassrls;

  create table public.admin_statistics_students (
    student_id uuid primary key,
    full_name text,
    email text,
    created_at timestamptz
  );
  create table public.admin_statistics_group_attempts_resolved (
    group_attempt_id text primary key,
    source_kind text not null,
    practice_type text not null,
    student_id uuid not null,
    item_id text not null,
    completed_at timestamptz,
    elapsed_seconds integer,
    elapsed_seconds_complete boolean,
    is_complete boolean,
    effective_correct integer,
    effective_total integer,
    effective_accuracy numeric,
    parent_attempt_id uuid
  );
  create table public.admin_statistics_group_first_attempts (
    group_attempt_id text primary key,
    source_kind text not null,
    practice_type text not null,
    student_id uuid not null,
    item_id text not null,
    completed_at timestamptz,
    elapsed_seconds integer,
    elapsed_seconds_complete boolean,
    is_complete boolean,
    effective_correct integer,
    effective_total integer,
    effective_accuracy numeric,
    parent_attempt_id uuid
  );
  create table public.admin_statistics_group_latest_attempts (
    group_attempt_id text primary key,
    source_kind text not null,
    practice_type text not null,
    student_id uuid not null,
    item_id text not null,
    completed_at timestamptz,
    elapsed_seconds integer,
    elapsed_seconds_complete boolean,
    is_complete boolean,
    effective_correct integer,
    effective_total integer,
    effective_accuracy numeric,
    parent_attempt_id uuid
  );
  create table public.admin_statistics_answer_facts (
    student_id uuid not null,
    source_kind text not null,
    practice_type text not null,
    item_id text not null,
    question_id text,
    question_identity text,
    point_identity text,
    question_order integer,
    is_correct boolean,
    is_valid_sample boolean,
    identity_reliable boolean,
    question_category text,
    specialty_category text,
    answered_at timestamptz,
    group_completed_at timestamptz
  );
  create table public.admin_statistics_full_set_attempts (
    full_set_attempt_id uuid primary key,
    student_id uuid not null,
    full_set_id text,
    is_complete boolean,
    total_correct integer,
    total_points integer,
    accuracy numeric,
    practice_elapsed_seconds integer,
    practice_elapsed_complete boolean,
    completed_at timestamptz
  );
  create table public.admin_statistics_full_set_first_attempts (
    full_set_attempt_id uuid primary key,
    student_id uuid not null,
    full_set_id text not null,
    is_complete boolean,
    total_correct integer,
    total_points integer,
    accuracy numeric,
    practice_elapsed_seconds integer,
    practice_elapsed_complete boolean,
    completed_at timestamptz
  );
  create table public.admin_statistics_full_set_first_group_attempts (
    full_set_attempt_id uuid not null,
    practice_type text not null,
    occurrence_id text,
    item_id text not null,
    effective_total integer,
    effective_correct integer,
    effective_accuracy numeric
  );
  create table public.admin_statistics_specialty_sessions (
    practice_id text primary key,
    specialty_kind text not null,
    student_id uuid not null,
    category text,
    elapsed_seconds integer,
    correct_points integer,
    total_points integer,
    accuracy numeric,
    completed_at timestamptz
  );
  create table public.practice_items (
    item_id uuid primary key,
    display_number text,
    display_title text
  );
  create table public.questions (
    question_id uuid primary key,
    prompt text,
    grammar_tags_text text
  );
  create table public.reading_logical_items (
    logical_item_id text primary key,
    module text not null,
    title text,
    catalog_category text,
    scored_item_count integer
  );
  create table public.reading_questions (
    question_id text primary key,
    logical_item_id text not null,
    module text,
    stem text,
    question_category text,
    material_id text
  );
  create table public.reading_materials (
    material_id text primary key,
    material_type text
  );
  create table public.reading_source_occurrences (
    occurrence_id text primary key,
    logical_item_id text not null,
    occurrence_date date not null,
    source_label text not null
  );
  create or replace function public.admin_statistics_grammar_tags(p_value text)
  returns text[]
  language sql immutable as $$
    select coalesce(array_agg(distinct btrim(value)), '{}')
    from regexp_split_to_table(coalesce(p_value, ''), ';') value
    where btrim(value) <> ''
  $$;
`;

const seedSql = `
  insert into public.admin_statistics_students values
    ('${S1}', 'Student One', 's1@example.com', '2026-01-01T00:00:00Z'),
    ('${S2}', 'Student Two', 's2@example.com', '2026-01-01T00:00:00Z'),
    ('${S3}', 'Student Three', 's3@example.com', '2026-01-01T00:00:00Z'),
    ('${S4}', 'Student Four', 's4@example.com', '2026-01-01T00:00:00Z'),
    ('${S5}', 'Student Five', 's5@example.com', '2026-01-01T00:00:00Z');

  insert into public.practice_items values
    ('${BAS_ITEM}', 'B-01', 'BAS Set One');
  insert into public.questions values
    ('${BAS_Q1}', 'BAS prompt one', '时态'),
    ('${BAS_Q2}', 'BAS prompt two', '时态;从句');

  insert into public.reading_logical_items values
    ('${CTW_ITEM}', 'ctw', 'CTW Material', '主题甲', 4),
    ('${RDL_ITEM}', 'rdl', 'RDL Material', '通知公告', 2),
    ('${RAP_ITEM}', 'rap', 'RAP Material', '生态环境', 3),
    ('${FS_CTW_ITEM}', 'ctw', 'FS CTW', null, 10),
    ('${FS_RDL_ITEM}', 'rdl', 'FS RDL', null, 10),
    ('${FS_RAP_ITEM}', 'rap', 'FS RAP', null, 10);
  insert into public.reading_materials values ('mat-rdl', '通知公告');
  insert into public.reading_questions values
    ('rap-q1', '${RAP_ITEM}', 'rap', 'RAP stem one', '句子插入', null),
    ('rap-q2', '${RAP_ITEM}', 'rap', 'RAP stem two', '句子插入', null),
    ('rap-q3', '${RAP_ITEM}', 'rap', 'RAP stem three', null, null),
    ('rdl-q1', '${RDL_ITEM}', 'rdl', 'RDL stem', null, 'mat-rdl');
  insert into public.reading_source_occurrences values
    ('occ-ctw', '${FS_CTW_ITEM}', '2026-01-25', '1.25A'),
    ('occ-rdl', '${FS_RDL_ITEM}', '2026-01-25', '1.25A'),
    ('occ-rap', '${FS_RAP_ITEM}', '2026-01-25', '1.25A');

  insert into public.admin_statistics_group_attempts_resolved values
    ('${G1}', 'bas_formal', 'build_sentence', '${S1}', '${BAS_ITEM}',
      '2026-01-10T02:00:00Z', 100, true, true, 3, 5, 0.6),
    ('${G2}', 'bas_formal', 'build_sentence', '${S1}', '${BAS_ITEM}',
      '2026-02-10T02:00:00Z', null, false, true, 5, 5, 1),
    ('${R1}', 'reading_independent', 'ctw', '${S1}', '${CTW_ITEM}',
      '2026-01-15T02:00:00Z', 60, true, true, 2, 4, 0.5),
    ('${FSG1}', 'reading_full_set', 'ctw', '${S1}', '${CTW_ITEM}',
      '2026-01-20T02:00:00Z', 60, true, true, 3, 4, 0.75),
    ('${R2}', 'reading_independent', 'rdl', '${S1}', '${RDL_ITEM}',
      '2026-02-15T02:00:00Z', 30, true, true, 1, 2, 0.5),
    ('${R3}', 'reading_independent', 'rap', '${S1}', '${RAP_ITEM}',
      '2026-03-15T02:00:00Z', null, false, true, null, null, null),
    ('${R4}', 'reading_independent', 'ctw', '${S2}', '${CTW_ITEM}',
      '2026-01-11T02:00:00Z', 90, true, true, 4, 4, 1),
    ('${FSG3}', 'reading_full_set', 'ctw', '${S3}', '${FS_CTW_ITEM}',
      '2026-01-30T02:00:00Z', 30, true, true, 1, 1, 1),
    ('${FSG5}', 'reading_full_set', 'ctw', '${S4}', '${FS_CTW_ITEM}',
      '2026-01-31T15:50:00Z', 30, true, true, 10, 10, 1);

  update public.admin_statistics_group_attempts_resolved
  set parent_attempt_id = '${FA1}'
  where group_attempt_id = '${FSG1}';
  update public.admin_statistics_group_attempts_resolved
  set parent_attempt_id = '${FA4}'
  where group_attempt_id = '${FSG3}';
  update public.admin_statistics_group_attempts_resolved
  set parent_attempt_id = '${FA5}'
  where group_attempt_id = '${FSG5}';

  insert into public.admin_statistics_group_first_attempts
    select * from public.admin_statistics_group_attempts_resolved
    where group_attempt_id in ('${G1}', '${R1}', '${R2}', '${R3}', '${R4}');
  insert into public.admin_statistics_group_latest_attempts values
    ('${G2}', 'bas_formal', 'build_sentence', '${S1}', '${BAS_ITEM}',
      '2026-02-10T02:00:00Z', null, false, true, 5, 5, 1, null),
    ('${FSG1}', 'reading_full_set', 'ctw', '${S1}', '${CTW_ITEM}',
      '2026-01-20T02:00:00Z', 60, true, true, 3, 4, 0.75, '${FA1}'),
    ('${R2}', 'reading_independent', 'rdl', '${S1}', '${RDL_ITEM}',
      '2026-02-15T02:00:00Z', 30, true, true, 1, 2, 0.5, null),
    ('${R3}', 'reading_independent', 'rap', '${S1}', '${RAP_ITEM}',
      '2026-03-15T02:00:00Z', null, false, true, null, null, null, null),
    ('${R4}', 'reading_independent', 'ctw', '${S2}', '${CTW_ITEM}',
      '2026-01-11T02:00:00Z', 90, true, true, 4, 4, 1, null),
    ('${FSG3}', 'reading_full_set', 'ctw', '${S3}', '${FS_CTW_ITEM}',
      '2026-01-30T02:00:00Z', 30, true, true, 1, 1, 1, '${FA4}');

  insert into public.admin_statistics_answer_facts values
    ('${S1}', 'bas_formal', 'build_sentence', '${BAS_ITEM}', '${BAS_Q1}', 'q:01', 'q:01', 1,
      true, true, true, null, null, '2026-01-10T02:00:00Z', '2026-01-10T02:00:00Z'),
    ('${S1}', 'bas_formal', 'build_sentence', '${BAS_ITEM}', '${BAS_Q2}', 'q:02', 'q:02', 2,
      false, true, true, null, null, '2026-01-10T02:00:00Z', '2026-01-10T02:00:00Z'),
    ('${S1}', 'bas_grammar', 'build_sentence', '${BAS_ITEM}', '${BAS_Q2}', 'q:02', 'q:02', 2,
      false, true, true, null, '时态', '2026-02-05T02:00:00Z', '2026-02-05T02:00:00Z'),
    ('${S1}', 'reading_independent', 'rap', '${RAP_ITEM}', 'rap-q1', 'q:rap-q1', 'q:rap-q1', 1,
      true, true, true, '句子插入', null, '2026-01-15T02:00:00Z', '2026-01-15T02:00:00Z'),
    ('${S1}', 'reading_independent', 'rap', '${RAP_ITEM}', 'rap-q2', 'q:rap-q2', 'q:rap-q2', 2,
      false, true, true, '句子插入', null, '2026-01-15T02:00:00Z', '2026-01-15T02:00:00Z'),
    ('${S1}', 'rap_category', 'rap', '${RAP_ITEM}', 'rap-q2', 'q:rap-q2', 'q:rap-q2', 2,
      false, true, true, '句子插入', '句子插入', '2026-03-05T02:00:00Z', '2026-03-05T02:00:00Z'),
    ('${S1}', 'rap_category', 'rap', '${RAP_ITEM}', 'rap-q2', 'q:rap-q2', 'q:rap-q2', 2,
      false, true, true, '句子插入', '旧分类', '2026-03-10T02:00:00Z', '2026-03-10T02:00:00Z'),
    ('${S1}', 'rap_category', 'rap', '${RAP_ITEM}', 'rap-q3', 'q:rap-q3', 'q:rap-q3', 3,
      false, true, true, null, '旧分类', '2026-03-11T02:00:00Z', '2026-03-11T02:00:00Z'),
    ('${S1}', 'bas_formal', 'build_sentence', '${BAS_ITEM}', '${BAS_Q2}', 'q:02', 'q:02', 2,
      null, false, true, null, null, '2026-04-01T02:00:00Z', '2026-04-01T02:00:00Z'),
    ('${S2}', 'reading_independent', 'rap', '${RAP_ITEM}', 'rap-q1', 'q:rap-q1', 'q:rap-q1', 1,
      false, true, true, '句子插入', null, '2026-01-11T02:00:00Z', '2026-01-11T02:00:00Z');

  insert into public.admin_statistics_full_set_attempts values
    ('${FA1}', '${S1}', '20260125A', true, 30, 40, 0.75, 300, true, '2026-01-25T05:00:00Z'),
    ('${FA2}', '${S1}', '20260125A', true, 35, 40, 0.875, null, false, '2026-02-25T05:00:00Z'),
    ('${FA3}', '${S1}', '20260325A', true, 10, 20, 0.5, 150, true, '2026-03-25T05:00:00Z'),
    ('${FA4}', '${S3}', '20260130A', false, 1, 10, 0.1, null, false, '2026-01-30T05:00:00Z'),
    ('${FA5}', '${S4}', '20260201A', true, 10, 10, 1, 100, true, '2026-01-31T16:30:00Z'),
    ('${FA6}', '${S5}', null, true, 5, 10, 0.5, 60, true, '2026-02-15T05:00:00Z');
  insert into public.admin_statistics_full_set_first_attempts values
    ('${FA1}', '${S1}', '20260125A', true, 30, 40, 0.75, 300, true, '2026-01-25T05:00:00Z'),
    ('${FA3}', '${S1}', '20260325A', true, 10, 20, 0.5, 150, true, '2026-03-25T05:00:00Z');
  insert into public.admin_statistics_full_set_first_group_attempts values
    ('${FA1}', 'ctw', 'occ-ctw', '${FS_CTW_ITEM}', 10, 8, 0.8),
    ('${FA1}', 'rdl', 'occ-rdl', '${FS_RDL_ITEM}', 10, 10, 1),
    ('${FA1}', 'rap', 'occ-rap', '${FS_RAP_ITEM}', 10, 10, 1);

  insert into public.admin_statistics_specialty_sessions values
    ('bas_grammar_session:sg1', 'bas_grammar', '${S1}', '时态', 45, 4, 5, 0.8,
      '2026-02-05T02:00:00Z'),
    ('rap_category_session:sr1', 'rap_category', '${S1}', '句子插入', null, 2, 3, 0.666667,
      '2026-03-05T02:00:00Z');
`;

let db;

test.before(async () => {
  db = new PGlite();
  await db.exec(fixtureSql);
  await db.exec(phase1AbilitySql);
  await db.exec(phase4TypeSql);
  await db.exec(migration);
  await db.exec(seedSql);
});

test.after(async () => {
  await db.close();
});

async function rows(name, args = {}) {
  const keys = Object.keys(args);
  if (keys.length === 0) {
    const result = await db.query(`select * from public.${name}()`);
    return result.rows;
  }
  const params = keys.map((key) => args[key]);
  const placeholders = keys.map((_, index) => `$${index + 1}`).join(", ");
  const named = keys.map((key, index) => `${key} => $${index + 1}`).join(", ");
  const result = await db.query(
    `select * from public.${name}(${named})`,
    params
  );
  return result.rows;
}

test("practice summary separates independent groups, Full Set parent and specialty", async () => {
  const list = await rows("admin_stats_student_practice_summary", {
    p_student_id: S1
  });
  const byBucket = new Map(list.map((row) => [row.bucket, row]));
  assert.equal(Number(byBucket.get("total").practice_count), 10);
  assert.equal(Number(byBucket.get("total").distinct_group_count), 4);
  assert.equal(Number(byBucket.get("total").elapsed_seconds), 685);
  assert.equal(Number(byBucket.get("total").timed_practice_count), 6);
  assert.equal(Number(byBucket.get("total").untimed_practice_count), 4);
  assert.equal(Number(byBucket.get("bas").practice_count), 2);
  assert.equal(Number(byBucket.get("ctw").practice_count), 1);
  assert.equal(Number(byBucket.get("rdl").practice_count), 1);
  assert.equal(Number(byBucket.get("rap").practice_count), 1);
  assert.equal(Number(byBucket.get("full_set").practice_count), 3);
  assert.equal(Number(byBucket.get("full_set").distinct_group_count), 2);
  assert.equal(Number(byBucket.get("full_set_internal").practice_count), 1);
  assert.equal(Number(byBucket.get("full_set_internal").elapsed_seconds), 0);
  assert.equal(Number(byBucket.get("bas_grammar").practice_count), 1);
  assert.equal(Number(byBucket.get("rap_category").practice_count), 1);
  assert.equal(byBucket.get("full_set_internal").bucket_kind, "full_set_internal");
  assert.equal(byBucket.get("total").bucket_kind, "total");
});

test("practice summary date range excludes out-of-range practice and keeps untimed records", async () => {
  const list = await rows("admin_stats_student_practice_summary", {
    p_student_id: S1,
    p_from: "2026-02-01",
    p_to: "2026-02-28"
  });
  const total = list.find((row) => row.bucket === "total");
  assert.equal(Number(total.practice_count), 4);
  assert.equal(Number(total.elapsed_seconds), 75);
  assert.equal(Number(total.timed_practice_count), 2);
  assert.equal(Number(total.untimed_practice_count), 2);
  assert.equal(Number(total.distinct_group_count), 2);
});

test("practice summary only reads the requested student", async () => {
  const list = await rows("admin_stats_student_practice_summary", {
    p_student_id: S2
  });
  const total = list.find((row) => row.bucket === "total");
  assert.equal(Number(total.practice_count), 1);
  assert.equal(Number(total.elapsed_seconds), 90);
  assert.equal(Number(total.distinct_group_count), 1);
});

test("an incomplete Full Set parent does not leak child groups into cumulative counts", async () => {
  const list = await rows("admin_stats_student_practice_summary", {
    p_student_id: S3
  });
  const total = list.find((row) => row.bucket === "total");
  const internal = list.find((row) => row.bucket === "full_set_internal");
  assert.equal(Number(total.practice_count), 0);
  assert.equal(Number(total.distinct_group_count), 0);
  assert.equal(Number(total.elapsed_seconds), 0);
  assert.equal(Number(internal.practice_count), 0);
});

test("Full Set internal groups follow the parent completion date across Beijing midnight", async () => {
  const list = await rows("admin_stats_student_practice_summary", {
    p_student_id: S4,
    p_from: "2026-02-01",
    p_to: "2026-02-01"
  });
  const byBucket = new Map(list.map((row) => [row.bucket, row]));
  assert.equal(Number(byBucket.get("total").practice_count), 1);
  assert.equal(Number(byBucket.get("total").distinct_group_count), 1);
  assert.equal(Number(byBucket.get("total").elapsed_seconds), 100);
  assert.equal(Number(byBucket.get("full_set").practice_count), 1);
  assert.equal(Number(byBucket.get("full_set_internal").practice_count), 1);
});

test("ability first uses full-history identity even when the first attempt falls outside the range", async () => {
  const all = await rows("admin_stats_student_ability_summary", {
    p_student_id: S1,
    p_selection: "first"
  });
  const byType = new Map(all.map((row) => [row.practice_type, row]));
  assert.equal(Number(byType.get("bas").correct_points), 3);
  assert.equal(Number(byType.get("bas").total_points), 5);
  assert.equal(Number(byType.get("ctw").correct_points), 2);
  assert.equal(Number(byType.get("ctw").total_points), 4);
  assert.equal(Number(byType.get("rap").sample_count), 1);
  assert.equal(Number(byType.get("rap").scored_sample_count), 0);
  assert.equal(byType.get("rap").accuracy, null);

  const february = await rows("admin_stats_student_ability_summary", {
    p_student_id: S1,
    p_selection: "first",
    p_from: "2026-02-01",
    p_to: "2026-02-28"
  });
  const februaryTypes = new Map(february.map((row) => [row.practice_type, row]));
  assert.equal(februaryTypes.has("bas"), false);
  assert.equal(februaryTypes.has("ctw"), false);
  assert.equal(Number(februaryTypes.get("rdl").correct_points), 1);
  assert.equal(februaryTypes.has("rap"), false);
});

test("ability latest does not fall back to an earlier attempt outside the range", async () => {
  const all = await rows("admin_stats_student_ability_summary", {
    p_student_id: S1,
    p_selection: "latest"
  });
  const byType = new Map(all.map((row) => [row.practice_type, row]));
  assert.equal(Number(byType.get("bas").correct_points), 5);
  assert.equal(Number(byType.get("ctw").correct_points), 3);
  assert.equal(Number(byType.get("ctw").total_points), 4);
  assert.equal(Number(byType.get("ctw").sample_count), 1);

  const february = await rows("admin_stats_student_ability_summary", {
    p_student_id: S1,
    p_selection: "latest",
    p_from: "2026-02-01",
    p_to: "2026-02-28"
  });
  const februaryTypes = new Map(february.map((row) => [row.practice_type, row]));
  assert.equal(Number(februaryTypes.get("bas").correct_points), 5);
  assert.equal(februaryTypes.has("ctw"), false);
  assert.equal(Number(februaryTypes.get("rdl").correct_points), 1);
});

test("ability all keeps repeated practice and excludes missing scores", async () => {
  const all = await rows("admin_stats_student_ability_summary", {
    p_student_id: S1,
    p_selection: "all"
  });
  const byType = new Map(all.map((row) => [row.practice_type, row]));
  assert.equal(Number(byType.get("bas").sample_count), 2);
  assert.equal(Number(byType.get("bas").correct_points), 8);
  assert.equal(Number(byType.get("bas").total_points), 10);
  assert.equal(Number(byType.get("ctw").sample_count), 2);
  assert.equal(Number(byType.get("ctw").correct_points), 5);
  assert.equal(Number(byType.get("ctw").total_points), 8);
  assert.equal(Number(byType.get("rap").sample_count), 1);
  assert.equal(Number(byType.get("rap").scored_sample_count), 0);
});

test("Full Set ability uses student_id + full_set_id identity", async () => {
  const first = await rows("admin_stats_student_full_set_ability", {
    p_student_id: S1,
    p_selection: "first"
  });
  assert.equal(first.length, 2);
  const firstTotals = first.reduce(
    (total, row) => ({
      correct: total.correct + Number(row.correct_points),
      points: total.points + Number(row.total_points),
      elapsed: total.elapsed + Number(row.elapsed_seconds)
    }),
    { correct: 0, points: 0, elapsed: 0 }
  );
  assert.deepEqual(firstTotals, { correct: 40, points: 60, elapsed: 450 });

  const latest = await rows("admin_stats_student_full_set_ability", {
    p_student_id: S1,
    p_selection: "latest"
  });
  const latestTotals = latest.reduce(
    (total, row) => ({
      correct: total.correct + Number(row.correct_points),
      points: total.points + Number(row.total_points),
      elapsed: total.elapsed + Number(row.elapsed_seconds)
    }),
    { correct: 0, points: 0, elapsed: 0 }
  );
  assert.deepEqual(latestTotals, { correct: 45, points: 60, elapsed: 150 });

  const all = await rows("admin_stats_student_full_set_ability", {
    p_student_id: S1,
    p_selection: "all"
  });
  const allSamples = all.reduce(
    (total, row) => total + Number(row.sample_count),
    0
  );
  assert.equal(allSamples, 3);
});

test("material categories follow first/latest modes while grammar and RAP questions use all valid answers", async () => {
  const first = await rows("admin_stats_student_reading_category_ability", {
    p_student_id: S1,
    p_practice_type: "ctw",
    p_dimension: "theme",
    p_selection: "first"
  });
  assert.equal(first.length, 1);
  assert.equal(first[0].category, "主题甲");
  assert.equal(Number(first[0].correct_points), 2);
  assert.equal(Number(first[0].total_points), 4);

  const latest = await rows("admin_stats_student_reading_category_ability", {
    p_student_id: S1,
    p_practice_type: "ctw",
    p_dimension: "theme",
    p_selection: "latest"
  });
  assert.equal(Number(latest[0].correct_points), 3);
  assert.equal(Number(latest[0].total_points), 4);

  const rdl = await rows("admin_stats_student_reading_category_ability", {
    p_student_id: S1,
    p_practice_type: "rdl",
    p_dimension: "material_type",
    p_selection: "first"
  });
  assert.equal(rdl[0].category, "通知公告");
  assert.equal(Number(rdl[0].correct_points), 1);

  const grammar = await rows("admin_stats_student_grammar_categories", {
    p_student_id: S1
  });
  const grammarByCategory = new Map(grammar.map((row) => [row.category, row]));
  assert.equal(Number(grammarByCategory.get("时态").valid_answers), 3);
  assert.equal(Number(grammarByCategory.get("时态").correct_answers), 1);
  assert.equal(Number(grammarByCategory.get("从句").valid_answers), 2);
  assert.equal(Number(grammarByCategory.get("从句").correct_answers), 0);

  const rap = await rows("admin_stats_student_rap_question_categories", {
    p_student_id: S1
  });
  assert.equal(rap.length, 1);
  assert.equal(rap[0].category, "句子插入");
  assert.equal(Number(rap[0].valid_answers), 4);
  assert.equal(Number(rap[0].correct_answers), 1);
});

test("Full Set child-type ability validates the first set expected groups", async () => {
  const list = await rows("admin_stats_student_full_set_type_ability", {
    p_student_id: S1
  });
  const byType = new Map(list.map((row) => [row.practice_type, row]));
  assert.equal(Number(byType.get("ctw").valid_sample_count), 1);
  assert.equal(Number(byType.get("ctw").correct_points), 8);
  assert.equal(Number(byType.get("ctw").total_points), 10);
  assert.equal(Number(byType.get("rdl").correct_points), 10);
  assert.equal(Number(byType.get("rap").correct_points), 10);
  assert.equal(Number(byType.get("ctw").accuracy), 0.8);
});

test("weak items include only the student's valid samples, show sample size and page without duplicates", async () => {
  const pageOne = await rows("admin_stats_student_weak_items", {
    p_student_id: S1,
    p_page: 1,
    p_page_size: 2
  });
  const pageTwo = await rows("admin_stats_student_weak_items", {
    p_student_id: S1,
    p_page: 2,
    p_page_size: 2
  });
  const pageThree = await rows("admin_stats_student_weak_items", {
    p_student_id: S1,
    p_page: 3,
    p_page_size: 2
  });
  const total = Number(pageOne[0].total_count);
  assert.equal(total, 5);
  const ids = new Set();
  for (const row of [...pageOne, ...pageTwo, ...pageThree]) {
    const key = `${row.unit_kind}|${row.item_id}|${row.question_identity ?? ""}|${row.point_identity ?? ""}`;
    assert.equal(ids.has(key), false);
    ids.add(key);
    assert.ok(Number(row.valid_samples) > 0);
    assert.ok(Number(row.correct_points) < Number(row.total_points));
  }
  const allRows = [...pageOne, ...pageTwo, ...pageThree];
  const basQuestion = allRows.find(
    (row) => row.unit_kind === "bas_question" && row.question_identity === "q:02"
  );
  assert.equal(Number(basQuestion.valid_samples), 2);
  assert.equal(Number(basQuestion.correct_points), 0);
  assert.equal(basQuestion.prompt, "BAS prompt two");
  assert.equal(basQuestion.title, "BAS Set One");
  assert.equal(basQuestion.display_number, "B-01");
  assert.equal(
    new Date(basQuestion.last_sampled_at).toISOString(),
    "2026-02-05T02:00:00.000Z"
  );
  assert.equal(
    allRows.some(
      (row) => row.unit_kind === "bas_question" && row.question_identity === "q:01"
    ),
    false
  );

  const rapQuestion = allRows.find(
    (row) => row.unit_kind === "rap_question" && row.question_identity === "q:rap-q2"
  );
  assert.equal(Number(rapQuestion.valid_samples), 3);
  assert.equal(Number(rapQuestion.correct_points), 0);
  assert.equal(rapQuestion.category, "句子插入");
  const uncategorizedRapQuestion = allRows.find(
    (row) => row.unit_kind === "rap_question" && row.question_identity === "q:rap-q3"
  );
  assert.equal(Number(uncategorizedRapQuestion.valid_samples), 1);
  assert.equal(uncategorizedRapQuestion.category, null);
  assert.equal(
    allRows.some(
      (row) => row.unit_kind === "rap_question" && row.question_identity === "q:rap-q1"
    ),
    false
  );

  const ctw = allRows.find(
    (row) => row.unit_kind === "reading_material" && row.practice_type === "ctw"
  );
  assert.equal(Number(ctw.valid_samples), 2);
  assert.equal(Number(ctw.correct_points), 5);
  assert.equal(Number(ctw.total_points), 8);
  assert.equal(ctw.title, "CTW Material");

  const rapMaterial = allRows.find(
    (row) => row.unit_kind === "reading_material" && row.practice_type === "rap"
  );
  assert.equal(rapMaterial, undefined);

  const basOnly = await rows("admin_stats_student_weak_items", {
    p_student_id: S1,
    p_filter: "bas"
  });
  assert.equal(basOnly.length, 1);
  assert.equal(basOnly[0].unit_kind, "bas_question");
  assert.equal(basOnly[0].question_identity, "q:02");

  const rapOnly = await rows("admin_stats_student_weak_items", {
    p_student_id: S1,
    p_filter: "rap_question"
  });
  assert.equal(rapOnly.length, 2);
  assert.equal(rapOnly[0].unit_kind, "rap_question");
  assert.equal(rapOnly[0].question_identity, "q:rap-q2");
});

test("weak item pagination is stable with one row per page and no missing rows", async () => {
  const keys = [];
  for (let page = 1; page <= 5; page += 1) {
    const rowsForPage = await rows("admin_stats_student_weak_items", {
      p_student_id: S1,
      p_page: page,
      p_page_size: 1
    });
    assert.equal(rowsForPage.length, 1);
    const row = rowsForPage[0];
    keys.push(
      `${row.unit_kind}|${row.item_id}|${row.question_identity ?? ""}|${row.point_identity ?? ""}`
    );
  }
  assert.equal(new Set(keys).size, 5);
  const beyond = await rows("admin_stats_student_weak_items", {
    p_student_id: S1,
    p_page: 6,
    p_page_size: 1
  });
  assert.equal(beyond.length, 0);
});

test("practice history keeps repeats, folds Full Set children into the parent and pages in the database", async () => {
  const all = await rows("admin_stats_student_practice_history", {
    p_student_id: S1,
    p_page: 1,
    p_page_size: 50
  });
  assert.equal(all.length, 10);
  assert.equal(Number(all[0].total_count), 10);
  const recordIds = new Set(all.map((row) => row.record_id));
  assert.equal(recordIds.has(FSG1), false);
  assert.equal(recordIds.has(`full_set:${FA1}`), true);
  assert.equal(recordIds.has(`full_set:${FA2}`), true);
  const g2 = all.find((row) => row.record_id === G2);
  assert.equal(g2.elapsed_reliable, false);
  assert.equal(g2.elapsed_seconds, null);
  assert.equal(g2.title, "BAS Set One");
  assert.equal(g2.display_number, "B-01");
  const fullSet = all.find((row) => row.record_id === `full_set:${FA2}`);
  assert.equal(fullSet.practice_type, "full_set");
  assert.equal(fullSet.elapsed_reliable, false);
  const missingScore = all.find((row) => row.record_id === R3);
  assert.equal(missingScore.accuracy, null);
  assert.equal(missingScore.correct_points, null);

  const pageOne = await rows("admin_stats_student_practice_history", {
    p_student_id: S1,
    p_page: 1,
    p_page_size: 4
  });
  const pageTwo = await rows("admin_stats_student_practice_history", {
    p_student_id: S1,
    p_page: 2,
    p_page_size: 4
  });
  const pageThree = await rows("admin_stats_student_practice_history", {
    p_student_id: S1,
    p_page: 3,
    p_page_size: 4
  });
  const pagedIds = [...pageOne, ...pageTwo, ...pageThree].map((row) => row.record_id);
  assert.equal(pagedIds.length, 10);
  assert.equal(new Set(pagedIds).size, 10);

  const bas = await rows("admin_stats_student_practice_history", {
    p_student_id: S1,
    p_filter: "bas"
  });
  assert.equal(bas.length, 2);
  const fullSetOnly = await rows("admin_stats_student_practice_history", {
    p_student_id: S1,
    p_filter: "full_set"
  });
  assert.equal(fullSetOnly.length, 3);
  const specialty = await rows("admin_stats_student_practice_history", {
    p_student_id: S1,
    p_filter: "specialty"
  });
  assert.equal(specialty.length, 2);
});

test("personal ability summary reconciles with the Phase 1 student ability RPC", async () => {
  const cases = [
    { p_selection: "first" },
    { p_selection: "all" },
    { p_selection: "latest" },
    { p_selection: "first", p_from: "2026-02-01", p_to: "2026-02-28" },
    { p_selection: "latest", p_from: "2026-02-01", p_to: "2026-02-28" },
    { p_selection: "all", p_from: "2026-02-01", p_to: "2026-02-28" }
  ];
  for (const args of cases) {
    const phase1 = await rows("admin_stats_student_ability", {
      p_student_id: S1,
      ...args
    });
    const expected = new Map();
    for (const row of phase1) {
      const bucket = row.practice_type === "build_sentence" ? "bas" : row.practice_type;
      const current = expected.get(bucket) ?? {
        attemptCount: 0,
        scoredCount: 0,
        correct: 0,
        total: 0
      };
      current.attemptCount += Number(row.attempt_count);
      current.scoredCount += Number(row.scored_attempt_count);
      current.correct += Number(row.correct_points);
      current.total += Number(row.total_points);
      expected.set(bucket, current);
    }
    const summary = await rows("admin_stats_student_ability_summary", {
      p_student_id: S1,
      ...args
    });
    const actual = new Map(summary.map((row) => [row.practice_type, row]));
    for (const practiceType of ["bas", "ctw", "rdl", "rap"]) {
      const wanted = expected.get(practiceType) ?? {
        attemptCount: 0,
        scoredCount: 0,
        correct: 0,
        total: 0
      };
      const received = actual.get(practiceType) ?? {
        sample_count: 0,
        scored_sample_count: 0,
        correct_points: 0,
        total_points: 0,
        accuracy: null
      };
      assert.equal(Number(received.sample_count), wanted.attemptCount);
      assert.equal(Number(received.scored_sample_count), wanted.scoredCount);
      assert.equal(Number(received.correct_points), wanted.correct);
      assert.equal(Number(received.total_points), wanted.total);
      if (wanted.total > 0) {
        assert.equal(Number(received.accuracy), wanted.correct / wanted.total);
      } else {
        assert.equal(received.accuracy, null);
      }
    }
  }
});

test("personal Full Set child-type ability reconciles with the Phase 4 equivalent", async () => {
  const phase4 = await rows("admin_stats_full_set_type_performance", {
    p_full_set_ids: ["20260125A"]
  });
  const personal = await rows("admin_stats_student_full_set_type_ability", {
    p_student_id: S1
  });
  const phase4ByType = new Map(phase4.map((row) => [row.practice_type, row]));
  const personalByType = new Map(personal.map((row) => [row.practice_type, row]));
  for (const practiceType of ["ctw", "rdl", "rap"]) {
    assert.equal(Number(phase4ByType.get(practiceType).student_count), 1);
    assert.equal(Number(phase4ByType.get(practiceType).full_set_count), 1);
    assert.equal(
      Number(personalByType.get(practiceType).full_set_count),
      Number(phase4ByType.get(practiceType).full_set_count)
    );
    assert.equal(
      Number(personalByType.get(practiceType).correct_points),
      Number(phase4ByType.get(practiceType).correct_points)
    );
    assert.equal(
      Number(personalByType.get(practiceType).total_points),
      Number(phase4ByType.get(practiceType).total_points)
    );
    assert.equal(
      Number(personalByType.get(practiceType).accuracy),
      Number(phase4ByType.get(practiceType).accuracy)
    );
  }
});

test("Full Set ability ignores records without a reliable full_set_id without inventing an identity", async () => {
  const summary = await rows("admin_stats_student_practice_summary", {
    p_student_id: S5
  });
  const fullSetBucket = summary.find((row) => row.bucket === "full_set");
  assert.equal(Number(fullSetBucket.practice_count), 1);
  assert.equal(Number(fullSetBucket.distinct_group_count), 0);
  const ability = await rows("admin_stats_student_full_set_ability", {
    p_student_id: S5,
    p_selection: "all"
  });
  assert.equal(ability.length, 0);
  const history = await rows("admin_stats_student_practice_history", {
    p_student_id: S5
  });
  assert.equal(history.length, 1);
  assert.equal(history[0].record_kind, "reading_full_set");
  assert.equal(history[0].full_set_id, null);
});

test("invalid filters and missing student id are rejected", async () => {
  await assert.rejects(
    db.query(
      "select * from public.admin_stats_student_weak_items(p_student_id => $1, p_filter => $2)",
      [S1, "not-a-filter"]
    ),
    /INVALID_WEAK_ITEM_FILTER/
  );
  await assert.rejects(
    db.query(
      "select * from public.admin_stats_student_practice_history(p_student_id => $1, p_filter => $2)",
      [null, "not-a-filter"]
    ),
    /STUDENT_ID_REQUIRED|INVALID_HISTORY_FILTER/
  );
});

test("migration installs the nine RPCs with the expected security attributes and privileges", async () => {
  const result = await db.query(`
    with expected(signature, out_column_count) as (values
      ('public.admin_stats_student_practice_summary(uuid,date,date)', 8),
      ('public.admin_stats_student_ability_summary(uuid,text,date,date)', 11),
      ('public.admin_stats_student_full_set_ability(uuid,text,date,date)', 11),
      ('public.admin_stats_student_reading_category_ability(uuid,text,text,text,date,date)', 8),
      ('public.admin_stats_student_full_set_type_ability(uuid,date,date)', 6),
      ('public.admin_stats_student_grammar_categories(uuid,date,date)', 6),
      ('public.admin_stats_student_rap_question_categories(uuid,date,date)', 6),
      ('public.admin_stats_student_weak_items(uuid,date,date,text,integer,integer)', 17),
      ('public.admin_stats_student_practice_history(uuid,date,date,text,integer,integer)', 15)
    )
    select e.signature,
           p.oid is not null as exists,
           coalesce(p.prosecdef, false) as is_security_definer,
           (p.provolatile = 's') as is_stable,
           coalesce(p.proconfig, '{}'::text[]) @> array['search_path=""']::text[]
             as strict_empty_search_path,
           (p.proretset and (
             select count(*)::int
             from unnest(coalesce(p.proargmodes, '{}'::"char"[])) mode
             where mode::text = 't'
           ) = e.out_column_count) as return_shape_ok,
           case when p.oid is null then null
             else has_function_privilege('service_role', p.oid, 'execute') end
             as service_role_exec,
           case when p.oid is null then null
             else has_function_privilege('authenticated', p.oid, 'execute') end
             as authenticated_exec,
           case when p.oid is null then null
             else has_function_privilege('anon', p.oid, 'execute') end
             as anon_exec
    from expected e
    left join pg_proc p on p.oid = to_regprocedure(e.signature)
    order by e.signature
  `);
  assert.equal(result.rows.length, 9);
  for (const row of result.rows) {
    assert.equal(row.exists, true, row.signature);
    assert.equal(row.is_security_definer, false, row.signature);
    assert.equal(row.is_stable, true, row.signature);
    assert.equal(row.strict_empty_search_path, true, row.signature);
    assert.equal(row.return_shape_ok, true, row.signature);
    assert.equal(row.service_role_exec, true, row.signature);
    assert.equal(row.authenticated_exec, false, row.signature);
    assert.equal(row.anon_exec, false, row.signature);
  }
});

test("migration fails when a referenced column is missing", async () => {
  const cases = [
    {
      name: "resolved parent_attempt_id",
      fixture: fixtureSql.replace(",\n    parent_attempt_id uuid\n  );", "\n  );")
    },
    {
      name: "reading_logical_items scored_item_count",
      fixture: fixtureSql.replace(",\n    scored_item_count integer\n  );", "\n  );")
    },
    {
      name: "reading_questions material_id",
      fixture: fixtureSql.replace(
        "    question_category text,\n    material_id text\n  );",
        "    question_category text\n  );"
      )
    }
  ];
  for (const testCase of cases) {
    assert.notEqual(testCase.fixture, fixtureSql, testCase.name);
    const broken = new PGlite();
    await broken.exec(testCase.fixture);
    await assert.rejects(
      broken.exec(migration),
      /TPS_ADMIN_STATS_PHASE6_REQUIRED_COLUMN_MISSING/,
      testCase.name
    );
    await broken.close();
  }
});
