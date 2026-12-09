const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { PGlite } = require("@electric-sql/pglite");

const ROOT = path.resolve(__dirname, "..");
const phase5Sql = fs.readFileSync(
  path.join(ROOT, "supabase/admin_statistics_phase5_reading_detail_20261206.sql"),
  "utf8"
);

const S1 = "20000000-0000-4000-8000-000000000001";
const S2 = "20000000-0000-4000-8000-000000000002";
const S3 = "20000000-0000-4000-8000-000000000003";
const S4 = "20000000-0000-4000-8000-000000000004";
const S5 = "20000000-0000-4000-8000-000000000005";
const S6 = "20000000-0000-4000-8000-000000000006";

const CTW_ITEM = "reading-ctw-aaaaaaaaaaaaaaaaaaaaaaaa";
const RDL_ITEM = "reading-rdl-bbbbbbbbbbbbbbbbbbbbbbbb";
const RAP_ITEM = "reading-rap-cccccccccccccccccccccccc";
const RAP_ITEM_2 = "reading-rap-dddddddddddddddddddddddd";
const FULL_SET_ID = "20260201A";

const FS_ATTEMPT_S1 = "30000000-0000-4000-8000-000000000001";
const FS_ATTEMPT_S2 = "30000000-0000-4000-8000-000000000002";
const FS_ATTEMPT_S3 = "30000000-0000-4000-8000-000000000003";
const FS_ATTEMPT_S4 = "30000000-0000-4000-8000-000000000004";
const FS_ATTEMPT_S5 = "30000000-0000-4000-8000-000000000005";
const FS_ATTEMPT_S6 = "30000000-0000-4000-8000-000000000006";
const FS_LATER_S1 = "30000000-0000-4000-8000-000000000099";

const fixtureSql = `
  create role anon;
  create role authenticated;
  create role service_role bypassrls;

  create table public.reading_logical_items (
    logical_item_id text primary key,
    module text not null,
    title text,
    first_seen_date date,
    catalog_category text,
    question_count integer not null default 0,
    scored_item_count integer not null default 0
  );

  create table public.reading_source_occurrences (
    occurrence_id text primary key,
    logical_item_id text not null,
    occurrence_date date not null,
    source_label text not null,
    source_module text not null,
    source_order integer not null,
    source_question_start integer not null,
    source_question_end integer not null
  );

  create table public.reading_questions (
    question_id text primary key,
    logical_item_id text not null,
    module text not null,
    question_order integer,
    question_category text
  );

  create table public.admin_statistics_students (
    student_id uuid primary key,
    full_name text,
    email text
  );

  create table public.admin_statistics_group_first_attempts (
    group_attempt_id text primary key,
    student_id uuid not null,
    item_id text not null,
    practice_type text not null,
    source_kind text not null,
    completed_at timestamptz,
    elapsed_seconds integer,
    elapsed_seconds_complete boolean not null default false,
    is_complete boolean not null default true,
    effective_correct integer,
    effective_total integer,
    effective_accuracy numeric
  );

  create table public.admin_statistics_answer_facts (
    source_kind text not null,
    practice_type text not null,
    item_id text not null,
    question_id text not null,
    question_identity text not null,
    point_identity text not null,
    question_order integer,
    point_order integer,
    student_id uuid not null,
    group_attempt_id text not null,
    answer_kind text not null,
    is_valid_sample boolean not null,
    is_correct boolean,
    is_graded boolean not null default true,
    is_answered boolean not null default true,
    identity_reliable boolean not null default true,
    answer_group_key text,
    raw_answer text,
    question_category text,
    group_completed_at timestamptz
  );

  create table public.admin_statistics_full_set_first_attempts (
    full_set_attempt_id uuid primary key,
    student_id uuid not null,
    full_set_id text,
    completed_at timestamptz,
    accuracy numeric,
    total_correct integer,
    total_points integer
  );

  create table public.admin_statistics_full_set_first_group_attempts (
    full_set_attempt_id uuid not null,
    occurrence_id text not null,
    item_id text not null,
    practice_type text not null,
    effective_correct integer,
    effective_total integer,
    effective_accuracy numeric,
    full_set_completed_at timestamptz
  );

  -- The migration guard checks these Phase 1/4 signatures only.
  create or replace function public.admin_stats_group_activity(
    uuid[], text[], text[], text[], date, date, text, integer, integer
  ) returns table (item_id text) language sql as 'select null::text where false';
  create or replace function public.admin_stats_question_performance(
    uuid[], text[], text[], text[], date, date, text, boolean, text[]
  ) returns table (item_id text) language sql as 'select null::text where false';
  create or replace function public.admin_stats_full_set_ranking(
    text[], date, date, text, boolean, integer, integer, integer
  ) returns table (full_set_id text) language sql as 'select null::text where false';
  create or replace function public.admin_stats_full_set_type_performance(
    text[], date, date
  ) returns table (practice_type text) language sql as 'select null::text where false';

  insert into public.reading_logical_items
    (logical_item_id, module, title, first_seen_date, catalog_category,
     question_count, scored_item_count)
  values
    ('${CTW_ITEM}', 'ctw', 'CTW Material', '2026-01-01', '主题甲', 1, 3),
    ('${RDL_ITEM}', 'rdl', 'RDL Material', '2026-01-02', '通知公告', 2, 2),
    ('${RAP_ITEM}', 'rap', 'RAP Material', '2026-01-03', '生态环境', 2, 2),
    ('${RAP_ITEM_2}', 'rap', 'RAP Material Two', '2026-01-04', '生态环境', 1, 1),
    ('fs-ctw-1', 'ctw', 'FS CTW One', '2026-02-01', null, 1, 10),
    ('fs-rdl-short', 'rdl', 'FS RDL Short', '2026-02-01', null, 1, 2),
    ('fs-rap-1', 'rap', 'FS RAP One', '2026-02-01', null, 1, 5),
    ('fs-ctw-2', 'ctw', 'FS CTW Two', '2026-02-01', null, 1, 10),
    ('fs-rdl-long', 'rdl', 'FS RDL Long', '2026-02-01', null, 1, 3),
    ('fs-rap-2', 'rap', 'FS RAP Two', '2026-02-01', null, 1, 5),
    ('fs-m2-ctw', 'ctw', 'FS M2 CTW', '2026-02-01', null, 1, 10),
    ('fs-m2-rap', 'rap', 'FS M2 RAP', '2026-02-01', null, 1, 5);

  insert into public.reading_source_occurrences
    (occurrence_id, logical_item_id, occurrence_date, source_label,
     source_module, source_order, source_question_start, source_question_end)
  values
    ('occ-fs-1', 'fs-ctw-1', '2026-02-01', '2.1A', 'm1', 1, 1, 10),
    ('occ-fs-2', 'fs-rdl-short', '2026-02-01', '2.1A', 'm1', 2, 11, 12),
    ('occ-fs-3', 'fs-rap-1', '2026-02-01', '2.1A', 'm1', 3, 13, 17),
    ('occ-fs-4', 'fs-ctw-2', '2026-02-01', '2.1A', 'm1', 4, 18, 27),
    ('occ-fs-5', 'fs-rdl-long', '2026-02-01', '2.1A', 'm1', 5, 28, 30),
    ('occ-fs-6', 'fs-rap-2', '2026-02-01', '2.1A', 'm1', 6, 31, 35),
    ('occ-fs-7', 'fs-m2-ctw', '2026-02-01', '2.1A', 'm2', 1, 1, 10),
    ('occ-fs-8', 'fs-m2-rap', '2026-02-01', '2.1A', 'm2', 2, 11, 15);

  insert into public.admin_statistics_students
    (student_id, full_name, email)
  values
    ('${S1}', '一学生', 's1@example.com'),
    ('${S2}', '二学生', 's2@example.com'),
    ('${S3}', '三学生', 's3@example.com'),
    ('${S4}', '四学生', 's4@example.com'),
    ('${S5}', '五学生', 's5@example.com'),
    ('${S6}', '六学生', 's6@example.com');

  insert into public.admin_statistics_group_first_attempts
    (group_attempt_id, student_id, item_id, practice_type, source_kind,
     completed_at, elapsed_seconds, elapsed_seconds_complete)
  values
    ('first:ctw:s1', '${S1}', '${CTW_ITEM}', 'ctw', 'reading_independent',
     '2026-01-05T10:00:00Z', 100, true),
    ('first:ctw:s2', '${S2}', '${CTW_ITEM}', 'ctw', 'reading_independent',
     '2026-01-06T10:00:00Z', 200, true),
    ('first:ctw:s3', '${S3}', '${CTW_ITEM}', 'ctw', 'reading_full_set',
     '2026-02-02T10:00:00Z', 300, true),
    ('first:ctw:s4', '${S4}', '${CTW_ITEM}', 'ctw', 'reading_independent',
     '2026-01-20T10:00:00Z', 400, true),
    ('first:ctw:s5', '${S5}', '${CTW_ITEM}', 'ctw', 'reading_independent',
     '2026-01-21T10:00:00Z', null, false),
    ('first:ctw:s6', '${S6}', '${CTW_ITEM}', 'ctw', 'reading_independent',
     '2026-01-22T10:00:00Z', 600, true),
    ('first:rap:s1', '${S1}', '${RAP_ITEM}', 'rap', 'reading_independent',
     '2026-01-10T10:00:00Z', 111, true),
    ('first:rap:s2', '${S2}', '${RAP_ITEM}', 'rap', 'reading_independent',
     '2026-01-11T10:00:00Z', 222, true),
    ('first:rap:s3', '${S3}', '${RAP_ITEM}', 'rap', 'reading_independent',
     '2026-01-12T10:00:00Z', 333, true),
    ('first:rap:s4', '${S4}', '${RAP_ITEM}', 'rap', 'reading_independent',
     '2026-01-13T10:00:00Z', 444, true),
    ('first:rap:s5', '${S5}', '${RAP_ITEM}', 'rap', 'reading_independent',
     '2026-01-14T10:00:00Z', 555, true),
    ('first:rdl:s1', '${S1}', '${RDL_ITEM}', 'rdl', 'reading_independent',
     '2026-01-08T10:00:00Z', 100, true),
    ('first:rdl:s2', '${S2}', '${RDL_ITEM}', 'rdl', 'reading_independent',
     '2026-01-09T10:00:00Z', 200, true);

  -- CTW answers. All slots share one question identity; the point identity
  -- keeps the slot id so two blanks can never merge into one statistic.
  insert into public.admin_statistics_answer_facts
    (source_kind, practice_type, item_id, question_id, question_identity,
     point_identity, question_order, point_order, student_id, group_attempt_id,
     answer_kind, is_valid_sample, is_correct, is_graded, is_answered,
     identity_reliable, answer_group_key, raw_answer, group_completed_at)
  values
    ('reading_independent', 'ctw', '${CTW_ITEM}', 'ctw-q1', 'q:ctw-q1',
     'q:ctw-q1:slot-1', 1, 1, '${S1}', 'first:ctw:s1',
     'ctw_slot', true, true, true, true, true, 'hello', 'Hello', '2026-01-05T10:00:00Z'),
    ('reading_independent', 'ctw', '${CTW_ITEM}', 'ctw-q1', 'q:ctw-q1',
     'q:ctw-q1:slot-2', 1, 2, '${S1}', 'first:ctw:s1',
     'ctw_slot', true, false, true, true, true, 'wrold', 'Wrold', '2026-01-05T10:00:00Z'),
    ('reading_independent', 'ctw', '${CTW_ITEM}', 'ctw-q1', 'q:ctw-q1',
     'q:ctw-q1:slot-3', 1, 3, '${S1}', 'first:ctw:s1',
     'ctw_slot', true, false, true, true, true, null, '???', '2026-01-05T10:00:00Z'),

    ('reading_independent', 'ctw', '${CTW_ITEM}', 'ctw-q1', 'q:ctw-q1',
     'q:ctw-q1:slot-2', 1, 2, '${S2}', 'first:ctw:s2',
     'ctw_slot', true, false, true, true, true, 'wrold', 'WROLD', '2026-01-06T10:00:00Z'),
    ('reading_independent', 'ctw', '${CTW_ITEM}', 'ctw-q1', 'q:ctw-q1',
     'q:ctw-q1:slot-3', 1, 3, '${S2}', 'first:ctw:s2',
     'ctw_slot', true, true, true, true, true, 'world', 'World', '2026-01-06T10:00:00Z'),

    ('reading_full_set', 'ctw', '${CTW_ITEM}', 'ctw-q1', 'q:ctw-q1',
     'q:ctw-q1:slot-2', 1, 2, '${S3}', 'first:ctw:s3',
     'ctw_slot', true, false, true, true, true, 'world', 'world', '2026-02-02T10:00:00Z'),

    ('reading_independent', 'ctw', '${CTW_ITEM}', 'ctw-q1', 'q:ctw-q1',
     'q:ctw-q1:slot-2', 1, 2, '${S4}', 'first:ctw:s4',
     'ctw_slot', true, true, true, true, true, 'world', 'World', '2026-01-20T10:00:00Z'),

    ('reading_independent', 'ctw', '${CTW_ITEM}', 'ctw-q1', 'q:ctw-q1',
     'q:ctw-q1:slot-2', 1, 2, '${S5}', 'first:ctw:s5',
     'ctw_slot', false, null, false, false, true, null, null, '2026-01-21T10:00:00Z'),
    ('reading_independent', 'ctw', '${CTW_ITEM}', 'ctw-q1', 'q:ctw-q1',
     'q:ctw-q1:slot-2', 1, 2, '${S6}', 'first:ctw:s6',
     'ctw_slot', false, null, false, true, true, null, 'later', '2026-01-22T10:00:00Z'),

    -- Later attempt by S1. The first-scope query must ignore it.
    ('reading_independent', 'ctw', '${CTW_ITEM}', 'ctw-q1', 'q:ctw-q1',
     'q:ctw-q1:slot-2', 1, 2, '${S1}', 'later:ctw:s1',
     'ctw_slot', true, false, true, true, true, 'wrld', 'wrld', '2026-02-10T10:00:00Z'),
    ('reading_wrongbook', 'ctw', '${CTW_ITEM}', 'ctw-q1', 'q:ctw-q1',
     'q:ctw-q1:slot-2', 1, 2, '${S3}', 'correction:ctw:s3',
     'ctw_slot', true, false, true, true, true, 'correction', 'correction', '2026-02-12T10:00:00Z'),

    -- RDL options. Correct options are excluded from wrong-answer groups.
    ('reading_independent', 'rdl', '${RDL_ITEM}', 'rdl-q1', 'q:rdl-q1',
     'q:rdl-q1', 1, 1, '${S1}', 'first:rdl:s1',
     'option', true, false, true, true, true, 'opt-b', 'opt-b', '2026-01-08T10:00:00Z'),
    ('reading_independent', 'rdl', '${RDL_ITEM}', 'rdl-q2', 'q:rdl-q2',
     'q:rdl-q2', 2, 2, '${S1}', 'first:rdl:s1',
     'option', true, true, true, true, true, 'opt-c', 'opt-c', '2026-01-08T10:00:00Z'),
    ('reading_independent', 'rdl', '${RDL_ITEM}', 'rdl-q1', 'q:rdl-q1',
     'q:rdl-q1', 1, 1, '${S2}', 'first:rdl:s2',
     'option', true, false, true, true, true, 'opt-b', 'opt-b', '2026-01-09T10:00:00Z'),
    ('reading_independent', 'rdl', '${RDL_ITEM}', 'rdl-q2', 'q:rdl-q2',
     'q:rdl-q2', 2, 2, '${S2}', 'first:rdl:s2',
     'option', true, false, true, true, true, 'opt-a', 'opt-a', '2026-01-09T10:00:00Z'),

    -- RAP Q1: first material answers, a later answer and specialty answers.
    ('reading_independent', 'rap', '${RAP_ITEM}', 'rap-q1', 'q:rap-q1',
     'q:rap-q1', 1, 1, '${S1}', 'first:rap:s1',
     'option', true, false, true, true, true, 'opt-b', 'opt-b', '2026-01-10T10:00:00Z'),
    ('reading_independent', 'rap', '${RAP_ITEM}', 'rap-q1', 'q:rap-q1',
     'q:rap-q1', 1, 1, '${S2}', 'first:rap:s2',
     'option', true, false, true, true, true, 'opt-c', 'opt-c', '2026-01-11T10:00:00Z'),
    ('reading_independent', 'rap', '${RAP_ITEM}', 'rap-q1', 'q:rap-q1',
     'q:rap-q1', 1, 1, '${S3}', 'first:rap:s3',
     'option', true, true, true, true, true, 'opt-a', 'opt-a', '2026-01-12T10:00:00Z'),
    ('reading_independent', 'rap', '${RAP_ITEM}', 'rap-q1', 'q:rap-q1',
     'q:rap-q1', 1, 1, '${S4}', 'first:rap:s4',
     'option', true, false, true, true, true, 'opt-b', 'opt-b', '2026-01-13T10:00:00Z'),
    ('reading_independent', 'rap', '${RAP_ITEM}', 'rap-q1', 'q:rap-q1',
     'q:rap-q1', 1, 1, '${S5}', 'first:rap:s5',
     'option', true, true, true, true, true, 'opt-a', 'opt-a', '2026-01-14T10:00:00Z'),
    ('reading_independent', 'rap', '${RAP_ITEM}', 'rap-q1', 'q:rap-q1',
     'q:rap-q1', 1, 1, '${S1}', 'later:rap:s1',
     'option', true, true, true, true, true, 'opt-a', 'opt-a', '2026-02-10T10:00:00Z'),
    ('rap_category', 'rap', '${RAP_ITEM}', 'rap-q1', 'q:rap-q1',
     'q:rap-q1', 1, 1, '${S1}', 'specialty:rap:s1',
     'option', true, false, true, true, true, 'opt-d', 'opt-d', '2026-02-11T10:00:00Z'),
    ('rap_category', 'rap', '${RAP_ITEM}', 'rap-q1', 'q:rap-q1',
     'q:rap-q1', 1, 1, '${S2}', 'specialty:rap:s2',
     'option', true, false, true, true, true, 'opt-b', 'opt-b', '2026-02-11T10:00:00Z'),

    -- RAP Q2 (category 推断题), five valid students, 3 correct.
    ('reading_independent', 'rap', '${RAP_ITEM}', 'rap-q2', 'q:rap-q2',
     'q:rap-q2', 2, 2, '${S1}', 'first:rap:s1',
     'option', true, true, true, true, true, 'opt-a', 'opt-a', '2026-01-10T10:00:00Z'),
    ('reading_independent', 'rap', '${RAP_ITEM}', 'rap-q2', 'q:rap-q2',
     'q:rap-q2', 2, 2, '${S2}', 'first:rap:s2',
     'option', true, false, true, true, true, 'opt-b', 'opt-b', '2026-01-11T10:00:00Z'),
    ('reading_independent', 'rap', '${RAP_ITEM}', 'rap-q2', 'q:rap-q2',
     'q:rap-q2', 2, 2, '${S3}', 'first:rap:s3',
     'option', true, true, true, true, true, 'opt-a', 'opt-a', '2026-01-12T10:00:00Z'),
    ('reading_independent', 'rap', '${RAP_ITEM}', 'rap-q2', 'q:rap-q2',
     'q:rap-q2', 2, 2, '${S4}', 'first:rap:s4',
     'option', true, true, true, true, true, 'opt-a', 'opt-a', '2026-01-13T10:00:00Z'),
    ('reading_independent', 'rap', '${RAP_ITEM}', 'rap-q2', 'q:rap-q2',
     'q:rap-q2', 2, 2, '${S5}', 'first:rap:s5',
     'option', true, false, true, true, true, 'opt-b', 'opt-b', '2026-01-14T10:00:00Z'),

    -- RAP Q3 (category 推断题), five students, all wrong: rank 1.
    ('reading_independent', 'rap', '${RAP_ITEM_2}', 'rap-q3', 'q:rap-q3',
     'q:rap-q3', 1, 1, '${S1}', 'q3:s1',
     'option', true, false, true, true, true, 'opt-b', 'opt-b', '2026-01-15T10:00:00Z'),
    ('reading_independent', 'rap', '${RAP_ITEM_2}', 'rap-q3', 'q:rap-q3',
     'q:rap-q3', 1, 1, '${S2}', 'q3:s2',
     'option', true, false, true, true, true, 'opt-c', 'opt-c', '2026-01-15T10:00:00Z'),
    ('reading_independent', 'rap', '${RAP_ITEM_2}', 'rap-q3', 'q:rap-q3',
     'q:rap-q3', 1, 1, '${S3}', 'q3:s3',
     'option', true, false, true, true, true, 'opt-a', 'opt-a', '2026-01-15T10:00:00Z'),
    ('reading_independent', 'rap', '${RAP_ITEM_2}', 'rap-q3', 'q:rap-q3',
     'q:rap-q3', 1, 1, '${S4}', 'q3:s4',
     'option', true, false, true, true, true, 'opt-b', 'opt-b', '2026-01-15T10:00:00Z'),
    ('reading_independent', 'rap', '${RAP_ITEM_2}', 'rap-q3', 'q:rap-q3',
     'q:rap-q3', 1, 1, '${S5}', 'q3:s5',
     'option', true, false, true, true, true, 'opt-c', 'opt-c', '2026-01-15T10:00:00Z'),
    ('rap_category', 'rap', '${RAP_ITEM_2}', 'rap-q3', 'q:rap-q3',
     'q:rap-q3', 1, 1, '${S1}', 'specialty:q3:s1',
     'option', true, true, true, true, true, 'opt-a', 'opt-a', '2026-02-11T10:00:00Z'),

    -- RAP category labels on the question catalogue rows.
    ('reading_independent', 'rap', '${RAP_ITEM}', 'rap-q1', 'q:rap-q1',
     'q:rap-q1:unused', 1, 1, '${S6}', 'empty:rap:s6',
     'option', false, null, true, false, true, null, null, '2026-01-20T10:00:00Z');

  update public.admin_statistics_answer_facts
  set question_category = case
    when question_id in ('rap-q1', 'rap-q2', 'rap-q3') then '推断题'
    else question_category
  end;

  insert into public.admin_statistics_full_set_first_attempts
    (full_set_attempt_id, student_id, full_set_id, completed_at,
     accuracy, total_correct, total_points)
  values
    ('${FS_ATTEMPT_S1}', '${S1}', '${FULL_SET_ID}', '2026-02-01T10:00:00Z', 0.8, 40, 50),
    ('${FS_ATTEMPT_S2}', '${S2}', '${FULL_SET_ID}', '2026-02-02T10:00:00Z', 0.8, 40, 50),
    ('${FS_ATTEMPT_S3}', '${S3}', '${FULL_SET_ID}', '2026-02-03T10:00:00Z', 0.8, 40, 50),
    ('${FS_ATTEMPT_S4}', '${S4}', '${FULL_SET_ID}', '2026-02-04T10:00:00Z', 0.8, 40, 50),
    ('${FS_ATTEMPT_S5}', '${S5}', '${FULL_SET_ID}', '2026-03-05T10:00:00Z', 0.8, 40, 50),
    ('${FS_ATTEMPT_S6}', '${S6}', '${FULL_SET_ID}', '2026-02-06T10:00:00Z', 0.8, 40, 50);

  -- Later Full Set child groups are deliberately present but must never be
  -- joined by the first-set selection.
  insert into public.admin_statistics_full_set_first_group_attempts
    (full_set_attempt_id, occurrence_id, item_id, practice_type,
     effective_correct, effective_total, effective_accuracy, full_set_completed_at)
  values
    ('${FS_LATER_S1}', 'occ-fs-1', 'fs-ctw-1', 'ctw', 10, 10, 1, '2026-03-01T10:00:00Z');

  -- S1: complete set.
  insert into public.admin_statistics_full_set_first_group_attempts
    (full_set_attempt_id, occurrence_id, item_id, practice_type,
     effective_correct, effective_total, effective_accuracy, full_set_completed_at)
  values
    ('${FS_ATTEMPT_S1}', 'occ-fs-1', 'fs-ctw-1', 'ctw', 8, 10, 0.8, '2026-02-01T10:00:00Z'),
    ('${FS_ATTEMPT_S1}', 'occ-fs-2', 'fs-rdl-short', 'rdl', 2, 2, 1, '2026-02-01T10:00:00Z'),
    ('${FS_ATTEMPT_S1}', 'occ-fs-3', 'fs-rap-1', 'rap', 3, 5, 0.6, '2026-02-01T10:00:00Z'),
    ('${FS_ATTEMPT_S1}', 'occ-fs-4', 'fs-ctw-2', 'ctw', 9, 10, 0.9, '2026-02-01T10:00:00Z'),
    ('${FS_ATTEMPT_S1}', 'occ-fs-5', 'fs-rdl-long', 'rdl', 2, 3, 0.666667, '2026-02-01T10:00:00Z'),
    ('${FS_ATTEMPT_S1}', 'occ-fs-6', 'fs-rap-2', 'rap', 4, 5, 0.8, '2026-02-01T10:00:00Z'),
    ('${FS_ATTEMPT_S1}', 'occ-fs-7', 'fs-m2-ctw', 'ctw', 7, 10, 0.7, '2026-02-01T10:00:00Z'),
    ('${FS_ATTEMPT_S1}', 'occ-fs-8', 'fs-m2-rap', 'rap', 3, 5, 0.6, '2026-02-01T10:00:00Z');

  -- S2: missing RAP-2 group; RAP type must be invalid.
  insert into public.admin_statistics_full_set_first_group_attempts
    (full_set_attempt_id, occurrence_id, item_id, practice_type,
     effective_correct, effective_total, effective_accuracy, full_set_completed_at)
  values
    ('${FS_ATTEMPT_S2}', 'occ-fs-1', 'fs-ctw-1', 'ctw', 7, 10, 0.7, '2026-02-02T10:00:00Z'),
    ('${FS_ATTEMPT_S2}', 'occ-fs-2', 'fs-rdl-short', 'rdl', 1, 2, 0.5, '2026-02-02T10:00:00Z'),
    ('${FS_ATTEMPT_S2}', 'occ-fs-3', 'fs-rap-1', 'rap', 2, 5, 0.4, '2026-02-02T10:00:00Z'),
    ('${FS_ATTEMPT_S2}', 'occ-fs-4', 'fs-ctw-2', 'ctw', 6, 10, 0.6, '2026-02-02T10:00:00Z'),
    ('${FS_ATTEMPT_S2}', 'occ-fs-5', 'fs-rdl-long', 'rdl', 1, 3, 0.333333, '2026-02-02T10:00:00Z'),
    ('${FS_ATTEMPT_S2}', 'occ-fs-7', 'fs-m2-ctw', 'ctw', 5, 10, 0.5, '2026-02-02T10:00:00Z'),
    ('${FS_ATTEMPT_S2}', 'occ-fs-8', 'fs-m2-rap', 'rap', 2, 5, 0.4, '2026-02-02T10:00:00Z');

  -- S3: duplicate CTW-1 group; CTW type must be invalid.
  insert into public.admin_statistics_full_set_first_group_attempts
    (full_set_attempt_id, occurrence_id, item_id, practice_type,
     effective_correct, effective_total, effective_accuracy, full_set_completed_at)
  values
    ('${FS_ATTEMPT_S3}', 'occ-fs-1', 'fs-ctw-1', 'ctw', 8, 10, 0.8, '2026-02-03T10:00:00Z'),
    ('${FS_ATTEMPT_S3}', 'occ-fs-1', 'fs-ctw-1', 'ctw', 8, 10, 0.8, '2026-02-03T10:00:00Z'),
    ('${FS_ATTEMPT_S3}', 'occ-fs-2', 'fs-rdl-short', 'rdl', 2, 2, 1, '2026-02-03T10:00:00Z'),
    ('${FS_ATTEMPT_S3}', 'occ-fs-3', 'fs-rap-1', 'rap', 4, 5, 0.8, '2026-02-03T10:00:00Z'),
    ('${FS_ATTEMPT_S3}', 'occ-fs-4', 'fs-ctw-2', 'ctw', 9, 10, 0.9, '2026-02-03T10:00:00Z'),
    ('${FS_ATTEMPT_S3}', 'occ-fs-5', 'fs-rdl-long', 'rdl', 3, 3, 1, '2026-02-03T10:00:00Z'),
    ('${FS_ATTEMPT_S3}', 'occ-fs-6', 'fs-rap-2', 'rap', 5, 5, 1, '2026-02-03T10:00:00Z'),
    ('${FS_ATTEMPT_S3}', 'occ-fs-7', 'fs-m2-ctw', 'ctw', 10, 10, 1, '2026-02-03T10:00:00Z'),
    ('${FS_ATTEMPT_S3}', 'occ-fs-8', 'fs-m2-rap', 'rap', 5, 5, 1, '2026-02-03T10:00:00Z');

  -- S4: RDL short total does not match expected points; RDL must be invalid.
  insert into public.admin_statistics_full_set_first_group_attempts
    (full_set_attempt_id, occurrence_id, item_id, practice_type,
     effective_correct, effective_total, effective_accuracy, full_set_completed_at)
  values
    ('${FS_ATTEMPT_S4}', 'occ-fs-1', 'fs-ctw-1', 'ctw', 9, 10, 0.9, '2026-02-04T10:00:00Z'),
    ('${FS_ATTEMPT_S4}', 'occ-fs-2', 'fs-rdl-short', 'rdl', 1, 1, 1, '2026-02-04T10:00:00Z'),
    ('${FS_ATTEMPT_S4}', 'occ-fs-3', 'fs-rap-1', 'rap', 5, 5, 1, '2026-02-04T10:00:00Z'),
    ('${FS_ATTEMPT_S4}', 'occ-fs-4', 'fs-ctw-2', 'ctw', 9, 10, 0.9, '2026-02-04T10:00:00Z'),
    ('${FS_ATTEMPT_S4}', 'occ-fs-5', 'fs-rdl-long', 'rdl', 3, 3, 1, '2026-02-04T10:00:00Z'),
    ('${FS_ATTEMPT_S4}', 'occ-fs-6', 'fs-rap-2', 'rap', 5, 5, 1, '2026-02-04T10:00:00Z'),
    ('${FS_ATTEMPT_S4}', 'occ-fs-7', 'fs-m2-ctw', 'ctw', 10, 10, 1, '2026-02-04T10:00:00Z'),
    ('${FS_ATTEMPT_S4}', 'occ-fs-8', 'fs-m2-rap', 'rap', 5, 5, 1, '2026-02-04T10:00:00Z');

  -- S5 is outside the February range.
  insert into public.admin_statistics_full_set_first_group_attempts
    (full_set_attempt_id, occurrence_id, item_id, practice_type,
     effective_correct, effective_total, effective_accuracy, full_set_completed_at)
  values
    ('${FS_ATTEMPT_S5}', 'occ-fs-1', 'fs-ctw-1', 'ctw', 10, 10, 1, '2026-03-05T10:00:00Z'),
    ('${FS_ATTEMPT_S5}', 'occ-fs-2', 'fs-rdl-short', 'rdl', 2, 2, 1, '2026-03-05T10:00:00Z'),
    ('${FS_ATTEMPT_S5}', 'occ-fs-3', 'fs-rap-1', 'rap', 5, 5, 1, '2026-03-05T10:00:00Z'),
    ('${FS_ATTEMPT_S5}', 'occ-fs-4', 'fs-ctw-2', 'ctw', 10, 10, 1, '2026-03-05T10:00:00Z'),
    ('${FS_ATTEMPT_S5}', 'occ-fs-5', 'fs-rdl-long', 'rdl', 3, 3, 1, '2026-03-05T10:00:00Z'),
    ('${FS_ATTEMPT_S5}', 'occ-fs-6', 'fs-rap-2', 'rap', 5, 5, 1, '2026-03-05T10:00:00Z'),
    ('${FS_ATTEMPT_S5}', 'occ-fs-7', 'fs-m2-ctw', 'ctw', 10, 10, 1, '2026-03-05T10:00:00Z'),
    ('${FS_ATTEMPT_S5}', 'occ-fs-8', 'fs-m2-rap', 'rap', 5, 5, 1, '2026-03-05T10:00:00Z');

  -- S6: an extra CTW group makes the CTW type invalid; RDL/RAP stay valid.
  insert into public.admin_statistics_full_set_first_group_attempts
    (full_set_attempt_id, occurrence_id, item_id, practice_type,
     effective_correct, effective_total, effective_accuracy, full_set_completed_at)
  values
    ('${FS_ATTEMPT_S6}', 'occ-fs-1', 'fs-ctw-1', 'ctw', 8, 10, 0.8, '2026-02-06T10:00:00Z'),
    ('${FS_ATTEMPT_S6}', 'occ-fs-2', 'fs-rdl-short', 'rdl', 2, 2, 1, '2026-02-06T10:00:00Z'),
    ('${FS_ATTEMPT_S6}', 'occ-fs-3', 'fs-rap-1', 'rap', 3, 5, 0.6, '2026-02-06T10:00:00Z'),
    ('${FS_ATTEMPT_S6}', 'occ-fs-4', 'fs-ctw-2', 'ctw', 9, 10, 0.9, '2026-02-06T10:00:00Z'),
    ('${FS_ATTEMPT_S6}', 'occ-fs-5', 'fs-rdl-long', 'rdl', 3, 3, 1, '2026-02-06T10:00:00Z'),
    ('${FS_ATTEMPT_S6}', 'occ-fs-6', 'fs-rap-2', 'rap', 5, 5, 1, '2026-02-06T10:00:00Z'),
    ('${FS_ATTEMPT_S6}', 'occ-fs-7', 'fs-m2-ctw', 'ctw', 10, 10, 1, '2026-02-06T10:00:00Z'),
    ('${FS_ATTEMPT_S6}', 'occ-fs-8', 'fs-m2-rap', 'rap', 5, 5, 1, '2026-02-06T10:00:00Z'),
    ('${FS_ATTEMPT_S6}', 'occ-extra-ctw', 'fs-ctw-1', 'ctw', 10, 10, 1, '2026-02-06T10:00:00Z');
`;

const number = (value) => Number(value);
const rows = async (db, sql, params) => (await db.query(sql, params)).rows;

async function createDatabase() {
  const db = new PGlite();
  await db.exec(fixtureSql);
  await db.exec(phase5Sql);
  return db;
}

test("Phase 5 migration guard checks actual referenced columns", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;

      create table public.reading_logical_items (
        logical_item_id text primary key,
        module text not null,
        scored_item_count integer not null default 0
      );
      create table public.reading_source_occurrences (
        occurrence_id text primary key,
        logical_item_id text not null,
        source_label text not null,
        occurrence_date date not null,
        source_module text not null,
        source_order integer not null,
        source_question_start integer not null,
        source_question_end integer not null
      );
      create table public.reading_questions (
        question_id text primary key
      );
      create table public.admin_statistics_students (
        student_id uuid primary key,
        full_name text,
        email text
      );
      create table public.admin_statistics_group_first_attempts (
        group_attempt_id text primary key,
        student_id uuid not null,
        item_id text not null,
        practice_type text not null,
        source_kind text not null,
        completed_at timestamptz,
        elapsed_seconds integer,
        elapsed_seconds_complete boolean not null default false
      );
      create table public.admin_statistics_answer_facts (
        student_id uuid not null,
        item_id text not null,
        group_attempt_id text not null,
        question_id text not null,
        question_identity text not null,
        point_identity text not null,
        question_order integer,
        point_order integer,
        practice_type text not null,
        source_kind text not null,
        is_valid_sample boolean not null,
        is_correct boolean,
        is_graded boolean not null default true,
        is_answered boolean not null default true,
        identity_reliable boolean not null default true,
        answer_group_key text,
        raw_answer text,
        question_category text,
        group_completed_at timestamptz
      );
      create table public.admin_statistics_full_set_first_attempts (
        full_set_attempt_id uuid primary key,
        student_id uuid not null,
        full_set_id text,
        completed_at timestamptz
      );
      create table public.admin_statistics_full_set_first_group_attempts (
        full_set_attempt_id uuid not null,
        occurrence_id text not null,
        item_id text not null,
        practice_type text not null,
        effective_correct integer,
        effective_total integer,
        effective_accuracy numeric
      );

      create or replace function public.admin_stats_group_activity(
        uuid[], text[], text[], text[], date, date, text, integer, integer
      ) returns table (item_id text) language sql as 'select null::text where false';
      create or replace function public.admin_stats_question_performance(
        uuid[], text[], text[], text[], date, date, text, boolean, text[]
      ) returns table (item_id text) language sql as 'select null::text where false';
      create or replace function public.admin_stats_full_set_ranking(
        text[], date, date, text, boolean, integer, integer, integer
      ) returns table (full_set_id text) language sql as 'select null::text where false';
      create or replace function public.admin_stats_full_set_type_performance(
        text[], date, date
      ) returns table (practice_type text) language sql as 'select null::text where false';
    `);

    await assert.rejects(
      () => db.exec(phase5Sql),
      /TPS_ADMIN_STATS_PHASE5_REQUIRED_COLUMN_MISSING/
    );
  } finally {
    await db.close();
  }
});

test("Phase 5 Reading detail RPCs keep point identity and cross-source first practice exact", async (t) => {
  const db = await createDatabase();
  t.after(() => db.close());

  await t.test("material first elapsed time never substitutes a later attempt", async () => {
    const allTime = (await rows(
      db,
      "select * from public.admin_stats_reading_material_first_elapsed($1, $2, null, null)",
      [CTW_ITEM, "ctw"]
    ))[0];
    assert.equal(number(allTime.first_timed_students), 5);
    assert.equal(number(allTime.first_elapsed_seconds), 1600);
    assert.equal(number(allTime.first_average_elapsed_seconds), 320);

    const january = (await rows(
      db,
      "select * from public.admin_stats_reading_material_first_elapsed($1, $2, '2026-01-01', '2026-01-31')",
      [CTW_ITEM, "ctw"]
    ))[0];
    assert.equal(number(january.first_timed_students), 4);
    assert.equal(number(january.first_elapsed_seconds), 1300);
    assert.equal(number(january.first_average_elapsed_seconds), 325);

    const february = (await rows(
      db,
      "select * from public.admin_stats_reading_material_first_elapsed($1, $2, '2026-02-01', '2026-02-28')",
      [CTW_ITEM, "ctw"]
    ))[0];
    assert.equal(number(february.first_timed_students), 1);
    assert.equal(number(february.first_elapsed_seconds), 300);
  });

  await t.test("CTW slot detail uses the material first attempt and keeps slots separate", async () => {
    const slotTwo = (await rows(
      db,
      `select * from public.admin_stats_reading_question_detail(
        $1, $2, 'ctw', 'material', null, null, null, 5
      )`,
      [CTW_ITEM, "q:ctw-q1:slot-2"]
    ))[0];
    assert.equal(slotTwo.sample_context, "material");
    assert.equal(slotTwo.question_identity, "q:ctw-q1");
    assert.equal(number(slotTwo.valid_answers), 4);
    assert.equal(number(slotTwo.correct_answers), 1);
    assert.equal(number(slotTwo.wrong_answers), 3);
    assert.equal(number(slotTwo.student_count), 4);
    assert.equal(number(slotTwo.answer_rows), 6);
    assert.equal(number(slotTwo.unanswered_answers), 1);
    assert.equal(number(slotTwo.ungraded_answers), 2);
    assert.equal(number(slotTwo.unparseable_wrong_answers), 0);
    assert.equal(number(slotTwo.first_sample_students), 6);
    assert.equal(number(slotTwo.accuracy), 0.25);

    const slotThree = (await rows(
      db,
      `select * from public.admin_stats_reading_question_detail(
        $1, $2, 'ctw', 'material', null, null, null, 5
      )`,
      [CTW_ITEM, "q:ctw-q1:slot-3"]
    ))[0];
    assert.equal(number(slotThree.valid_answers), 2);
    assert.equal(number(slotThree.correct_answers), 1);
    assert.equal(number(slotThree.unparseable_wrong_answers), 1);
  });

  await t.test("material first detail never uses a later or Full Set replacement", async () => {
    const january = (await rows(
      db,
      `select * from public.admin_stats_reading_question_detail(
        $1, $2, 'ctw', 'material', null, '2026-01-01', '2026-01-31', 5
      )`,
      [CTW_ITEM, "q:ctw-q1:slot-2"]
    ))[0];
    assert.equal(number(january.valid_answers), 3);
    assert.equal(number(january.correct_answers), 1);
    assert.equal(number(january.first_sample_students), 5);

    const february = (await rows(
      db,
      `select * from public.admin_stats_reading_question_detail(
        $1, $2, 'ctw', 'material', null, '2026-02-01', '2026-02-28', 5
      )`,
      [CTW_ITEM, "q:ctw-q1:slot-2"]
    ))[0];
    assert.equal(number(february.valid_answers), 1);
    assert.equal(number(february.correct_answers), 0);
    assert.equal(number(february.first_sample_students), 1);
  });

  await t.test("error groups remove correct, unparseable and correction answers before paging", async () => {
    const all = await rows(
      db,
      `select * from public.admin_stats_reading_error_answers(
        $1, $2, 'ctw', 'material', null, null, null, 'all', true, 1, 10
      )`,
      [CTW_ITEM, "q:ctw-q1:slot-2"]
    );
    assert.deepEqual(
      all.map((row) => [row.answer_group_key, number(row.answer_count), number(row.student_count)]),
      [
        ["wrold", 2, 2],
        ["world", 1, 1],
        ["wrld", 1, 1]
      ]
    );
    assert.ok(all.every((row) => row.answer_group_key !== "hello"));
    assert.ok(all.every((row) => row.answer_group_key !== "correction"));
    assert.ok(all.every((row) => number(row.participant_count) === 4));

    const first = await rows(
      db,
      `select * from public.admin_stats_reading_error_answers(
        $1, $2, 'ctw', 'material', null, null, null, 'first', true, 1, 10
      )`,
      [CTW_ITEM, "q:ctw-q1:slot-2"]
    );
    assert.deepEqual(
      first.map((row) => [row.answer_group_key, number(row.answer_count), number(row.student_count)]),
      [
        ["wrold", 2, 2],
        ["world", 1, 1]
      ]
    );
    assert.equal(number(first[0].participant_count), 4);
  });

  await t.test("error group pagination counts the filtered groups only", async () => {
    const pageOne = await rows(
      db,
      `select * from public.admin_stats_reading_error_answers(
        $1, $2, 'ctw', 'material', null, null, null, 'all', true, 1, 1
      )`,
      [CTW_ITEM, "q:ctw-q1:slot-2"]
    );
    assert.equal(pageOne.length, 1);
    assert.equal(number(pageOne[0].total_count), 3);

    const pageTwo = await rows(
      db,
      `select * from public.admin_stats_reading_error_answers(
        $1, $2, 'ctw', 'material', null, null, null, 'all', true, 2, 1
      )`,
      [CTW_ITEM, "q:ctw-q1:slot-2"]
    );
    assert.equal(pageTwo.length, 1);
    assert.equal(number(pageTwo[0].total_count), 3);

    const students = await rows(
      db,
      `select * from public.admin_stats_reading_error_answer_students(
        $1, $2, 'ctw', 'wrold', 'material', null, null, null, 'all', true, 1, 20
      )`,
      [CTW_ITEM, "q:ctw-q1:slot-2"]
    );
    assert.equal(students.length, 2);
    assert.equal(number(students[0].total_count), 2);
    assert.ok(students.every((row) => number(row.submit_count) === 1));
  });

  await t.test("RAP material first scope differs from the category scope", async () => {
    const material = (await rows(
      db,
      `select * from public.admin_stats_reading_question_detail(
        $1, $2, 'rap', 'material', null, null, null, 5
      )`,
      [RAP_ITEM, "q:rap-q1"]
    ))[0];
    assert.equal(material.sample_context, "material");
    assert.equal(number(material.valid_answers), 5);
    assert.equal(number(material.correct_answers), 2);
    assert.equal(number(material.wrong_answers), 3);
    assert.equal(number(material.student_count), 5);
    assert.equal(number(material.accuracy), 0.4);
    assert.equal(material.accuracy_rank, null);
    assert.equal(number(material.first_sample_students), 5);

    const category = (await rows(
      db,
      `select * from public.admin_stats_reading_question_detail(
        $1, $2, 'rap', 'rap_category', '推断题', null, null, 5
      )`,
      [RAP_ITEM, "q:rap-q1"]
    ))[0];
    assert.equal(category.sample_context, "rap_category");
    assert.equal(category.category, "推断题");
    assert.equal(number(category.valid_answers), 8);
    assert.equal(number(category.correct_answers), 3);
    assert.equal(number(category.student_count), 5);
    assert.equal(number(category.accuracy), 0.375);
    assert.equal(number(category.accuracy_rank), 2);
    assert.equal(category.first_sample_students, null);

    const mismatchedCategory = (await rows(
      db,
      `select * from public.admin_stats_reading_question_detail(
        $1, $2, 'rap', 'rap_category', '词汇题', null, null, 5
      )`,
      [RAP_ITEM, "q:rap-q1"]
    ))[0];
    assert.equal(number(mismatchedCategory.valid_answers), 0);
    assert.equal(mismatchedCategory.accuracy_rank, null);
  });

  await t.test("RAP error all includes specialty while first stays on material first answers", async () => {
    const all = await rows(
      db,
      `select * from public.admin_stats_reading_error_answers(
        $1, $2, 'rap', 'material', null, null, null, 'all', true, 1, 10
      )`,
      [RAP_ITEM, "q:rap-q1"]
    );
    const allByKey = new Map(
      all.map((row) => [row.answer_group_key, number(row.student_count)])
    );
    assert.equal(allByKey.get("opt-b"), 3);
    assert.equal(allByKey.get("opt-c"), 1);
    assert.equal(allByKey.get("opt-d"), 1);
    assert.equal(number(all[0].participant_count), 5);

    const first = await rows(
      db,
      `select * from public.admin_stats_reading_error_answers(
        $1, $2, 'rap', 'material', null, null, null, 'first', true, 1, 10
      )`,
      [RAP_ITEM, "q:rap-q1"]
    );
    const firstByKey = new Map(
      first.map((row) => [row.answer_group_key, number(row.student_count)])
    );
    assert.equal(firstByKey.get("opt-b"), 2);
    assert.equal(firstByKey.get("opt-c"), 1);
    assert.equal(firstByKey.get("opt-d"), undefined);
    assert.equal(number(first[0].participant_count), 5);

    const category = await rows(
      db,
      `select * from public.admin_stats_reading_error_answers(
        $1, $2, 'rap', 'rap_category', '推断题', null, null, 'all', true, 1, 10
      )`,
      [RAP_ITEM, "q:rap-q1"]
    );
    const categoryByKey = new Map(
      category.map((row) => [row.answer_group_key, number(row.student_count)])
    );
    assert.equal(categoryByKey.get("opt-b"), 3);
    assert.equal(categoryByKey.get("opt-d"), 1);
  });

  await t.test("RDL option error groups keep real option identity", async () => {
    const questionOne = await rows(
      db,
      `select * from public.admin_stats_reading_error_answers(
        $1, $2, 'rdl', 'material', null, null, null, 'all', true, 1, 10
      )`,
      [RDL_ITEM, "q:rdl-q1"]
    );
    assert.deepEqual(
      questionOne.map((row) => [row.answer_group_key, number(row.answer_count)]),
      [["opt-b", 2]]
    );

    const questionTwo = await rows(
      db,
      `select * from public.admin_stats_reading_error_answers(
        $1, $2, 'rdl', 'material', null, null, null, 'all', true, 1, 10
      )`,
      [RDL_ITEM, "q:rdl-q2"]
    );
    assert.deepEqual(
      questionTwo.map((row) => [row.answer_group_key, number(row.answer_count)]),
      [["opt-a", 1]]
    );
  });

  await t.test("points with no first sample or no wrong answers stay explicit", async () => {
    const noFirstSample = (await rows(
      db,
      `select * from public.admin_stats_reading_question_detail(
        $1, $2, 'rap', 'material', null, '2026-04-01', '2026-04-30', 5
      )`,
      [RAP_ITEM, "q:rap-q1"]
    ))[0];
    assert.equal(noFirstSample.sample_context, "material");
    assert.equal(number(noFirstSample.valid_answers), 0);
    assert.equal(number(noFirstSample.first_sample_students), 0);
    assert.equal(number(noFirstSample.answer_rows), 0);
    assert.equal(noFirstSample.accuracy, null);
    assert.equal(noFirstSample.accuracy_rank, null);

    const noWrong = await rows(
      db,
      `select * from public.admin_stats_reading_error_answers(
        $1, $2, 'ctw', 'material', null, null, null, 'all', true, 1, 10
      )`,
      [CTW_ITEM, "q:ctw-q1:slot-1"]
    );
    assert.equal(noWrong.length, 0);

    const noAttempts = await rows(
      db,
      `select * from public.admin_stats_reading_full_set_groups(
        $1, '2026-04-01', '2026-04-30'
      )`,
      [FULL_SET_ID]
    );
    assert.equal(noAttempts.length, 8);
    assert.ok(noAttempts.every((row) => number(row.first_set_students) === 0));
    assert.ok(noAttempts.every((row) => number(row.type_valid_students) === 0));
    assert.ok(noAttempts.every((row) => number(row.valid_students) === 0));
    assert.ok(noAttempts.every((row) => row.accuracy === null));
  });

  await t.test("Full Set groups use the first complete set child groups only", async () => {
    const february = await rows(
      db,
      `select * from public.admin_stats_reading_full_set_groups(
        $1, '2026-02-01', '2026-02-28'
      )`,
      [FULL_SET_ID]
    );
    assert.equal(february.length, 8);
    assert.deepEqual(
      february.map((row) => [row.source_module, number(row.source_order), row.item_id]),
      [
        ["m1", 1, "fs-ctw-1"],
        ["m1", 2, "fs-rdl-short"],
        ["m1", 3, "fs-rap-1"],
        ["m1", 4, "fs-ctw-2"],
        ["m1", 5, "fs-rdl-long"],
        ["m1", 6, "fs-rap-2"],
        ["m2", 1, "fs-m2-ctw"],
        ["m2", 2, "fs-m2-rap"]
      ]
    );

    const byOccurrence = new Map(february.map((row) => [row.occurrence_id, row]));
    assert.equal(number(byOccurrence.get("occ-fs-1").first_set_students), 5);
    assert.equal(number(byOccurrence.get("occ-fs-1").type_valid_students), 3);
    assert.equal(number(byOccurrence.get("occ-fs-1").valid_students), 3);
    assert.equal(number(byOccurrence.get("occ-fs-1").correct_points), 24);
    assert.equal(number(byOccurrence.get("occ-fs-1").total_points), 30);
    assert.equal(number(byOccurrence.get("occ-fs-1").accuracy), 0.8);

    assert.equal(number(byOccurrence.get("occ-fs-3").type_valid_students), 4);
    assert.equal(number(byOccurrence.get("occ-fs-6").valid_students), 4);
    assert.equal(number(byOccurrence.get("occ-fs-2").type_valid_students), 4);
    assert.equal(number(byOccurrence.get("occ-fs-5").valid_students), 4);

    const allTime = await rows(
      db,
      `select * from public.admin_stats_reading_full_set_groups($1, null, null)`,
      [FULL_SET_ID]
    );
    assert.equal(number(allTime[0].first_set_students), 6);
    assert.equal(number(allTime[0].type_valid_students), 4);
  });

  await t.test("Phase 5 functions are stable security invoker and service_role only", async () => {
    const functions = await rows(
      db,
      `select p.proname, p.prosecdef, p.provolatile, p.proconfig,
              has_function_privilege('service_role', p.oid, 'EXECUTE') as service_ok,
              has_function_privilege('anon', p.oid, 'EXECUTE') as anon_ok,
              has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_ok
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in (
           'admin_stats_reading_material_first_elapsed',
           'admin_stats_reading_question_detail',
           'admin_stats_reading_error_answers',
           'admin_stats_reading_error_answer_students',
           'admin_stats_reading_full_set_groups'
         )
       order by p.proname`
    );
    assert.equal(functions.length, 5);
    for (const row of functions) {
      assert.equal(row.prosecdef, false, `${row.proname} security invoker`);
      assert.equal(row.provolatile, "s", `${row.proname} stable`);
      assert.ok(
        (row.proconfig ?? []).some((entry) => entry.startsWith("search_path=")),
        `${row.proname} empty search_path`
      );
      assert.equal(row.service_ok, true, `${row.proname} service_role`);
      assert.equal(row.anon_ok, false, `${row.proname} anon`);
      assert.equal(row.auth_ok, false, `${row.proname} authenticated`);
    }
  });
});
