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

  create table public.reading_source_occurrences (
    occurrence_id text primary key,
    logical_item_id text not null,
    occurrence_date date not null,
    source_label text not null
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

  -- Scenario items and expected occurrence definitions.
  insert into public.reading_logical_items
    (logical_item_id, module, title, first_seen_date, is_active, scored_item_count)
  values
    -- D: missing one expected CTW group.
    ('d-ctw-1', 'ctw', 'D CTW 1', '2026-01-01', true, 2),
    ('d-ctw-2', 'ctw', 'D CTW 2', '2026-01-01', true, 1),
    ('d-rdl', 'rdl', 'D RDL', '2026-01-01', true, 1),
    ('d-rap', 'rap', 'D RAP', '2026-01-01', true, 1),

    -- E: existing group with an invalid score.
    ('e-ctw-1', 'ctw', 'E CTW 1', '2026-01-02', true, 1),
    ('e-ctw-2', 'ctw', 'E CTW 2', '2026-01-02', true, 2),
    ('e-rdl', 'rdl', 'E RDL', '2026-01-02', true, 1),
    ('e-rap', 'rap', 'E RAP', '2026-01-02', true, 1),

    -- F: duplicate child group.
    ('f-ctw', 'ctw', 'F CTW', '2026-01-03', true, 2),
    ('f-rdl', 'rdl', 'F RDL', '2026-01-03', true, 1),
    ('f-rap', 'rap', 'F RAP', '2026-01-03', true, 1),

    -- G: expected scored points do not match.
    ('g-ctw-1', 'ctw', 'G CTW 1', '2026-01-04', true, 1),
    ('g-ctw-2', 'ctw', 'G CTW 2', '2026-01-04', true, 2),
    ('g-rdl', 'rdl', 'G RDL', '2026-01-04', true, 1),
    ('g-rap', 'rap', 'G RAP', '2026-01-04', true, 1),

    -- H: first complete set misses an expected group; a later complete set has
    -- it. The later attempt must not complete the first set, and the global
    -- CTW first practice must not fill it either.
    ('h-ctw-1', 'ctw', 'H CTW 1', '2026-01-05', true, 2),
    ('h-ctw-2', 'ctw', 'H CTW 2', '2026-01-05', true, 1),
    ('h-rdl', 'rdl', 'H RDL', '2026-01-05', true, 1),
    ('h-rap', 'rap', 'H RAP', '2026-01-05', true, 1),

    -- I: positive control, all expected groups valid.
    ('i-ctw-1', 'ctw', 'I CTW 1', '2026-01-06', true, 1),
    ('i-ctw-2', 'ctw', 'I CTW 2', '2026-01-06', true, 2),
    ('i-rdl', 'rdl', 'I RDL', '2026-01-06', true, 1),
    ('i-rap', 'rap', 'I RAP', '2026-01-06', true, 1),

    -- J: two CTW group totals are individually wrong but sum to the expected
    -- total (2 + 1 instead of 1 + 2).
    ('j-ctw-1', 'ctw', 'J CTW 1', '2026-01-07', true, 1),
    ('j-ctw-2', 'ctw', 'J CTW 2', '2026-01-07', true, 2),
    ('j-rdl', 'rdl', 'J RDL', '2026-01-07', true, 1),
    ('j-rap', 'rap', 'J RAP', '2026-01-07', true, 1);

  insert into public.reading_source_occurrences
    (occurrence_id, logical_item_id, occurrence_date, source_label)
  values
    ('d-occ-ctw-1', 'd-ctw-1', '2026-01-01', '1.1A'),
    ('d-occ-ctw-2', 'd-ctw-2', '2026-01-01', '1.1A'),
    ('d-occ-rdl', 'd-rdl', '2026-01-01', '1.1A'),
    ('d-occ-rap', 'd-rap', '2026-01-01', '1.1A'),

    ('e-occ-ctw-1', 'e-ctw-1', '2026-01-02', '1.2A'),
    ('e-occ-ctw-2', 'e-ctw-2', '2026-01-02', '1.2A'),
    ('e-occ-rdl', 'e-rdl', '2026-01-02', '1.2A'),
    ('e-occ-rap', 'e-rap', '2026-01-02', '1.2A'),

    ('f-occ-ctw', 'f-ctw', '2026-01-03', '1.3A'),
    ('f-occ-rdl', 'f-rdl', '2026-01-03', '1.3A'),
    ('f-occ-rap', 'f-rap', '2026-01-03', '1.3A'),

    ('g-occ-ctw-1', 'g-ctw-1', '2026-01-04', '1.4A'),
    ('g-occ-ctw-2', 'g-ctw-2', '2026-01-04', '1.4A'),
    ('g-occ-rdl', 'g-rdl', '2026-01-04', '1.4A'),
    ('g-occ-rap', 'g-rap', '2026-01-04', '1.4A'),

    ('h-occ-ctw-1', 'h-ctw-1', '2026-01-05', '1.5A'),
    ('h-occ-ctw-2', 'h-ctw-2', '2026-01-05', '1.5A'),
    ('h-occ-rdl', 'h-rdl', '2026-01-05', '1.5A'),
    ('h-occ-rap', 'h-rap', '2026-01-05', '1.5A'),

    ('i-occ-ctw-1', 'i-ctw-1', '2026-01-06', '1.6A'),
    ('i-occ-ctw-2', 'i-ctw-2', '2026-01-06', '1.6A'),
    ('i-occ-rdl', 'i-rdl', '2026-01-06', '1.6A'),
    ('i-occ-rap', 'i-rap', '2026-01-06', '1.6A'),

    ('j-occ-ctw-1', 'j-ctw-1', '2026-01-07', '1.7A'),
    ('j-occ-ctw-2', 'j-ctw-2', '2026-01-07', '1.7A'),
    ('j-occ-rdl', 'j-rdl', '2026-01-07', '1.7A'),
    ('j-occ-rap', 'j-rap', '2026-01-07', '1.7A');

  insert into public.admin_statistics_full_set_first_attempts
    (full_set_attempt_id, student_id, full_set_id, completed_at, accuracy,
     total_correct, total_points)
  values
    ('00000000-0000-4000-8000-0000000000d1', 's-d', '20260101A', '2026-01-01T10:00:00Z', 0.4, 2, 5),
    ('00000000-0000-4000-8000-0000000000e1', 's-e', '20260102A', '2026-01-02T10:00:00Z', 0.6, 3, 5),
    ('00000000-0000-4000-8000-0000000000f1', 's-f', '20260103A', '2026-01-03T10:00:00Z', 0.8, 4, 5),
    ('00000000-0000-4000-8000-0000000000a1', 's-g', '20260104A', '2026-01-04T10:00:00Z', 0.6, 3, 5),
    ('00000000-0000-4000-8000-0000000000b1', 's-h', '20260105A', '2026-01-05T10:00:00Z', 0.4, 2, 5),
    ('00000000-0000-4000-8000-0000000000c1', 's-i', '20260106A', '2026-01-06T10:00:00Z', 1, 5, 5),
    ('00000000-0000-4000-8000-0000000000d2', 's-j', '20260107A', '2026-01-07T10:00:00Z', 1, 5, 5);

  -- H's later complete attempt exists but is not a first attempt.
  insert into public.admin_statistics_full_set_attempts
    (full_set_attempt_id, student_id, full_set_id, completed_at, is_complete,
     accuracy, total_correct, total_points)
  values
    ('00000000-0000-4000-8000-0000000000b2', 's-h', '20260105A', '2026-02-05T10:00:00Z', true, 1, 5, 5);

  -- H's global material first practice also has full marks.
  insert into public.admin_statistics_group_first_attempts
    (student_id, item_id, practice_type, source_kind, completed_at,
     effective_correct, effective_total, effective_accuracy)
  values
    ('s-h', 'h-ctw-1', 'ctw', 'reading_independent', '2026-02-01T10:00:00Z', 2, 2, 1),
    ('s-h', 'h-ctw-2', 'ctw', 'reading_independent', '2026-02-01T10:00:00Z', 1, 1, 1);

  insert into public.admin_statistics_full_set_first_group_attempts
    (full_set_attempt_id, occurrence_id, item_id, practice_type,
     effective_correct, effective_total, effective_accuracy,
     full_set_completed_at)
  values
    -- D: missing d-occ-ctw-2.
    ('00000000-0000-4000-8000-0000000000d1', 'd-occ-ctw-1', 'd-ctw-1', 'ctw', 2, 2, 1, '2026-01-01T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000d1', 'd-occ-rdl', 'd-rdl', 'rdl', 1, 1, 1, '2026-01-01T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000d1', 'd-occ-rap', 'd-rap', 'rap', 1, 1, 1, '2026-01-01T10:00:00Z'),

    -- E: existing group with null score.
    ('00000000-0000-4000-8000-0000000000e1', 'e-occ-ctw-1', 'e-ctw-1', 'ctw', 1, 1, 1, '2026-01-02T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000e1', 'e-occ-ctw-2', 'e-ctw-2', 'ctw', 1, 2, null, '2026-01-02T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000e1', 'e-occ-rdl', 'e-rdl', 'rdl', 1, 1, 1, '2026-01-02T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000e1', 'e-occ-rap', 'e-rap', 'rap', 1, 1, 1, '2026-01-02T10:00:00Z'),

    -- F: duplicate occurrence row.
    ('00000000-0000-4000-8000-0000000000f1', 'f-occ-ctw', 'f-ctw', 'ctw', 2, 2, 1, '2026-01-03T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000f1', 'f-occ-ctw', 'f-ctw', 'ctw', 2, 2, 1, '2026-01-03T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000f1', 'f-occ-rdl', 'f-rdl', 'rdl', 1, 1, 1, '2026-01-03T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000f1', 'f-occ-rap', 'f-rap', 'rap', 1, 1, 1, '2026-01-03T10:00:00Z'),

    -- G: both groups valid but total points 2 != expected 3.
    ('00000000-0000-4000-8000-0000000000a1', 'g-occ-ctw-1', 'g-ctw-1', 'ctw', 1, 1, 1, '2026-01-04T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000a1', 'g-occ-ctw-2', 'g-ctw-2', 'ctw', 1, 1, 1, '2026-01-04T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000a1', 'g-occ-rdl', 'g-rdl', 'rdl', 1, 1, 1, '2026-01-04T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000a1', 'g-occ-rap', 'g-rap', 'rap', 1, 1, 1, '2026-01-04T10:00:00Z'),

    -- H: first set misses h-occ-ctw-2.
    ('00000000-0000-4000-8000-0000000000b1', 'h-occ-ctw-1', 'h-ctw-1', 'ctw', 2, 2, 1, '2026-01-05T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000b1', 'h-occ-rdl', 'h-rdl', 'rdl', 1, 1, 1, '2026-01-05T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000b1', 'h-occ-rap', 'h-rap', 'rap', 1, 1, 1, '2026-01-05T10:00:00Z'),

    -- I: complete positive control.
    ('00000000-0000-4000-8000-0000000000c1', 'i-occ-ctw-1', 'i-ctw-1', 'ctw', 1, 1, 1, '2026-01-06T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000c1', 'i-occ-ctw-2', 'i-ctw-2', 'ctw', 2, 2, 1, '2026-01-06T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000c1', 'i-occ-rdl', 'i-rdl', 'rdl', 1, 1, 1, '2026-01-06T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000c1', 'i-occ-rap', 'i-rap', 'rap', 1, 1, 1, '2026-01-06T10:00:00Z'),

    -- J: per-group totals are wrong although their sum is correct.
    ('00000000-0000-4000-8000-0000000000d2', 'j-occ-ctw-1', 'j-ctw-1', 'ctw', 2, 2, 1, '2026-01-07T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000d2', 'j-occ-ctw-2', 'j-ctw-2', 'ctw', 1, 1, 1, '2026-01-07T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000d2', 'j-occ-rdl', 'j-rdl', 'rdl', 1, 1, 1, '2026-01-07T10:00:00Z'),
    ('00000000-0000-4000-8000-0000000000d2', 'j-occ-rap', 'j-rap', 'rap', 1, 1, 1, '2026-01-07T10:00:00Z');
`;

const number = (value) => Number(value);
const rows = async (db, sql, params) => (await db.query(sql, params)).rows;

async function typeRows(db, ids) {
  return rows(
    db,
    `select * from public.admin_stats_full_set_type_performance($1, null, null)
     order by array_position(array['ctw','rdl','rap'], practice_type)`,
    [ids]
  );
}

test("Phase 4 Full Set child-type completeness is derived from the occurrence catalogue", async (t) => {
  const db = new PGlite();
  await db.exec(fixtureSql);
  await db.exec(migration);

  // Re-running the full migration must be safe and preserve the same results.
  await db.exec(migration);

  await t.test("all expected child groups present and valid", async () => {
    const result = await typeRows(db, ["20260106A"]);
    assert.deepEqual(result.map((row) => row.practice_type), ["ctw", "rdl", "rap"]);
    const ctw = result[0];
    assert.equal(number(ctw.student_count), 1);
    assert.equal(number(ctw.full_set_count), 1);
    assert.equal(number(ctw.correct_points), 3);
    assert.equal(number(ctw.total_points), 3);
    assert.equal(number(ctw.accuracy), 1);
  });

  await t.test("a missing expected child group excludes that child type", async () => {
    const result = await typeRows(db, ["20260101A"]);
    const ctw = result.find((row) => row.practice_type === "ctw");
    const rdl = result.find((row) => row.practice_type === "rdl");
    const rap = result.find((row) => row.practice_type === "rap");
    assert.equal(number(ctw.student_count), 0);
    assert.equal(number(ctw.full_set_count), 0);
    assert.equal(number(rdl.student_count), 1);
    assert.equal(number(rap.student_count), 1);
  });

  await t.test("an existing but invalid child group excludes that child type", async () => {
    const result = await typeRows(db, ["20260102A"]);
    const ctw = result.find((row) => row.practice_type === "ctw");
    assert.equal(number(ctw.student_count), 0);
    assert.equal(number(ctw.full_set_count), 0);
    assert.equal(number(result.find((row) => row.practice_type === "rdl").student_count), 1);
  });

  await t.test("a duplicate child group is not accepted as complete", async () => {
    const result = await typeRows(db, ["20260103A"]);
    const ctw = result.find((row) => row.practice_type === "ctw");
    assert.equal(number(ctw.student_count), 0);
    assert.equal(number(ctw.full_set_count), 0);
  });

  await t.test("expected scored points must match exactly", async () => {
    const result = await typeRows(db, ["20260104A"]);
    const ctw = result.find((row) => row.practice_type === "ctw");
    assert.equal(number(ctw.student_count), 0);
    assert.equal(number(ctw.correct_points), 0);
    assert.equal(number(ctw.total_points), 0);
  });

  await t.test("per-group points must match even when the type total is correct", async () => {
    const result = await typeRows(db, ["20260107A"]);
    const ctw = result.find((row) => row.practice_type === "ctw");
    assert.equal(number(ctw.student_count), 0);
    assert.equal(number(ctw.full_set_count), 0);
    assert.equal(number(result.find((row) => row.practice_type === "rdl").student_count), 1);
  });

  await t.test("the first incomplete set is not filled by a later attempt or global material first", async () => {
    const result = await typeRows(db, ["20260105A"]);
    const ctw = result.find((row) => row.practice_type === "ctw");
    assert.equal(number(ctw.student_count), 0);
    assert.equal(number(ctw.full_set_count), 0);
    assert.equal(number(result.find((row) => row.practice_type === "rdl").student_count), 1);
    assert.equal(number(result.find((row) => row.practice_type === "rap").student_count), 1);
  });

  await t.test("no universe returns three zero rows", async () => {
    const result = await typeRows(db, null);
    assert.equal(result.length, 3);
    assert.ok(result.every((row) => number(row.student_count) === 0));
  });
});

test("Phase 4 migration guard checks newly referenced columns", async () => {
  const cases = [
    ["public.reading_logical_items", "scored_item_count"],
    ["public.reading_source_occurrences", "occurrence_id"],
    ["public.admin_statistics_full_set_first_group_attempts", "item_id"]
  ];

  for (const [table, column] of cases) {
    const db = new PGlite();
    await db.exec(fixtureSql);
    await db.exec(migration);
    await db.exec(`alter table ${table} drop column ${column} cascade`);
    await assert.rejects(
      () => db.exec(migration),
      /TPS_ADMIN_STATS_PHASE4_REQUIRED_COLUMN_MISSING/,
      `${table}.${column} must be required by the migration guard`
    );
  }
});
