-- TPS Admin Statistics Phase 4 - Reading home statistics read-only RPCs
--
-- MANUAL, additive, read-only. Do NOT run this migration automatically.
--
-- Scope:
--   * Reading material category summaries and category-scoped material ranks
--     (CTW / RAP theme, RDL material type).
--   * RAP question-category summaries and question ranks.
--   * Full Set difficulty ranking over each student's first complete Full Set.
--   * Full Set child-type performance inside each student's first complete
--     Full Set (never the global material first practice).
--
-- Reused, already accepted Phase 1 objects:
--   * admin_statistics_group_first_attempts (cross-source material first
--     practice, independent + Full Set child groups)
--   * admin_statistics_full_set_first_attempts
--   * admin_statistics_full_set_first_group_attempts
--   * admin_statistics_answer_facts
--   * admin_statistics_students (via those views)
--
-- No tables, indexes, materialized views, triggers or historical rows change.
-- No Phase 1/2/3 function is replaced.
--
-- Statistical boundaries:
--   * Category material accuracy is merged first-practice points
--     (SUM first correct / SUM first total); it is never a simple average of
--     item accuracies, and student counts are exact distinct students.
--   * The five-student threshold uses distinct valid students, never answer
--     rows or attempt counts.
--   * RAP question categories use current question_category labels on valid
--     single-question answer facts. RAP specialty answers are included for
--     this single-question view only; they never become material attempts.
--   * Full Set first identity is fixed per student + full_set_id over full
--     history before the date range is applied. Invalid/unmapped Full Set ids
--     are excluded by the caller-supplied validated id universe.
--   * Full Set child-type performance uses the child groups of that first
--     complete Full Set, not the student's global first material attempts.

begin;

do $guard$
begin
  if to_regclass('public.reading_logical_items') is null
     or to_regclass('public.reading_questions') is null
     or to_regclass('public.reading_materials') is null
     or to_regclass('public.reading_source_occurrences') is null
     or to_regclass('public.admin_statistics_group_first_attempts') is null
     or to_regclass('public.admin_statistics_full_set_attempts') is null
     or to_regclass('public.admin_statistics_full_set_first_attempts') is null
     or to_regclass('public.admin_statistics_full_set_first_group_attempts') is null
     or to_regclass('public.admin_statistics_answer_facts') is null then
    raise exception 'TPS_ADMIN_STATS_PHASE4_REQUIRED_OBJECT_MISSING';
  end if;

  if exists (
    select 1
    from (values
      ('reading_logical_items', 'logical_item_id'),
      ('reading_logical_items', 'module'),
      ('reading_logical_items', 'title'),
      ('reading_logical_items', 'first_seen_date'),
      ('reading_logical_items', 'catalog_category'),
      ('reading_logical_items', 'catalog_search_text'),
      ('reading_logical_items', 'is_active'),
      ('reading_logical_items', 'scored_item_count'),
      ('reading_questions', 'question_id'),
      ('reading_questions', 'logical_item_id'),
      ('reading_questions', 'module'),
      ('reading_questions', 'question_order'),
      ('reading_questions', 'question_category'),
      ('reading_questions', 'material_id'),
      ('reading_questions', 'stem'),
      ('reading_materials', 'material_id'),
      ('reading_materials', 'material_type'),
      ('reading_materials', 'instruction'),
      ('reading_source_occurrences', 'occurrence_id'),
      ('reading_source_occurrences', 'logical_item_id'),
      ('reading_source_occurrences', 'occurrence_date'),
      ('reading_source_occurrences', 'source_label'),
      ('admin_statistics_group_first_attempts', 'student_id'),
      ('admin_statistics_group_first_attempts', 'item_id'),
      ('admin_statistics_group_first_attempts', 'practice_type'),
      ('admin_statistics_group_first_attempts', 'source_kind'),
      ('admin_statistics_group_first_attempts', 'completed_at'),
      ('admin_statistics_group_first_attempts', 'effective_correct'),
      ('admin_statistics_group_first_attempts', 'effective_total'),
      ('admin_statistics_group_first_attempts', 'effective_accuracy'),
      ('admin_statistics_full_set_attempts', 'full_set_attempt_id'),
      ('admin_statistics_full_set_attempts', 'student_id'),
      ('admin_statistics_full_set_attempts', 'full_set_id'),
      ('admin_statistics_full_set_attempts', 'completed_at'),
      ('admin_statistics_full_set_attempts', 'is_complete'),
      ('admin_statistics_full_set_first_attempts', 'full_set_attempt_id'),
      ('admin_statistics_full_set_first_attempts', 'student_id'),
      ('admin_statistics_full_set_first_attempts', 'full_set_id'),
      ('admin_statistics_full_set_first_attempts', 'completed_at'),
      ('admin_statistics_full_set_first_attempts', 'accuracy'),
      ('admin_statistics_full_set_first_attempts', 'total_correct'),
      ('admin_statistics_full_set_first_attempts', 'total_points'),
      ('admin_statistics_full_set_first_group_attempts', 'full_set_attempt_id'),
      ('admin_statistics_full_set_first_group_attempts', 'occurrence_id'),
      ('admin_statistics_full_set_first_group_attempts', 'item_id'),
      ('admin_statistics_full_set_first_group_attempts', 'practice_type'),
      ('admin_statistics_full_set_first_group_attempts', 'effective_correct'),
      ('admin_statistics_full_set_first_group_attempts', 'effective_total'),
      ('admin_statistics_full_set_first_group_attempts', 'effective_accuracy'),
      ('admin_statistics_full_set_first_group_attempts', 'full_set_completed_at'),
      ('admin_statistics_answer_facts', 'source_kind'),
      ('admin_statistics_answer_facts', 'practice_type'),
      ('admin_statistics_answer_facts', 'item_id'),
      ('admin_statistics_answer_facts', 'question_id'),
      ('admin_statistics_answer_facts', 'question_order'),
      ('admin_statistics_answer_facts', 'student_id'),
      ('admin_statistics_answer_facts', 'is_valid_sample'),
      ('admin_statistics_answer_facts', 'is_correct'),
      ('admin_statistics_answer_facts', 'identity_reliable'),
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
    raise exception 'TPS_ADMIN_STATS_PHASE4_REQUIRED_COLUMN_MISSING';
  end if;
end;
$guard$;

-- ---------------------------------------------------------------------------
-- 1. Reading item search (full logical bank, no content transfer)
-- ---------------------------------------------------------------------------
-- Matches title, logical id, category, material type/instruction, RAP stems and
-- Reading material content through the stored catalog_search_text. Occurrence
-- labels, several date formats and the derived Full Set id are searchable too.
-- is_active is intentionally not a filter. Returns matching logical item ids
-- only; ranking, filtering and pagination stay in the statistics RPCs.
create or replace function public.admin_stats_reading_item_search(
  p_practice_type text,
  p_search text
)
returns table (item_id text)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_practice_type text := lower(btrim(coalesce(p_practice_type, '')));
  v_search text := btrim(coalesce(p_search, ''));
  v_tokens text[];
begin
  if v_practice_type not in ('ctw', 'rdl', 'rap') then
    raise exception using errcode = '22023', message = 'INVALID_READING_PRACTICE_TYPE';
  end if;
  if v_search = '' then
    return;
  end if;

  v_tokens := array(
    select lower(token)
    from regexp_split_to_table(v_search, '[[:space:]]+') token
    where btrim(token) <> ''
  );
  if coalesce(cardinality(v_tokens), 0) = 0 then
    return;
  end if;

  return query
  with bank as materialized (
    select
      item.logical_item_id,
      lower(concat_ws(
        ' ',
        item.title,
        item.logical_item_id,
        item.catalog_category,
        item.catalog_search_text,
        material.material_type,
        material.instruction,
        occurrence.labels,
        occurrence.date_forms,
        occurrence.full_set_ids
      )) as haystack
    from public.reading_logical_items item
    left join lateral (
      select
        materials.material_type,
        materials.instruction
      from public.reading_questions question
      join public.reading_materials materials
        on materials.material_id = question.material_id
      where question.logical_item_id = item.logical_item_id
        and question.module = 'rdl'
      order by materials.material_id
      limit 1
    ) material on v_practice_type = 'rdl'
    left join lateral (
      select
        string_agg(source.source_label, ' ') as labels,
        string_agg(
          concat_ws(
            ' ',
            to_char(source.occurrence_date, 'YYYY-MM-DD'),
            to_char(source.occurrence_date, 'YYYY/MM/DD'),
            to_char(source.occurrence_date, 'YYYY.MM.DD'),
            to_char(source.occurrence_date, 'YYYYMMDD'),
            to_char(source.occurrence_date, 'MM-DD'),
            to_char(source.occurrence_date, 'MM/DD'),
            to_char(source.occurrence_date, 'MM.DD'),
            to_char(source.occurrence_date, 'MMDD'),
            to_char(source.occurrence_date, 'FMMM.FMDD'),
            extract(year from source.occurrence_date)::text || '-'
              || extract(month from source.occurrence_date)::text || '-'
              || extract(day from source.occurrence_date)::text,
            extract(year from source.occurrence_date)::text || '/'
              || extract(month from source.occurrence_date)::text || '/'
              || extract(day from source.occurrence_date)::text,
            extract(year from source.occurrence_date)::text || '年'
              || extract(month from source.occurrence_date)::text || '月'
              || extract(day from source.occurrence_date)::text || '日'
          ),
          ' '
        ) as date_forms,
        string_agg(
          case
            when source.source_label ~ '^[0-9]{1,2}\.[0-9]{1,2}[A-Za-z]*$'
              then to_char(source.occurrence_date, 'YYYYMMDD')
                || coalesce(
                  substring(source.source_label from '^[0-9]{1,2}\.[0-9]{1,2}([A-Za-z]*)$'),
                  ''
                )
            else null
          end,
          ' '
        ) as full_set_ids
      from public.reading_source_occurrences source
      where source.logical_item_id = item.logical_item_id
    ) occurrence on true
    where item.module = v_practice_type
  )
  select bank.logical_item_id
  from bank
  where not exists (
    select 1
    from unnest(v_tokens) token
    where strpos(bank.haystack, token) = 0
  )
  order by bank.logical_item_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Reading material category summary (CTW/RAP theme, RDL material type)
-- ---------------------------------------------------------------------------
-- Unit: one material per student = that student's first complete material
-- practice over full history (independent or Full Set child group), resolved
-- by the accepted Phase 1 view. The range filters that first practice's date.
-- Accuracy is merged points, not an average of material accuracies.
create or replace function public.admin_stats_reading_material_categories(
  p_practice_type text,
  p_dimension text default 'theme',
  p_from date default null,
  p_to date default null,
  p_min_students integer default 5
)
returns table (
  category text,
  dimension text,
  first_attempt_rows bigint,
  correct_points bigint,
  total_points bigint,
  student_count bigint,
  sampled_item_count bigint,
  bank_item_count bigint,
  accuracy numeric,
  accuracy_rank integer
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_practice_type text := lower(btrim(coalesce(p_practice_type, '')));
  v_dimension text := lower(btrim(coalesce(p_dimension, 'theme')));
  v_min_students integer := greatest(coalesce(p_min_students, 5), 1);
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

  return query
  with
  bank as materialized (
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
  bank_categories as materialized (
    select
      bank.category,
      count(*)::bigint as bank_item_count
    from bank
    where bank.category is not null
    group by bank.category
  ),
  first_rows as materialized (
    select
      first_attempt.student_id,
      first_attempt.item_id,
      first_attempt.effective_correct,
      first_attempt.effective_total,
      first_attempt.effective_accuracy
    from public.admin_statistics_group_first_attempts first_attempt
    where first_attempt.practice_type = v_practice_type
      and first_attempt.source_kind in ('reading_independent', 'reading_full_set')
      and (p_from is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  sample as materialized (
    select
      bank.category,
      count(*) filter (where first_row.effective_accuracy is not null)::bigint
        as first_attempt_rows,
      coalesce(sum(first_row.effective_correct) filter (
        where first_row.effective_accuracy is not null
      ), 0)::bigint as correct_points,
      coalesce(sum(first_row.effective_total) filter (
        where first_row.effective_accuracy is not null
      ), 0)::bigint as total_points,
      count(distinct first_row.student_id) filter (
        where first_row.effective_accuracy is not null
      )::bigint as student_count,
      count(distinct first_row.item_id) filter (
        where first_row.effective_accuracy is not null
      )::bigint as sampled_item_count
    from first_rows first_row
    join bank on bank.logical_item_id = first_row.item_id
    where bank.category is not null
    group by bank.category
  ),
  combined as materialized (
    select
      coalesce(bank.category, sample.category) as category,
      coalesce(sample.first_attempt_rows, 0)::bigint as first_attempt_rows,
      coalesce(sample.correct_points, 0)::bigint as correct_points,
      coalesce(sample.total_points, 0)::bigint as total_points,
      coalesce(sample.student_count, 0)::bigint as student_count,
      coalesce(sample.sampled_item_count, 0)::bigint as sampled_item_count,
      coalesce(bank.bank_item_count, 0)::bigint as bank_item_count,
      case
        when coalesce(sample.total_points, 0) > 0
          then round(sample.correct_points::numeric / sample.total_points, 6)
        else null
      end as accuracy
    from bank_categories bank
    full join sample using (category)
  ),
  ranked as (
    select
      combined.*,
      case
        when combined.student_count >= v_min_students
          then (
            rank() over (
              order by case
                when combined.student_count >= v_min_students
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
    v_dimension,
    ranked.first_attempt_rows,
    ranked.correct_points,
    ranked.total_points,
    ranked.student_count,
    ranked.sampled_item_count,
    ranked.bank_item_count,
    ranked.accuracy,
    ranked.accuracy_rank
  from ranked
  where ranked.category is not null
  order by
    case when ranked.accuracy_rank is null then 1 else 0 end,
    ranked.accuracy_rank asc,
    ranked.student_count desc,
    ranked.category asc;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Category-scoped Reading material difficulty ranking
-- ---------------------------------------------------------------------------
-- Rank is within the selected category, computed over every material in that
-- category before the page limit. Materials below the distinct-student
-- threshold are not part of this difficulty ranking.
create or replace function public.admin_stats_reading_material_category_ranking(
  p_practice_type text,
  p_dimension text,
  p_category text,
  p_from date default null,
  p_to date default null,
  p_min_students integer default 5,
  p_page integer default 1,
  p_page_size integer default 10
)
returns table (
  item_id text,
  category text,
  first_sample_students bigint,
  first_valid_students bigint,
  first_correct bigint,
  first_total bigint,
  first_accuracy numeric,
  accuracy_rank integer,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_practice_type text := lower(btrim(coalesce(p_practice_type, '')));
  v_dimension text := lower(btrim(coalesce(p_dimension, 'theme')));
  v_category text := btrim(coalesce(p_category, ''));
  v_min_students integer := greatest(coalesce(p_min_students, 5), 1);
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 10), 1), 200);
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
  if v_category = '' then
    raise exception using errcode = '22023', message = 'READING_CATEGORY_REQUIRED';
  end if;

  return query
  with
  bank as materialized (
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
  first_rows as materialized (
    select
      first_attempt.student_id,
      first_attempt.item_id,
      first_attempt.effective_correct,
      first_attempt.effective_total,
      first_attempt.effective_accuracy
    from public.admin_statistics_group_first_attempts first_attempt
    join bank on bank.logical_item_id = first_attempt.item_id
    where first_attempt.practice_type = v_practice_type
      and first_attempt.source_kind in ('reading_independent', 'reading_full_set')
      and bank.category = v_category
      and (p_from is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  grouped as (
    select
      first_row.item_id,
      v_category as category,
      count(*)::bigint as first_sample_students,
      count(*) filter (where first_row.effective_accuracy is not null)::bigint
        as first_valid_students,
      coalesce(sum(first_row.effective_correct) filter (
        where first_row.effective_accuracy is not null
      ), 0)::bigint as first_correct,
      coalesce(sum(first_row.effective_total) filter (
        where first_row.effective_accuracy is not null
      ), 0)::bigint as first_total,
      case
        when coalesce(sum(first_row.effective_total) filter (
          where first_row.effective_accuracy is not null
        ), 0) > 0
          then round(
            sum(first_row.effective_correct) filter (
              where first_row.effective_accuracy is not null
            )::numeric
              / sum(first_row.effective_total) filter (
                where first_row.effective_accuracy is not null
              ),
            6
          )
        else null
      end as first_accuracy
    from first_rows first_row
    group by first_row.item_id
  ),
  ranked as (
    select
      grouped.*,
      case
        when grouped.first_valid_students >= v_min_students
          then (
            rank() over (
              order by case
                when grouped.first_valid_students >= v_min_students
                  then grouped.first_accuracy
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
    where ranked.first_valid_students >= v_min_students
  ),
  counted as (
    select filtered.*, (count(*) over ())::bigint as total_count
    from filtered
  )
  select
    counted.item_id,
    counted.category,
    counted.first_sample_students,
    counted.first_valid_students,
    counted.first_correct,
    counted.first_total,
    counted.first_accuracy,
    counted.accuracy_rank,
    counted.total_count
  from counted
  order by
    counted.first_accuracy asc,
    counted.first_valid_students desc,
    counted.item_id asc
  limit v_page_size
  offset ((v_page::bigint - 1) * v_page_size);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. RAP question-category summary (single-question answer facts)
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_rap_question_categories(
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
  bank_question_count bigint,
  sampled_question_count bigint,
  accuracy numeric,
  accuracy_rank integer
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_min_students integer := greatest(coalesce(p_min_students, 5), 1);
begin
  return query
  with
  bank_questions as materialized (
    select
      nullif(btrim(question.question_category), '') as category,
      count(*)::bigint as bank_question_count
    from public.reading_questions question
    where question.module = 'rap'
      and nullif(btrim(question.question_category), '') is not null
    group by nullif(btrim(question.question_category), '')
  ),
  answer_rows as materialized (
    select
      fact.student_id,
      fact.item_id,
      fact.question_id,
      nullif(btrim(fact.question_category), '') as category,
      fact.is_correct
    from public.admin_statistics_answer_facts fact
    where fact.practice_type = 'rap'
      and fact.source_kind in ('reading_independent', 'reading_full_set', 'rap_category')
      and (p_include_specialty or fact.source_kind <> 'rap_category')
      and fact.identity_reliable
      and fact.is_valid_sample
      and fact.group_completed_at is not null
      and nullif(btrim(fact.question_category), '') is not null
      and (p_from is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  answer_categories as materialized (
    select
      answer.category,
      count(*)::bigint as valid_answers,
      count(*) filter (where answer.is_correct)::bigint as correct_answers,
      count(distinct answer.student_id)::bigint as student_count,
      count(distinct (answer.item_id || '|' || answer.question_id))::bigint
        as sampled_question_count
    from answer_rows answer
    group by answer.category
  ),
  combined as materialized (
    select
      coalesce(bank.category, answer.category) as category,
      coalesce(answer.valid_answers, 0)::bigint as valid_answers,
      coalesce(answer.correct_answers, 0)::bigint as correct_answers,
      coalesce(answer.student_count, 0)::bigint as student_count,
      coalesce(bank.bank_question_count, 0)::bigint as bank_question_count,
      coalesce(answer.sampled_question_count, 0)::bigint as sampled_question_count,
      case
        when coalesce(answer.valid_answers, 0) > 0
          then round(answer.correct_answers::numeric / answer.valid_answers, 6)
        else null
      end as accuracy
    from bank_questions bank
    full join answer_categories answer using (category)
  ),
  ranked as (
    select
      combined.*,
      case
        when combined.student_count >= v_min_students
          then (
            rank() over (
              order by case
                when combined.student_count >= v_min_students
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
    ranked.bank_question_count,
    ranked.sampled_question_count,
    ranked.accuracy,
    ranked.accuracy_rank
  from ranked
  where ranked.category is not null
  order by
    case when ranked.accuracy_rank is null then 1 else 0 end,
    ranked.accuracy_rank asc,
    ranked.student_count desc,
    ranked.category asc;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. RAP question-category question ranking
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats_rap_question_ranking(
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
  question_id text,
  question_order integer,
  prompt text,
  valid_answers bigint,
  correct_answers bigint,
  student_count bigint,
  accuracy numeric,
  accuracy_rank integer,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_category text := btrim(coalesce(p_category, ''));
  v_min_students integer := greatest(coalesce(p_min_students, 5), 1);
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 10), 1), 200);
begin
  if v_category = '' then
    raise exception using errcode = '22023', message = 'RAP_QUESTION_CATEGORY_REQUIRED';
  end if;

  return query
  with
  answer_rows as materialized (
    select
      fact.item_id,
      fact.question_id,
      fact.question_order,
      question.stem,
      fact.student_id,
      fact.is_correct
    from public.admin_statistics_answer_facts fact
    left join public.reading_questions question
      on question.question_id = fact.question_id
     and question.logical_item_id = fact.item_id
    where fact.practice_type = 'rap'
      and fact.source_kind in ('reading_independent', 'reading_full_set', 'rap_category')
      and (p_include_specialty or fact.source_kind <> 'rap_category')
      and fact.identity_reliable
      and fact.is_valid_sample
      and fact.group_completed_at is not null
      and nullif(btrim(fact.question_category), '') = v_category
      and (p_from is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (fact.group_completed_at at time zone 'Asia/Shanghai')::date <= p_to)
  ),
  grouped as (
    select
      answer.item_id,
      answer.question_id,
      min(answer.question_order)::integer as question_order,
      min(answer.stem) as prompt,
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
    group by answer.item_id, answer.question_id
  ),
  ranked as (
    select
      grouped.*,
      case
        when grouped.student_count >= v_min_students
          then (
            rank() over (
              order by case
                when grouped.student_count >= v_min_students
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
    where ranked.student_count >= v_min_students
  ),
  counted as (
    select filtered.*, (count(*) over ())::bigint as total_count
    from filtered
  )
  select
    counted.item_id,
    counted.question_id,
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
    counted.question_order asc nulls last,
    counted.question_id asc
  limit v_page_size
  offset ((v_page::bigint - 1) * v_page_size);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Full Set difficulty ranking
-- ---------------------------------------------------------------------------
-- p_full_set_ids is the caller-validated logical Full Set universe, produced
-- from the current occurrence catalogue. NULL, malformed and duplicate legacy
-- Full Set ids are therefore never merged into a valid set. Rank is computed
-- over the whole universe before search filtering and pagination.
create or replace function public.admin_stats_full_set_ranking(
  p_full_set_ids text[] default null,
  p_from date default null,
  p_to date default null,
  p_search text default null,
  p_include_unranked boolean default false,
  p_min_students integer default 5,
  p_page integer default 1,
  p_page_size integer default 10
)
returns table (
  full_set_id text,
  first_sample_students bigint,
  first_valid_students bigint,
  first_correct bigint,
  first_total bigint,
  first_accuracy numeric,
  participant_count bigint,
  practice_count bigint,
  accuracy_rank integer,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_search text := btrim(coalesce(p_search, ''));
  v_month_day text := '';
  v_chinese_full_date text := '';
  v_suffix text := '';
  v_iso_full_date text := '';
  v_iso_suffix text := '';
  v_min_students integer := greatest(coalesce(p_min_students, 5), 1);
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 10), 1), 200);
  v_match_month_day boolean := false;
begin
  if p_full_set_ids is null then
    return;
  end if;

  if v_search ~ '^[0-9]{1,2}[./-][0-9]{1,2}[A-Za-z]*$' then
    v_match_month_day := true;
    v_month_day :=
      lpad(substring(v_search from '^([0-9]{1,2})[./-]'), 2, '0')
      || lpad(substring(v_search from '[./-]([0-9]{1,2})'), 2, '0');
    v_suffix := coalesce(substring(v_search from '([A-Za-z]+)$'), '');
  elsif v_search ~ '^[0-9]{4}$' then
    v_match_month_day := true;
    v_month_day := left(v_search, 2) || right(v_search, 2);
  end if;
  if v_search ~ '^[0-9]{4}年[0-9]{1,2}月[0-9]{1,2}日$' then
    v_chinese_full_date :=
      substring(v_search from '^([0-9]{4})年')
      || lpad(substring(v_search from '年([0-9]{1,2})月'), 2, '0')
      || lpad(substring(v_search from '月([0-9]{1,2})日'), 2, '0');
  end if;
  if v_search ~ '^[0-9]{4}[./-][0-9]{1,2}[./-][0-9]{1,2}[A-Za-z]*$' then
    v_iso_full_date :=
      substring(v_search from '^([0-9]{4})')
      || lpad(substring(v_search from '^[0-9]{4}[./-]([0-9]{1,2})'), 2, '0')
      || lpad(substring(v_search from '[./-]([0-9]{1,2})[A-Za-z]*$'), 2, '0');
    v_iso_suffix := coalesce(substring(v_search from '([A-Za-z]+)$'), '');
  end if;

  return query
  with
  universe as materialized (
    select distinct candidate.full_set_id
    from unnest(p_full_set_ids) candidate(full_set_id)
    where candidate.full_set_id ~ '^[0-9]{8}[A-Za-z]*$'
  ),
  first_agg as materialized (
    select
      first_attempt.full_set_id,
      count(*)::bigint as first_sample_students,
      count(*) filter (where first_attempt.accuracy is not null)::bigint
        as first_valid_students,
      coalesce(sum(first_attempt.total_correct) filter (
        where first_attempt.accuracy is not null
      ), 0)::bigint as first_correct,
      coalesce(sum(first_attempt.total_points) filter (
        where first_attempt.accuracy is not null
      ), 0)::bigint as first_total
    from public.admin_statistics_full_set_first_attempts first_attempt
    join universe on universe.full_set_id = first_attempt.full_set_id
    where (p_from is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (first_attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
    group by first_attempt.full_set_id
  ),
  practice_agg as materialized (
    select
      attempt.full_set_id,
      count(*)::bigint as practice_count,
      count(distinct attempt.student_id)::bigint as participant_count
    from public.admin_statistics_full_set_attempts attempt
    join universe on universe.full_set_id = attempt.full_set_id
    where attempt.is_complete
      and (p_from is null
        or (attempt.completed_at at time zone 'Asia/Shanghai')::date >= p_from)
      and (p_to is null
        or (attempt.completed_at at time zone 'Asia/Shanghai')::date <= p_to)
    group by attempt.full_set_id
  ),
  combined as materialized (
    select
      universe.full_set_id,
      coalesce(first_agg.first_sample_students, 0)::bigint as first_sample_students,
      coalesce(first_agg.first_valid_students, 0)::bigint as first_valid_students,
      coalesce(first_agg.first_correct, 0)::bigint as first_correct,
      coalesce(first_agg.first_total, 0)::bigint as first_total,
      case
        when coalesce(first_agg.first_total, 0) > 0
          then round(first_agg.first_correct::numeric / first_agg.first_total, 6)
        else null
      end as first_accuracy,
      coalesce(practice_agg.participant_count, 0)::bigint as participant_count,
      coalesce(practice_agg.practice_count, 0)::bigint as practice_count
    from universe
    left join first_agg using (full_set_id)
    left join practice_agg using (full_set_id)
  ),
  ranked as materialized (
    select
      combined.*,
      case
        when combined.first_valid_students >= v_min_students
          then (
            rank() over (
              order by case
                when combined.first_valid_students >= v_min_students
                  then combined.first_accuracy
              end asc nulls last
            )
          )::integer
        else null
      end as accuracy_rank
    from combined
  ),
  filtered as (
    select ranked.*
    from ranked
    where (p_include_unranked or ranked.accuracy_rank is not null)
      and (
        v_search = ''
        or strpos(lower(ranked.full_set_id), lower(v_search)) > 0
        or (v_chinese_full_date <> '' and left(ranked.full_set_id, 8) = v_chinese_full_date)
        or (
          v_iso_full_date <> ''
          and left(ranked.full_set_id, 8) = v_iso_full_date
          and (
            v_iso_suffix = ''
            or lower(right(ranked.full_set_id, char_length(v_iso_suffix))) = lower(v_iso_suffix)
          )
        )
        or (
          v_match_month_day
          and substring(ranked.full_set_id from 5 for 4) = v_month_day
          and (
            v_suffix = ''
            or lower(right(ranked.full_set_id, char_length(v_suffix))) = lower(v_suffix)
          )
        )
      )
  ),
  counted as (
    select filtered.*, (count(*) over ())::bigint as total_count
    from filtered
  )
  select
    counted.full_set_id,
    counted.first_sample_students,
    counted.first_valid_students,
    counted.first_correct,
    counted.first_total,
    counted.first_accuracy,
    counted.participant_count,
    counted.practice_count,
    counted.accuracy_rank,
    counted.total_count
  from counted
  order by
    case when counted.accuracy_rank is null then 1 else 0 end,
    counted.accuracy_rank asc,
    counted.first_valid_students desc,
    counted.full_set_id asc
  limit v_page_size
  offset ((v_page::bigint - 1) * v_page_size);
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Full Set child-type performance on each student first complete set
-- ---------------------------------------------------------------------------
-- A child type contributes only when the first complete Full Set contains every
-- expected child group exactly once with a valid resolved score and the expected
-- scored points. Expected identity/count/points are derived from the occurrence
-- catalogue and reading_logical_items.scored_item_count, not hardcoded here.
-- This is deliberately not the global CTW/RDL/RAP first material practice.
create or replace function public.admin_stats_full_set_type_performance(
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
$$;

-- ---------------------------------------------------------------------------
-- 8. Permissions and comments
-- ---------------------------------------------------------------------------
revoke all on function public.admin_stats_reading_item_search(text, text)
  from public, anon, authenticated;
grant execute on function public.admin_stats_reading_item_search(text, text)
  to service_role;

revoke all on function public.admin_stats_reading_material_categories(
  text, text, date, date, integer
) from public, anon, authenticated;
grant execute on function public.admin_stats_reading_material_categories(
  text, text, date, date, integer
) to service_role;

revoke all on function public.admin_stats_reading_material_category_ranking(
  text, text, text, date, date, integer, integer, integer
) from public, anon, authenticated;
grant execute on function public.admin_stats_reading_material_category_ranking(
  text, text, text, date, date, integer, integer, integer
) to service_role;

revoke all on function public.admin_stats_rap_question_categories(
  date, date, boolean, integer
) from public, anon, authenticated;
grant execute on function public.admin_stats_rap_question_categories(
  date, date, boolean, integer
) to service_role;

revoke all on function public.admin_stats_rap_question_ranking(
  text, date, date, boolean, integer, integer, integer
) from public, anon, authenticated;
grant execute on function public.admin_stats_rap_question_ranking(
  text, date, date, boolean, integer, integer, integer
) to service_role;

revoke all on function public.admin_stats_full_set_ranking(
  text[], date, date, text, boolean, integer, integer, integer
) from public, anon, authenticated;
grant execute on function public.admin_stats_full_set_ranking(
  text[], date, date, text, boolean, integer, integer, integer
) to service_role;

revoke all on function public.admin_stats_full_set_type_performance(
  text[], date, date
) from public, anon, authenticated;
grant execute on function public.admin_stats_full_set_type_performance(
  text[], date, date
) to service_role;

comment on function public.admin_stats_reading_item_search(text, text) is
  'Reading logical item search over title, id, category, stored content text, material type, occurrence labels/dates and derived Full Set id. Returns item ids only. Read-only.';

comment on function public.admin_stats_reading_material_categories(
  text, text, date, date, integer
) is
  'Reading material category summary: merged first-practice points, exact distinct valid students, bank/sample coverage and category rank. Read-only.';

comment on function public.admin_stats_reading_material_category_ranking(
  text, text, text, date, date, integer, integer, integer
) is
  'Category-scoped Reading material difficulty ranking with distinct-student threshold, tie-aware rank and database pagination. Read-only.';

comment on function public.admin_stats_rap_question_categories(
  date, date, boolean, integer
) is
  'RAP question-category summary from valid single-question answer facts, exact distinct students, current question category labels and bank coverage. Read-only.';

comment on function public.admin_stats_rap_question_ranking(
  text, date, date, boolean, integer, integer, integer
) is
  'RAP question-category single-question difficulty ranking with exact distinct-student threshold and database pagination. Read-only.';

comment on function public.admin_stats_full_set_ranking(
  text[], date, date, text, boolean, integer, integer, integer
) is
  'Full Set difficulty ranking over each student first complete Full Set; validated id universe, global rank before search and database pagination. Read-only.';

comment on function public.admin_stats_full_set_type_performance(
  text[], date, date
) is
  'CTW/RDL/RAP performance inside each student first complete Full Set, using that set child groups only. Read-only.';

notify pgrst, 'reload schema';

commit;
