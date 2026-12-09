const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { PGlite } = require("@electric-sql/pglite");

const ROOT = path.resolve(__dirname, "..");
const migration = fs.readFileSync(
  path.join(ROOT, "supabase/admin_statistics_phase4_reading_20261205.sql"),
  "utf8"
);

const fixtureSql = `
  create role anon;
  create role authenticated;
  create role service_role bypassrls;

  create table public.reading_logical_items (
    logical_item_id text primary key,
    module text not null,
    title text,
    first_seen_date date,
    first_seen_source_label text,
    first_seen_source_order integer,
    catalog_category text,
    catalog_search_text text,
    is_active boolean not null default true,
    question_count integer not null default 0,
    scored_item_count integer not null default 0
  );

  create table public.reading_source_occurrences (
    occurrence_id text primary key,
    logical_item_id text not null,
    occurrence_date date not null,
    source_label text not null
  );

  create table public.reading_questions (
    question_id text primary key,
    logical_item_id text not null,
    module text not null,
    question_order integer,
    question_category text,
    material_id text,
    stem text
  );

  create table public.reading_materials (
    material_id text primary key,
    material_type text,
    instruction text
  );

  create table public.admin_statistics_group_first_attempts (
    student_id text not null,
    item_id text not null,
    practice_type text not null,
    source_kind text not null,
    completed_at timestamptz,
    effective_correct integer,
    effective_total integer,
    effective_accuracy numeric
  );

  create table public.admin_statistics_full_set_attempts (
    full_set_attempt_id uuid primary key,
    student_id text not null,
    full_set_id text,
    completed_at timestamptz,
    is_complete boolean not null,
    accuracy numeric,
    total_correct integer,
    total_points integer
  );

  create table public.admin_statistics_full_set_first_attempts (
    full_set_attempt_id uuid primary key,
    student_id text not null,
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

  create table public.admin_statistics_answer_facts (
    source_kind text not null,
    practice_type text not null,
    item_id text not null,
    question_id text not null,
    question_order integer,
    student_id text not null,
    is_valid_sample boolean not null,
    is_correct boolean,
    identity_reliable boolean not null,
    question_category text,
    group_completed_at timestamptz
  );

  -- CTW catalogue: theme A has four materials, theme B is below threshold,
  -- theme C has no attempts.
  insert into public.reading_logical_items
    (logical_item_id, module, title, first_seen_date, catalog_category,
     catalog_search_text, is_active)
  values
    ('ctw-a1', 'ctw', 'A One', '2026-01-01', '主题甲', 'fossil ancient discovery', true),
    ('ctw-a2', 'ctw', 'A Two', '2026-01-02', '主题甲', 'wind turbine energy', true),
    ('ctw-a3', 'ctw', 'A Three', '2026-01-03', '主题甲', 'ocean current', true),
    ('ctw-a4', 'ctw', 'A Four', '2026-01-04', '主题甲', 'volcanic rock', true),
    ('ctw-b1', 'ctw', 'B One', '2026-01-05', '主题乙', 'temporary notice', false),
    ('ctw-c1', 'ctw', 'C One', '2026-01-06', '主题丙', 'unpracticed material', false);

  -- RDL materials: notice has two logical materials, email one.
  insert into public.reading_materials (material_id, material_type, instruction) values
    ('mat-notice', 'notice', 'Read a notice.'),
    ('mat-email', 'email', 'Read an email.');
  insert into public.reading_questions
    (question_id, logical_item_id, module, question_order, material_id, stem)
  values
    ('rdl-q1', 'rdl-1', 'rdl', 1, 'mat-notice', 'RDL one'),
    ('rdl-q2', 'rdl-2', 'rdl', 1, 'mat-notice', 'RDL two'),
    ('rdl-q3', 'rdl-3', 'rdl', 1, 'mat-email', 'RDL three');
  insert into public.reading_logical_items
    (logical_item_id, module, title, first_seen_date, catalog_category,
     catalog_search_text, is_active)
  values
    ('rdl-1', 'rdl', 'Notice One', '2026-01-01', '通知公告', 'library closed Monday', true),
    ('rdl-2', 'rdl', 'Notice Two', '2026-01-02', '通知公告', 'bus schedule update', true),
    ('rdl-3', 'rdl', 'Email One', '2026-01-03', '邮件', 'advisor meeting request', true);

  -- RAP questions: inference (q1, q2), vocabulary (q3, q4), main idea (q5).
  insert into public.reading_logical_items
    (logical_item_id, module, title, first_seen_date, catalog_category,
     catalog_search_text, is_active)
  values
    ('rap-1', 'rap', 'RAP One', '2026-01-01', '艺术人文', 'coral reef inference vocabulary', true),
    ('rap-2', 'rap', 'RAP Two', '2026-01-02', '艺术人文', 'coral bleaching inference vocabulary', true),
    ('rap-3', 'rap', 'RAP Three', '2026-01-03', '心理社会', 'main idea passage', false);
  insert into public.reading_questions
    (question_id, logical_item_id, module, question_order, question_category, stem)
  values
    ('rap-q1', 'rap-1', 'rap', 1, '推断题', 'Inference one'),
    ('rap-q2', 'rap-2', 'rap', 1, '推断题', 'Inference two'),
    ('rap-q3', 'rap-1', 'rap', 2, '词汇题', 'Vocabulary one'),
    ('rap-q4', 'rap-2', 'rap', 2, '词汇题', 'Vocabulary two'),
    ('rap-q5', 'rap-3', 'rap', 1, '主旨题', 'Main idea one');

  insert into public.reading_source_occurrences
    (occurrence_id, logical_item_id, occurrence_date, source_label)
  values
    ('occ-ctw-a1', 'ctw-a1', '2026-01-10', '1.10A'),
    ('occ-ctw-a2', 'ctw-a2', '2026-01-02', '1.2A'),
    ('occ-ctw-a3', 'ctw-a3', '2026-01-03', '1.3A'),
    ('occ-ctw-a4', 'ctw-a4', '2026-01-04', '1.4A'),
    ('occ-ctw-b1', 'ctw-b1', '2026-01-05', '1.5A'),
    ('occ-ctw-c1', 'ctw-c1', '2026-01-06', '1.6A'),
    ('occ-rdl-1', 'rdl-1', '2026-01-11', '1.11A'),
    ('occ-rdl-2', 'rdl-2', '2026-01-02', '1.2A'),
    ('occ-rdl-3', 'rdl-3', '2026-01-03', '1.3A'),
    ('occ-rap-1', 'rap-1', '2026-01-12', '1.12A'),
    ('occ-rap-2', 'rap-2', '2026-01-02', '1.2A'),
    ('occ-rap-3', 'rap-3', '2026-01-03', '1.3A');

  -- Expected Full Set child groups. The expected identity, count and points are
  -- derived from these occurrence rows and scored_item_count, never hardcoded
  -- material counts in the RPC.
  insert into public.reading_logical_items
    (logical_item_id, module, title, first_seen_date, catalog_category,
     catalog_search_text, is_active, scored_item_count)
  values
    ('fs-a-ctw-1', 'ctw', 'FS A CTW 1', '2026-01-01', null, '', true, 1),
    ('fs-a-ctw-2', 'ctw', 'FS A CTW 2', '2026-01-01', null, '', true, 2),
    ('fs-a-rdl', 'rdl', 'FS A RDL', '2026-01-01', null, '', true, 3),
    ('fs-a-rap', 'rap', 'FS A RAP', '2026-01-01', null, '', true, 1),
    ('fs-b-ctw', 'ctw', 'FS B CTW', '2026-02-01', null, '', true, 1),
    ('fs-b-rdl', 'rdl', 'FS B RDL', '2026-02-01', null, '', true, 1),
    ('fs-b-rap', 'rap', 'FS B RAP', '2026-02-01', null, '', true, 1),
    ('fs-c-ctw-1', 'ctw', 'FS C CTW 1', '2026-04-01', null, '', true, 1),
    ('fs-c-ctw-2', 'ctw', 'FS C CTW 2', '2026-04-01', null, '', true, 1),
    ('fs-c-rdl', 'rdl', 'FS C RDL', '2026-04-01', null, '', true, 1),
    ('fs-c-rap', 'rap', 'FS C RAP', '2026-04-01', null, '', true, 1);

  insert into public.reading_source_occurrences
    (occurrence_id, logical_item_id, occurrence_date, source_label)
  values
    ('occ-a-ctw-1', 'fs-a-ctw-1', '2026-01-01', '1.1A'),
    ('occ-a-ctw-2', 'fs-a-ctw-2', '2026-01-01', '1.1A'),
    ('occ-a-rdl', 'fs-a-rdl', '2026-01-01', '1.1A'),
    ('occ-a-rap', 'fs-a-rap', '2026-01-01', '1.1A'),
    ('occ-b-ctw', 'fs-b-ctw', '2026-02-01', '2.1A'),
    ('occ-b-rdl', 'fs-b-rdl', '2026-02-01', '2.1A'),
    ('occ-b-rap', 'fs-b-rap', '2026-02-01', '2.1A'),
    ('occ-c-ctw-1', 'fs-c-ctw-1', '2026-04-01', '4.1A'),
    ('occ-c-ctw-2', 'fs-c-ctw-2', '2026-04-01', '4.1A'),
    ('occ-c-rdl', 'fs-c-rdl', '2026-04-01', '4.1A'),
    ('occ-c-rap', 'fs-c-rap', '2026-04-01', '4.1A');

  -- CTW first attempts. Theme A: a1=2/10, a2=10/10, a3=0/10,
  -- a4=8/8 (four students only). One a1 row comes from a Full Set child group.
  insert into public.admin_statistics_group_first_attempts
    (student_id, item_id, practice_type, source_kind, completed_at,
     effective_correct, effective_total, effective_accuracy)
  values
    ('s1', 'ctw-a1', 'ctw', 'reading_independent', '2026-01-01T10:00:00Z', 0, 2, 0),
    ('s2', 'ctw-a1', 'ctw', 'reading_independent', '2026-01-01T10:00:00Z', 1, 2, 0.5),
    ('s3', 'ctw-a1', 'ctw', 'reading_independent', '2026-01-01T10:00:00Z', 0, 2, 0),
    ('s4', 'ctw-a1', 'ctw', 'reading_independent', '2026-01-01T10:00:00Z', 1, 2, 0.5),
    ('s5', 'ctw-a1', 'ctw', 'reading_full_set', '2026-01-01T10:00:00Z', 0, 2, 0),

    ('s1', 'ctw-a2', 'ctw', 'reading_independent', '2026-01-02T10:00:00Z', 2, 2, 1),
    ('s2', 'ctw-a2', 'ctw', 'reading_independent', '2026-01-02T10:00:00Z', 2, 2, 1),
    ('s3', 'ctw-a2', 'ctw', 'reading_independent', '2026-01-02T10:00:00Z', 2, 2, 1),
    ('s4', 'ctw-a2', 'ctw', 'reading_independent', '2026-01-02T10:00:00Z', 2, 2, 1),
    ('s5', 'ctw-a2', 'ctw', 'reading_independent', '2026-01-02T10:00:00Z', 2, 2, 1),

    ('s1', 'ctw-a3', 'ctw', 'reading_independent', '2026-01-03T10:00:00Z', 1, 2, 0.5),
    ('s2', 'ctw-a3', 'ctw', 'reading_independent', '2026-01-03T10:00:00Z', 1, 2, 0.5),
    ('s3', 'ctw-a3', 'ctw', 'reading_independent', '2026-01-03T10:00:00Z', 0, 2, 0),
    ('s4', 'ctw-a3', 'ctw', 'reading_independent', '2026-01-03T10:00:00Z', 0, 2, 0),
    ('s5', 'ctw-a3', 'ctw', 'reading_independent', '2026-01-03T10:00:00Z', 0, 2, 0),

    ('s1', 'ctw-a4', 'ctw', 'reading_independent', '2026-01-04T10:00:00Z', 2, 2, 1),
    ('s2', 'ctw-a4', 'ctw', 'reading_independent', '2026-01-04T10:00:00Z', 2, 2, 1),
    ('s3', 'ctw-a4', 'ctw', 'reading_independent', '2026-01-04T10:00:00Z', 2, 2, 1),
    ('s4', 'ctw-a4', 'ctw', 'reading_independent', '2026-01-04T10:00:00Z', 2, 2, 1),

    ('s1', 'ctw-b1', 'ctw', 'reading_independent', '2026-02-01T10:00:00Z', 2, 2, 1),
    ('s2', 'ctw-b1', 'ctw', 'reading_independent', '2026-02-01T10:00:00Z', 2, 2, 1),
    ('s3', 'ctw-b1', 'ctw', 'reading_independent', '2026-02-01T10:00:00Z', 2, 2, 1),
    ('s4', 'ctw-b1', 'ctw', 'reading_independent', '2026-02-01T10:00:00Z', 2, 2, 1),

    ('s1', 'rdl-1', 'rdl', 'reading_independent', '2026-01-01T11:00:00Z', 1, 2, 0.5),
    ('s2', 'rdl-1', 'rdl', 'reading_independent', '2026-01-01T11:00:00Z', 1, 2, 0.5),
    ('s3', 'rdl-1', 'rdl', 'reading_independent', '2026-01-01T11:00:00Z', 1, 2, 0.5),
    ('s4', 'rdl-1', 'rdl', 'reading_independent', '2026-01-01T11:00:00Z', 1, 2, 0.5),
    ('s5', 'rdl-1', 'rdl', 'reading_independent', '2026-01-01T11:00:00Z', 1, 2, 0.5),
    ('s1', 'rdl-2', 'rdl', 'reading_independent', '2026-01-02T11:00:00Z', 2, 2, 1),
    ('s2', 'rdl-2', 'rdl', 'reading_independent', '2026-01-02T11:00:00Z', 2, 2, 1),
    ('s3', 'rdl-2', 'rdl', 'reading_independent', '2026-01-02T11:00:00Z', 2, 2, 1),
    ('s4', 'rdl-2', 'rdl', 'reading_independent', '2026-01-02T11:00:00Z', 2, 2, 1),
    ('s5', 'rdl-2', 'rdl', 'reading_independent', '2026-01-02T11:00:00Z', 2, 2, 1);

  -- RAP single-question facts. q1 has five students, plus one duplicate
  -- wrong answer by s1, plus five specialty answers. q2 has four students.
  -- q3 five correct, q4 five wrong (a rank tie), q5 no answers.
  insert into public.admin_statistics_answer_facts
    (source_kind, practice_type, item_id, question_id, question_order, student_id,
     is_valid_sample, is_correct, identity_reliable, question_category, group_completed_at)
  values
    ('reading_independent', 'rap', 'rap-1', 'rap-q1', 1, 's1', true, true, true, '推断题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-1', 'rap-q1', 1, 's2', true, true, true, '推断题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-1', 'rap-q1', 1, 's3', true, false, true, '推断题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-1', 'rap-q1', 1, 's4', true, false, true, '推断题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-1', 'rap-q1', 1, 's5', true, false, true, '推断题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-1', 'rap-q1', 1, 's1', true, false, true, '推断题', '2026-01-02T12:00:00Z'),
    ('rap_category', 'rap', 'rap-1', 'rap-q1', 1, 's1', true, true, true, '推断题', '2026-01-03T12:00:00Z'),
    ('rap_category', 'rap', 'rap-1', 'rap-q1', 1, 's2', true, true, true, '推断题', '2026-01-03T12:00:00Z'),
    ('rap_category', 'rap', 'rap-1', 'rap-q1', 1, 's3', true, true, true, '推断题', '2026-01-03T12:00:00Z'),
    ('rap_category', 'rap', 'rap-1', 'rap-q1', 1, 's4', true, true, true, '推断题', '2026-01-03T12:00:00Z'),
    ('rap_category', 'rap', 'rap-1', 'rap-q1', 1, 's5', true, true, true, '推断题', '2026-01-03T12:00:00Z'),

    ('reading_independent', 'rap', 'rap-2', 'rap-q2', 1, 's1', true, true, true, '推断题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-2', 'rap-q2', 1, 's2', true, true, true, '推断题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-2', 'rap-q2', 1, 's3', true, false, true, '推断题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-2', 'rap-q2', 1, 's4', true, false, true, '推断题', '2026-01-01T12:00:00Z'),

    ('reading_independent', 'rap', 'rap-1', 'rap-q3', 2, 's1', true, true, true, '词汇题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-1', 'rap-q3', 2, 's2', true, true, true, '词汇题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-1', 'rap-q3', 2, 's3', true, true, true, '词汇题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-1', 'rap-q3', 2, 's4', true, true, true, '词汇题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-1', 'rap-q3', 2, 's5', true, true, true, '词汇题', '2026-01-01T12:00:00Z'),

    ('reading_full_set', 'rap', 'rap-2', 'rap-q4', 2, 's1', true, false, true, '词汇题', '2026-01-01T12:00:00Z'),
    ('reading_full_set', 'rap', 'rap-2', 'rap-q4', 2, 's2', true, false, true, '词汇题', '2026-01-01T12:00:00Z'),
    ('reading_full_set', 'rap', 'rap-2', 'rap-q4', 2, 's3', true, false, true, '词汇题', '2026-01-01T12:00:00Z'),
    ('reading_full_set', 'rap', 'rap-2', 'rap-q4', 2, 's4', true, false, true, '词汇题', '2026-01-01T12:00:00Z'),
    ('reading_full_set', 'rap', 'rap-2', 'rap-q4', 2, 's5', true, false, true, '词汇题', '2026-01-01T12:00:00Z'),

    ('reading_wrongbook', 'rap', 'rap-1', 'rap-q1', 1, 'w1', true, true, true, '推断题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-1', 'rap-q1', 1, 'x1', false, true, true, '推断题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-1', 'rap-q1', 1, 'x2', true, true, false, '推断题', '2026-01-01T12:00:00Z'),
    ('reading_independent', 'rap', 'rap-1', 'rap-q1', 1, 'x3', true, true, true, null, '2026-01-01T12:00:00Z');

  -- Full Set attempts: A and B tie at 0.1, D is 1.0, C has four students and
  -- is not ranked. A second complete attempt by s1 in February must not
  -- replace A's January first identity. A no-attempt universe member exists.
  insert into public.admin_statistics_full_set_first_attempts
    (full_set_attempt_id, student_id, full_set_id, completed_at,
     accuracy, total_correct, total_points)
  values
    ('00000000-0000-4000-8000-000000001001', 's1', '20260101A', '2026-01-01T10:00:00Z', 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000001002', 's2', '20260101A', '2026-01-01T10:00:00Z', 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000001003', 's3', '20260101A', '2026-01-01T10:00:00Z', 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000001004', 's4', '20260101A', '2026-01-01T10:00:00Z', 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000001005', 's5', '20260101A', '2026-01-01T10:00:00Z', 0.1, 1, 10),

    ('00000000-0000-4000-8000-000000002001', 's1', '20260201A', '2026-02-01T10:00:00Z', 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000002002', 's2', '20260201A', '2026-02-01T10:00:00Z', 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000002003', 's3', '20260201A', '2026-02-01T10:00:00Z', 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000002004', 's4', '20260201A', '2026-02-01T10:00:00Z', 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000002005', 's5', '20260201A', '2026-02-01T10:00:00Z', 0.1, 1, 10),

    ('00000000-0000-4000-8000-000000003001', 's1', '20260301A', '2026-03-01T10:00:00Z', 1, 10, 10),
    ('00000000-0000-4000-8000-000000003002', 's2', '20260301A', '2026-03-01T10:00:00Z', 1, 10, 10),
    ('00000000-0000-4000-8000-000000003003', 's3', '20260301A', '2026-03-01T10:00:00Z', 1, 10, 10),
    ('00000000-0000-4000-8000-000000003004', 's4', '20260301A', '2026-03-01T10:00:00Z', 1, 10, 10),
    ('00000000-0000-4000-8000-000000003005', 's5', '20260301A', '2026-03-01T10:00:00Z', 1, 10, 10),

    ('00000000-0000-4000-8000-000000004001', 's6', '20260401A', '2026-04-01T10:00:00Z', 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000004002', 's7', '20260401A', '2026-04-01T10:00:00Z', 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000004003', 's8', '20260401A', '2026-04-01T10:00:00Z', 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000004004', 's9', '20260401A', '2026-04-01T10:00:00Z', 0.1, 1, 10),

    -- Same accuracy as 20260301A but six valid first students, used only to
    -- assert the unified tie display order by first_valid_students.
    ('00000000-0000-4000-8000-000000005001', 's1', '20260301B', '2026-03-02T10:00:00Z', 1, 10, 10),
    ('00000000-0000-4000-8000-000000005002', 's2', '20260301B', '2026-03-02T10:00:00Z', 1, 10, 10),
    ('00000000-0000-4000-8000-000000005003', 's3', '20260301B', '2026-03-02T10:00:00Z', 1, 10, 10),
    ('00000000-0000-4000-8000-000000005004', 's4', '20260301B', '2026-03-02T10:00:00Z', 1, 10, 10),
    ('00000000-0000-4000-8000-000000005005', 's5', '20260301B', '2026-03-02T10:00:00Z', 1, 10, 10),
    ('00000000-0000-4000-8000-000000005006', 's10', '20260301B', '2026-03-02T10:00:00Z', 1, 10, 10);

  insert into public.admin_statistics_full_set_attempts
    (full_set_attempt_id, student_id, full_set_id, completed_at, is_complete,
     accuracy, total_correct, total_points)
  values
    ('00000000-0000-4000-8000-000000001001', 's1', '20260101A', '2026-01-01T10:00:00Z', true, 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000001002', 's2', '20260101A', '2026-01-01T10:00:00Z', true, 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000001003', 's3', '20260101A', '2026-01-01T10:00:00Z', true, 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000001004', 's4', '20260101A', '2026-01-01T10:00:00Z', true, 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000001005', 's5', '20260101A', '2026-01-01T10:00:00Z', true, 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000009001', 's1', '20260101A', '2026-02-01T12:00:00Z', true, 1, 10, 10),
    ('00000000-0000-4000-8000-000000002001', 's1', '20260201A', '2026-02-01T10:00:00Z', true, 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000002002', 's2', '20260201A', '2026-02-01T10:00:00Z', true, 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000002003', 's3', '20260201A', '2026-02-01T10:00:00Z', true, 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000002004', 's4', '20260201A', '2026-02-01T10:00:00Z', true, 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000002005', 's5', '20260201A', '2026-02-01T10:00:00Z', true, 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000003001', 's1', '20260301A', '2026-03-01T10:00:00Z', true, 1, 10, 10),
    ('00000000-0000-4000-8000-000000003002', 's2', '20260301A', '2026-03-01T10:00:00Z', true, 1, 10, 10),
    ('00000000-0000-4000-8000-000000003003', 's3', '20260301A', '2026-03-01T10:00:00Z', true, 1, 10, 10),
    ('00000000-0000-4000-8000-000000003004', 's4', '20260301A', '2026-03-01T10:00:00Z', true, 1, 10, 10),
    ('00000000-0000-4000-8000-000000003005', 's5', '20260301A', '2026-03-01T10:00:00Z', true, 1, 10, 10),
    ('00000000-0000-4000-8000-000000004001', 's6', '20260401A', '2026-04-01T10:00:00Z', true, 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000004002', 's7', '20260401A', '2026-04-01T10:00:00Z', true, 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000004003', 's8', '20260401A', '2026-04-01T10:00:00Z', true, 0.1, 1, 10),
    ('00000000-0000-4000-8000-000000004004', 's9', '20260401A', '2026-04-01T10:00:00Z', true, 0.1, 1, 10);

  -- Child groups of the first Full Sets. A's CTW merges two groups (1/2 and
  -- 2/2), RDL 2/3, RAP 0/1. B is 1/1 each. C is excluded from CTW because one
  -- CTW group is incomplete.
  insert into public.admin_statistics_full_set_first_group_attempts
    (full_set_attempt_id, occurrence_id, item_id, practice_type,
     effective_correct, effective_total, effective_accuracy,
     full_set_completed_at)
  values
    ('00000000-0000-4000-8000-000000001001', 'occ-a-ctw-1', 'fs-a-ctw-1', 'ctw', 0, 1, 0, '2026-01-01T10:00:00Z'),
    ('00000000-0000-4000-8000-000000001001', 'occ-a-ctw-2', 'fs-a-ctw-2', 'ctw', 2, 2, 1, '2026-01-01T10:00:00Z'),
    ('00000000-0000-4000-8000-000000001001', 'occ-a-rdl', 'fs-a-rdl', 'rdl', 2, 3, 0.666667, '2026-01-01T10:00:00Z'),
    ('00000000-0000-4000-8000-000000001001', 'occ-a-rap', 'fs-a-rap', 'rap', 0, 1, 0, '2026-01-01T10:00:00Z'),

    ('00000000-0000-4000-8000-000000002001', 'occ-b-ctw', 'fs-b-ctw', 'ctw', 1, 1, 1, '2026-02-01T10:00:00Z'),
    ('00000000-0000-4000-8000-000000002001', 'occ-b-rdl', 'fs-b-rdl', 'rdl', 1, 1, 1, '2026-02-01T10:00:00Z'),
    ('00000000-0000-4000-8000-000000002001', 'occ-b-rap', 'fs-b-rap', 'rap', 1, 1, 1, '2026-02-01T10:00:00Z'),

    ('00000000-0000-4000-8000-000000004001', 'occ-c-ctw-1', 'fs-c-ctw-1', 'ctw', 1, 1, 1, '2026-04-01T10:00:00Z'),
    ('00000000-0000-4000-8000-000000004001', 'occ-c-ctw-2', 'fs-c-ctw-2', 'ctw', 1, 1, null, '2026-04-01T10:00:00Z');

  -- The other four students' first attempts of sets A and B. They carry the
  -- same per-type results as their set's first row, so the type aggregate has
  -- five distinct students without changing the per-set score.
  insert into public.admin_statistics_full_set_first_group_attempts
    (full_set_attempt_id, occurrence_id, item_id, practice_type,
     effective_correct, effective_total, effective_accuracy,
     full_set_completed_at)
  select
    attempts.attempt_id::uuid,
    groups.occurrence_id,
    groups.item_id,
    groups.practice_type,
    groups.correct,
    groups.total,
    groups.accuracy,
    attempts.completed_at
  from (values
    ('00000000-0000-4000-8000-000000001002', '2026-01-01T10:00:00Z'::timestamptz),
    ('00000000-0000-4000-8000-000000001003', '2026-01-01T10:00:00Z'::timestamptz),
    ('00000000-0000-4000-8000-000000001004', '2026-01-01T10:00:00Z'::timestamptz),
    ('00000000-0000-4000-8000-000000001005', '2026-01-01T10:00:00Z'::timestamptz)
  ) attempts(attempt_id, completed_at)
  cross join (values
    ('occ-a-ctw-1', 'fs-a-ctw-1', 'ctw', 0, 1, 0::numeric),
    ('occ-a-ctw-2', 'fs-a-ctw-2', 'ctw', 2, 2, 1::numeric),
    ('occ-a-rdl', 'fs-a-rdl', 'rdl', 2, 3, 0.666667::numeric),
    ('occ-a-rap', 'fs-a-rap', 'rap', 0, 1, 0::numeric)
  ) groups(occurrence_id, item_id, practice_type, correct, total, accuracy)

  union all

  select
    attempts.attempt_id::uuid,
    groups.occurrence_id,
    groups.item_id,
    groups.practice_type,
    groups.correct,
    groups.total,
    groups.accuracy,
    attempts.completed_at
  from (values
    ('00000000-0000-4000-8000-000000002002', '2026-02-01T10:00:00Z'::timestamptz),
    ('00000000-0000-4000-8000-000000002003', '2026-02-01T10:00:00Z'::timestamptz),
    ('00000000-0000-4000-8000-000000002004', '2026-02-01T10:00:00Z'::timestamptz),
    ('00000000-0000-4000-8000-000000002005', '2026-02-01T10:00:00Z'::timestamptz)
  ) attempts(attempt_id, completed_at)
  cross join (values
    ('occ-b-ctw', 'fs-b-ctw', 'ctw', 1, 1, 1::numeric),
    ('occ-b-rdl', 'fs-b-rdl', 'rdl', 1, 1, 1::numeric),
    ('occ-b-rap', 'fs-b-rap', 'rap', 1, 1, 1::numeric)
  ) groups(occurrence_id, item_id, practice_type, correct, total, accuracy);
`;

const number = (value) => Number(value);
const rows = async (db, sql, params) => (await db.query(sql, params)).rows;

test("Phase 4 Reading RPCs keep the confirmed statistical boundaries", async (t) => {
  const db = new PGlite();
  await db.exec(fixtureSql);
  await db.exec(migration);

  const ALL_IDS = [
    "20260101A", "20260201A", "20260301A", "20260401A",
    "20261021A", "20261021B", "20260105A", null, "BAD"
  ];

  await t.test("material categories merge first-practice points and count exact students", async () => {
    const result = await rows(
      db,
      `select * from public.admin_stats_reading_material_categories(
        'ctw', 'theme', null, null, 5
      )`
    );
    const themeA = result.find((row) => row.category === "主题甲");
    const themeB = result.find((row) => row.category === "主题乙");
    const themeC = result.find((row) => row.category === "主题丙");
    assert.equal(number(themeA.first_attempt_rows), 19);
    assert.equal(number(themeA.correct_points), 22);
    assert.equal(number(themeA.total_points), 38);
    assert.equal(number(themeA.student_count), 5);
    assert.equal(number(themeA.sampled_item_count), 4);
    assert.equal(number(themeA.bank_item_count), 4);
    assert.equal(number(themeA.accuracy), 0.578947);
    assert.equal(number(themeA.accuracy_rank), 1);

    assert.equal(number(themeB.student_count), 4);
    assert.equal(themeB.accuracy_rank, null);
    assert.equal(number(themeB.bank_item_count), 1);
    assert.equal(number(themeB.sampled_item_count), 1);

    assert.equal(number(themeC.student_count), 0);
    assert.equal(number(themeC.first_attempt_rows), 0);
    assert.equal(number(themeC.bank_item_count), 1);
    assert.equal(themeC.accuracy, null);

    const dated = await rows(
      db,
      `select * from public.admin_stats_reading_material_categories(
        'ctw', 'theme', '2026-02-01', '2026-02-28', 5
      )`
    );
    const datedB = dated.find((row) => row.category === "主题乙");
    assert.equal(number(datedB.student_count), 4);
  });

  await t.test("reading item search covers title, content, category, date, label and Full Set id", async () => {
    const search = async (practiceType, query) => (
      await rows(
        db,
        `select item_id from public.admin_stats_reading_item_search($1, $2) order by item_id`,
        [practiceType, query]
      )
    ).map((row) => row.item_id);

    assert.deepEqual(await search("ctw", "A Two"), ["ctw-a2"]);
    assert.deepEqual(await search("ctw", "fossil"), ["ctw-a1"]);
    assert.deepEqual(await search("ctw", "fossil ancient"), ["ctw-a1"]);
    assert.deepEqual(await search("ctw", "fossil turbine"), []);
    assert.deepEqual(await search("ctw", "主题丙"), ["ctw-c1"]);
    assert.deepEqual(await search("ctw", "2026-01-02"), ["ctw-a2"]);
    assert.deepEqual(await search("ctw", "20260102"), ["ctw-a2"]);
    assert.deepEqual(await search("ctw", "1.2"), ["ctw-a2"]);
    assert.deepEqual(await search("ctw", "2026年1月2日"), ["ctw-a2"]);
    assert.deepEqual(await search("ctw", "2026-1-2"), ["ctw-a2"]);
    assert.deepEqual(await search("ctw", "2026/1/2"), ["ctw-a2"]);
    assert.deepEqual(await search("ctw", "1.2A"), ["ctw-a2"]);
    assert.deepEqual(await search("ctw", "20260102A"), ["ctw-a2"]);
    assert.deepEqual(await search("rdl", "notice"), ["rdl-1", "rdl-2"]);
    assert.deepEqual(await search("rap", "Inference one"), ["rap-1"]);
    assert.deepEqual(await search("rap", "main idea"), ["rap-3"]);
    assert.deepEqual(await search("ctw", "not-present-anywhere"), []);
  });

  await t.test("RDL material types use the existing material_type taxonomy", async () => {
    const result = await rows(
      db,
      `select * from public.admin_stats_reading_material_categories(
        'rdl', 'material_type', null, null, 5
      )`
    );
    const notice = result.find((row) => row.category === "notice");
    const email = result.find((row) => row.category === "email");
    assert.equal(number(notice.bank_item_count), 2);
    assert.equal(number(notice.sampled_item_count), 2);
    assert.equal(number(notice.correct_points), 15);
    assert.equal(number(notice.total_points), 20);
    assert.equal(number(notice.student_count), 5);
    assert.equal(number(notice.accuracy), 0.75);
    assert.equal(number(email.bank_item_count), 1);
    assert.equal(number(email.student_count), 0);
  });

  await t.test("material category ranking ranks before paging and skips the 4-student item", async () => {
    const pageOne = await rows(
      db,
      `select * from public.admin_stats_reading_material_category_ranking(
        'ctw', 'theme', '主题甲', null, null, 5, 1, 2
      )`
    );
    const pageTwo = await rows(
      db,
      `select * from public.admin_stats_reading_material_category_ranking(
        'ctw', 'theme', '主题甲', null, null, 5, 2, 2
      )`
    );
    assert.deepEqual(pageOne.map((row) => row.item_id), ["ctw-a1", "ctw-a3"]);
    assert.deepEqual(pageOne.map((row) => number(row.accuracy_rank)), [1, 1]);
    assert.deepEqual(pageTwo.map((row) => row.item_id), ["ctw-a2"]);
    assert.equal(number(pageTwo[0].accuracy_rank), 3);
    assert.equal(number(pageOne[0].total_count), 3);
    assert.equal(
      pageOne.concat(pageTwo).some((row) => row.item_id === "ctw-a4"),
      false
    );
  });

  await t.test("RAP question categories use exact distinct students and specialty inclusion", async () => {
    const withSpecialty = await rows(
      db,
      `select * from public.admin_stats_rap_question_categories(null, null, true, 5)`
    );
    const withoutSpecialty = await rows(
      db,
      `select * from public.admin_stats_rap_question_categories(null, null, false, 5)`
    );
    const inference = withSpecialty.find((row) => row.category === "推断题");
    const inferenceFormal = withoutSpecialty.find((row) => row.category === "推断题");
    const vocabulary = withSpecialty.find((row) => row.category === "词汇题");
    const mainIdea = withSpecialty.find((row) => row.category === "主旨题");

    assert.equal(number(inference.valid_answers), 15);
    assert.equal(number(inference.correct_answers), 9);
    assert.equal(number(inference.student_count), 5);
    assert.equal(number(inference.sampled_question_count), 2);
    assert.equal(number(inference.bank_question_count), 2);
    assert.equal(number(inference.accuracy), 0.6);
    assert.equal(number(inference.accuracy_rank), 2);

    assert.equal(number(inferenceFormal.valid_answers), 10);
    assert.equal(number(inferenceFormal.correct_answers), 4);
    assert.equal(number(inferenceFormal.student_count), 5);

    assert.equal(number(vocabulary.valid_answers), 10);
    assert.equal(number(vocabulary.correct_answers), 5);
    assert.equal(number(vocabulary.student_count), 5);
    assert.equal(number(vocabulary.sampled_question_count), 2);
    assert.equal(number(vocabulary.accuracy), 0.5);
    assert.equal(number(vocabulary.accuracy_rank), 1);

    assert.equal(number(mainIdea.valid_answers), 0);
    assert.equal(number(mainIdea.student_count), 0);
    assert.equal(number(mainIdea.bank_question_count), 1);
    assert.equal(mainIdea.accuracy, null);
    assert.equal(mainIdea.accuracy_rank, null);
  });

  await t.test("RAP question ranking excludes sub-threshold questions and ranks before paging", async () => {
    const inference = await rows(
      db,
      `select * from public.admin_stats_rap_question_ranking(
        '推断题', null, null, true, 5, 1, 10
      )`
    );
    assert.equal(inference.length, 1);
    assert.equal(inference[0].question_id, "rap-q1");
    assert.equal(number(inference[0].valid_answers), 11);
    assert.equal(number(inference[0].student_count), 5);
    assert.equal(number(inference[0].accuracy_rank), 1);

    const vocabularyPageOne = await rows(
      db,
      `select * from public.admin_stats_rap_question_ranking(
        '词汇题', null, null, true, 5, 1, 1
      )`
    );
    const vocabularyPageTwo = await rows(
      db,
      `select * from public.admin_stats_rap_question_ranking(
        '词汇题', null, null, true, 5, 2, 1
      )`
    );
    assert.equal(vocabularyPageOne[0].question_id, "rap-q4");
    assert.equal(number(vocabularyPageOne[0].accuracy_rank), 1);
    assert.equal(number(vocabularyPageOne[0].total_count), 2);
    assert.equal(vocabularyPageTwo[0].question_id, "rap-q3");
    assert.equal(number(vocabularyPageTwo[0].accuracy_rank), 2);
  });

  await t.test("Full Set ranking uses first identity, validated ids, ties and paging", async () => {
    const pageOne = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, null, false, 5, 1, 2
      )`,
      [ALL_IDS]
    );
    const pageTwo = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, null, false, 5, 2, 2
      )`,
      [ALL_IDS]
    );
    assert.deepEqual(
      pageOne.map((row) => row.full_set_id),
      ["20260101A", "20260201A"]
    );
    assert.deepEqual(pageOne.map((row) => number(row.accuracy_rank)), [1, 1]);
    assert.equal(number(pageOne[0].first_valid_students), 5);
    assert.equal(number(pageOne[0].first_accuracy), 0.1);
    assert.equal(number(pageOne[0].practice_count), 6);
    assert.equal(number(pageOne[0].participant_count), 5);
    assert.deepEqual(pageTwo.map((row) => row.full_set_id), ["20260301A"]);
    assert.equal(number(pageTwo[0].accuracy_rank), 3);
    assert.equal(number(pageOne[0].total_count), 3);
    assert.equal(
      pageOne.concat(pageTwo).some((row) => row.full_set_id === "20260401A"),
      false
    );
    assert.equal(
      pageOne.concat(pageTwo).some((row) => row.full_set_id === "BAD"),
      false
    );

    const tieOrder = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, null, false, 5, 1, 10
      )`,
      [["20260301A", "20260301B"]]
    );
    assert.deepEqual(
      tieOrder.map((row) => row.full_set_id),
      ["20260301B", "20260301A"]
    );
    assert.deepEqual(tieOrder.map((row) => number(row.accuracy_rank)), [1, 1]);
    assert.equal(number(tieOrder[0].first_valid_students), 6);
    assert.equal(number(tieOrder[1].first_valid_students), 5);
  });

  await t.test("Full Set date range does not replace a prior first identity", async () => {
    const february = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, '2026-02-01', '2026-02-28', null, false, 5, 1, 10
      )`,
      [ALL_IDS]
    );
    assert.deepEqual(february.map((row) => row.full_set_id), ["20260201A"]);
    assert.equal(number(february[0].first_valid_students), 5);
    assert.equal(number(february[0].practice_count), 5);
  });

  await t.test("Full Set search succeeds after ranking and can reveal zero-sample sets", async () => {
    const byDate = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, '2026-02-01', true, 5, 1, 10
      )`,
      [ALL_IDS]
    );
    assert.deepEqual(byDate.map((row) => row.full_set_id), ["20260201A"]);

    const compactDate = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, '2.1', true, 5, 1, 10
      )`,
      [ALL_IDS]
    );
    assert.deepEqual(compactDate.map((row) => row.full_set_id), ["20260201A"]);

    const chineseDate = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, '2026年2月1日', true, 5, 1, 10
      )`,
      [ALL_IDS]
    );
    assert.deepEqual(chineseDate.map((row) => row.full_set_id), ["20260201A"]);

    const zeroPadded = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, '02.01', true, 5, 1, 10
      )`,
      [ALL_IDS]
    );
    assert.deepEqual(zeroPadded.map((row) => row.full_set_id), ["20260201A"]);

    const labelledDate = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, '2.1A', true, 5, 1, 10
      )`,
      [ALL_IDS]
    );
    assert.deepEqual(labelledDate.map((row) => row.full_set_id), ["20260201A"]);

    const isoLabelledDate = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, '2026-02-01A', true, 5, 1, 10
      )`,
      [ALL_IDS]
    );
    assert.deepEqual(isoLabelledDate.map((row) => row.full_set_id), ["20260201A"]);

    const dateBothSuffixes = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, '20261021', true, 5, 1, 10
      )`,
      [ALL_IDS]
    );
    assert.deepEqual(
      dateBothSuffixes.map((row) => row.full_set_id),
      ["20261021A", "20261021B"]
    );

    const compactSuffixA = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, '20261021A', true, 5, 1, 10
      )`,
      [ALL_IDS]
    );
    assert.deepEqual(compactSuffixA.map((row) => row.full_set_id), ["20261021A"]);

    const isoSuffixA = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, '2026-10-21A', true, 5, 1, 10
      )`,
      [ALL_IDS]
    );
    assert.deepEqual(isoSuffixA.map((row) => row.full_set_id), ["20261021A"]);

    const isoSuffixB = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, '2026-10-21B', true, 5, 1, 10
      )`,
      [ALL_IDS]
    );
    assert.deepEqual(isoSuffixB.map((row) => row.full_set_id), ["20261021B"]);

    const monthDaySuffixA = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, '10.21A', true, 5, 1, 10
      )`,
      [ALL_IDS]
    );
    assert.deepEqual(monthDaySuffixA.map((row) => row.full_set_id), ["20261021A"]);

    const empty = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, '20260105A', true, 5, 1, 10
      )`,
      [ALL_IDS]
    );
    assert.equal(empty.length, 1);
    assert.equal(empty[0].full_set_id, "20260105A");
    assert.equal(number(empty[0].first_valid_students), 0);
    assert.equal(empty[0].accuracy_rank, null);
    assert.equal(number(empty[0].total_count), 1);

    const insufficient = await rows(
      db,
      `select * from public.admin_stats_full_set_ranking(
        $1, null, null, '20260401A', true, 5, 1, 10
      )`,
      [ALL_IDS]
    );
    assert.equal(insufficient.length, 1);
    assert.equal(insufficient[0].full_set_id, "20260401A");
    assert.equal(number(insufficient[0].first_valid_students), 4);
    assert.equal(insufficient[0].accuracy_rank, null);
  });

  await t.test("Full Set child-type performance uses the first set's own child groups", async () => {
    // The CTW global first attempts above are deliberately different from the
    // Full Set child groups. If this function used global material first
    // practice, the CTW numbers and student count would not be 15/20 and 5.
    const all = await rows(
      db,
      `select * from public.admin_stats_full_set_type_performance($1, null, null)`,
      [ALL_IDS]
    );
    assert.deepEqual(all.map((row) => row.practice_type), ["ctw", "rdl", "rap"]);
    const ctw = all.find((row) => row.practice_type === "ctw");
    const rdl = all.find((row) => row.practice_type === "rdl");
    const rap = all.find((row) => row.practice_type === "rap");
    assert.equal(number(ctw.student_count), 5);
    assert.equal(number(ctw.full_set_count), 2);
    assert.equal(number(ctw.correct_points), 15);
    assert.equal(number(ctw.total_points), 20);
    assert.equal(number(ctw.accuracy), 0.75);
    assert.equal(number(rdl.correct_points), 15);
    assert.equal(number(rdl.total_points), 20);
    assert.equal(number(rdl.accuracy), 0.75);
    assert.equal(number(rap.correct_points), 5);
    assert.equal(number(rap.total_points), 10);
    assert.equal(number(rap.accuracy), 0.5);

    const february = await rows(
      db,
      `select * from public.admin_stats_full_set_type_performance(
        $1, '2026-02-01', '2026-02-28'
      )`,
      [ALL_IDS]
    );
    assert.equal(number(february.find((row) => row.practice_type === "ctw").full_set_count), 1);
    assert.equal(number(february.find((row) => row.practice_type === "ctw").accuracy), 1);
  });

  await t.test("invalid category combinations are rejected", async () => {
    await assert.rejects(
      () => rows(
        db,
        `select * from public.admin_stats_reading_material_categories('rdl', 'theme')`
      ),
      /THEME_REQUIRES_CTW_OR_RAP/
    );
    await assert.rejects(
      () => rows(
        db,
        `select * from public.admin_stats_reading_material_category_ranking(
          'rap', 'material_type', 'notice'
        )`
      ),
      /MATERIAL_TYPE_REQUIRES_RDL/
    );
    await assert.rejects(
      () => rows(db, `select * from public.admin_stats_rap_question_ranking('')`),
      /RAP_QUESTION_CATEGORY_REQUIRED/
    );
  });

  await t.test("new RPCs are service_role-only security invoker functions", async () => {
    const privileges = await rows(db, `
      select
        has_function_privilege(
          'authenticated',
          'public.admin_stats_reading_material_categories(text,text,date,date,integer)',
          'EXECUTE'
        ) as member_reading_categories,
        has_function_privilege(
          'service_role',
          'public.admin_stats_reading_material_categories(text,text,date,date,integer)',
          'EXECUTE'
        ) as service_reading_categories,
        has_function_privilege(
          'authenticated',
          'public.admin_stats_full_set_ranking(text[],date,date,text,boolean,integer,integer,integer)',
          'EXECUTE'
        ) as member_full_set,
        has_function_privilege(
          'service_role',
          'public.admin_stats_full_set_ranking(text[],date,date,text,boolean,integer,integer,integer)',
          'EXECUTE'
        ) as service_full_set,
        has_function_privilege(
          'authenticated',
          'public.admin_stats_reading_item_search(text,text)',
          'EXECUTE'
        ) as member_item_search,
        has_function_privilege(
          'service_role',
          'public.admin_stats_reading_item_search(text,text)',
          'EXECUTE'
        ) as service_item_search
    `);
    assert.equal(privileges[0].member_reading_categories, false);
    assert.equal(privileges[0].service_reading_categories, true);
    assert.equal(privileges[0].member_full_set, false);
    assert.equal(privileges[0].service_full_set, true);
    assert.equal(privileges[0].member_item_search, false);
    assert.equal(privileges[0].service_item_search, true);

    const functions = await rows(db, `
      select proname, prosecdef, proconfig
      from pg_proc
      where pronamespace = 'public'::regnamespace
        and proname in (
          'admin_stats_reading_item_search',
          'admin_stats_reading_material_categories',
          'admin_stats_reading_material_category_ranking',
          'admin_stats_rap_question_categories',
          'admin_stats_rap_question_ranking',
          'admin_stats_full_set_ranking',
          'admin_stats_full_set_type_performance'
        )
      order by proname
    `);
    assert.equal(functions.length, 7);
    for (const fn of functions) {
      assert.equal(fn.prosecdef, false, `${fn.proname} must be security invoker`);
      assert.ok(
        (fn.proconfig ?? []).some((value) => String(value).startsWith("search_path=")),
        `${fn.proname} must set an empty search_path`
      );
    }
  });
});
