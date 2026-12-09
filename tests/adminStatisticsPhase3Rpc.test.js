const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { PGlite } = require("@electric-sql/pglite");

const ROOT = path.resolve(__dirname, "..");
const phase2Sql = fs.readFileSync(
  path.join(ROOT, "supabase/admin_statistics_phase2_grammar_20261201.sql"),
  "utf8"
);
const phase3Sql = fs.readFileSync(
  path.join(ROOT, "supabase/admin_statistics_phase3_set_detail_20261205.sql"),
  "utf8"
);

const S1 = "10000000-0000-4000-8000-000000000001";
const S2 = "10000000-0000-4000-8000-000000000002";
const S3 = "10000000-0000-4000-8000-000000000003";
const S4 = "10000000-0000-4000-8000-000000000004";
const S5 = "10000000-0000-4000-8000-000000000005";
const S6 = "10000000-0000-4000-8000-000000000006";
const S7 = "10000000-0000-4000-8000-000000000007";

const ITEM = "i1";
const QUESTION = "q:01";
const DETAIL_ITEM = "i3";
const DETAIL_QUESTION = "q:01";

const fixtureSql = `
  create role anon;
  create role authenticated;
  create role service_role bypassrls;

  create table public.questions (
    question_id text primary key,
    prompt text,
    grammar_tags_text text
  );
  create table public.practice_item_sources (
    source_id text primary key,
    item_id text not null,
    task_type text not null,
    is_canonical boolean not null default false
  );
  create table public.practice_item_question_map (
    source_id text not null,
    source_question_id text not null,
    logical_question_order integer not null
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
    is_complete boolean not null default true
  );
  create table public.admin_statistics_answer_facts (
    source_kind text not null,
    item_id text not null,
    question_id text not null,
    question_identity text not null,
    question_order integer,
    student_id uuid not null,
    group_attempt_id text not null,
    is_valid_sample boolean not null,
    is_correct boolean,
    is_graded boolean not null default true,
    is_answered boolean not null default true,
    identity_reliable boolean not null default true,
    answer_group_key text,
    raw_answer text,
    group_completed_at timestamptz
  );

  insert into public.questions (question_id, prompt, grammar_tags_text) values
    ('q1', 'Q1 prompt', 'A'),
    ('q2', 'Q2 prompt', 'A'),
    ('q3', 'Q3 prompt', 'B'),
    ('q4', 'Q4 prompt', 'A'),
    ('q5', 'Q5 prompt', 'A'),
    ('q6', 'Q6 prompt', null),
    ('q7', 'Q7 prompt', null);

  insert into public.practice_item_sources
    (source_id, item_id, task_type, is_canonical)
  values
    ('s1', 'i1', 'build_sentence', true),
    ('s2', 'i2', 'build_sentence', true),
    ('s3', 'i3', 'build_sentence', true),
    ('s5', 'i5', 'build_sentence', true),
    ('s6', 'i6', 'build_sentence', true);

  insert into public.practice_item_question_map
    (source_id, source_question_id, logical_question_order)
  values
    ('s1', 'q1', 1),
    ('s1', 'q2', 2),
    ('s2', 'q3', 1),
    ('s3', 'q4', 1),
    ('s3', 'q5', 2),
    ('s5', 'q6', 1),
    ('s6', 'q7', 1);

  insert into public.admin_statistics_students
    (student_id, full_name, email)
  values
    ('${S1}', '张三', 's1@example.com'),
    ('${S2}', '李四', 's2@example.com'),
    ('${S3}', '王五', 's3@example.com'),
    ('${S4}', '赵六', 's4@example.com'),
    ('${S5}', '孙七', 's5@example.com'),
    ('${S6}', '周八', 's6@example.com'),
    ('${S7}', '吴九', 's7@example.com');

  insert into public.admin_statistics_group_first_attempts
    (group_attempt_id, student_id, item_id, practice_type, source_kind,
     completed_at, elapsed_seconds, elapsed_seconds_complete)
  values
    ('first:s1', '${S1}', 'i1', 'build_sentence', 'bas_formal',
     '2026-02-01T01:00:00Z', 100, true),
    ('first:s2', '${S2}', 'i1', 'build_sentence', 'bas_formal',
     '2026-02-02T01:00:00Z', 200, true),
    ('first:s3', '${S3}', 'i1', 'build_sentence', 'bas_formal',
     '2026-02-03T01:00:00Z', null, false),
    ('first:s4', '${S4}', 'i1', 'build_sentence', 'bas_formal',
     '2025-12-31T01:00:00Z', 300, true),
    ('first:s7', '${S7}', 'i1', 'build_sentence', 'bas_formal',
     '2025-12-01T01:00:00Z', 400, true);

  insert into public.admin_statistics_answer_facts
    (source_kind, item_id, question_id, question_identity, question_order,
     student_id, group_attempt_id, is_valid_sample, is_correct, is_graded,
     is_answered, identity_reliable, answer_group_key, raw_answer,
     group_completed_at)
  values
    -- Correct group: highest volume. It must never occupy a paginated row.
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S4}', 'first:s4',
     true, true, true, true, true,
     'correct answer', '["correct","answer"]', '2026-02-04T01:00:00Z'),
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S5}', 'later:s5',
     true, true, true, true, true,
     'correct answer', '["correct","answer"]', '2026-02-04T01:00:00Z'),
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S6}', 'later:s6',
     true, true, true, true, true,
     'correct answer', '["correct","answer"]', '2026-02-04T01:00:00Z'),

    -- Group A: S1 twice (two valid attempts), S2 once.
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S1}', 'first:s1',
     true, false, true, true, true,
     'wrong alpha', '["wrong","alpha"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S1}', 'later:s1',
     true, false, true, true, true,
     'wrong alpha', '["wrong","alpha"]', '2026-02-05T01:00:00Z'),
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S2}', 'first:s2',
     true, false, true, true, true,
     'wrong alpha', '["wrong","alpha"]', '2026-02-02T01:00:00Z'),

    -- Group B: S1 once, S3 once.
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S1}', 'first:s1',
     true, false, true, true, true,
     'wrong beta', '["wrong","beta"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S3}', 'first:s3',
     true, false, true, true, true,
     'wrong beta', '["wrong","beta"]', '2026-02-03T01:00:00Z'),

    -- Group C: S2 once.
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S2}', 'first:s2',
     true, false, true, true, true,
     'wrong gamma', '["wrong","gamma"]', '2026-02-02T01:00:00Z'),

    -- Seven more single-student groups so page 1 cannot include the correct one.
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S1}', 'first:s1',
     true, false, true, true, true,
     'wrong d', '["wrong","d"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S1}', 'first:s1',
     true, false, true, true, true,
     'wrong e', '["wrong","e"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S1}', 'first:s1',
     true, false, true, true, true,
     'wrong f', '["wrong","f"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S1}', 'first:s1',
     true, false, true, true, true,
     'wrong g', '["wrong","g"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S1}', 'first:s1',
     true, false, true, true, true,
     'wrong h', '["wrong","h"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S1}', 'first:s1',
     true, false, true, true, true,
     'wrong i', '["wrong","i"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S1}', 'first:s1',
     true, false, true, true, true,
     'wrong j', '["wrong","j"]', '2026-02-01T01:00:00Z'),

    -- Unparseable wrong answer: valid graded sample, but no confirmable key.
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S5}', 'later:s5',
     true, false, true, true, true,
     null, '[]', '2026-02-04T01:00:00Z'),

    -- Invalid samples never enter the error distribution.
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S6}', 'later:s6',
     false, false, false, false, true,
     'ungraded wrong', '["ungraded","wrong"]', '2026-02-04T01:00:00Z'),

    -- A later attempt in range for S7. First selection must exclude it because
    -- S7's first attempt is outside the range.
    ('bas_formal', '${ITEM}', 'q1', '${QUESTION}', 1, '${S7}', 'later:s7',
     true, false, true, true, true,
     'wrong z', '["wrong","z"]', '2026-02-06T01:00:00Z'),

    -- Specialty answer joins all-practice errors only.
    ('bas_grammar', '${ITEM}', 'q1', '${QUESTION}', 1, '${S3}', 'grammar:s3',
     true, false, true, true, true,
     'wrong specialty', '["wrong","specialty"]', '2026-02-07T01:00:00Z'),

    -- Correction source must never enter all-practice errors.
    ('bas_wrongbook', '${ITEM}', 'q1', '${QUESTION}', 1, '${S6}', 'correction:s6',
     true, false, true, true, true,
     'wrong correction', '["wrong","correction"]', '2026-02-08T01:00:00Z'),

    -- Grammar category detail fixture on a separate item i3 (q:01 / q:02).
    ('bas_formal', 'i3', 'q4', 'q:01', 1, '${S1}', 'detail:s1',
     true, true, true, true, true,
     'correct detail', '["correct","detail"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i3', 'q4', 'q:01', 1, '${S2}', 'detail:s2',
     true, true, true, true, true,
     'correct detail', '["correct","detail"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i3', 'q4', 'q:01', 1, '${S3}', 'detail:s3',
     true, true, true, true, true,
     'correct detail', '["correct","detail"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i3', 'q4', 'q:01', 1, '${S4}', 'detail:s4',
     true, true, true, true, true,
     'correct detail', '["correct","detail"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i3', 'q4', 'q:01', 1, '${S5}', 'detail:s5',
     true, false, true, true, true,
     'wrong detail', '["wrong","detail"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i3', 'q4', 'q:01', 1, '${S6}', 'detail:s6',
     true, false, true, true, true,
     'wrong detail', '["wrong","detail"]', '2026-02-01T01:00:00Z'),
    ('bas_grammar', 'i3', 'q4', 'q:01', 1, '${S7}', 'detail:g7',
     true, true, true, true, true,
     'correct detail', '["correct","detail"]', '2026-02-07T01:00:00Z'),
    ('bas_grammar', 'i3', 'q4', 'q:01', 1, '${S1}', 'detail:g1',
     true, false, true, true, true,
     'wrong detail', '["wrong","detail"]', '2026-02-07T01:00:00Z'),
    ('bas_grammar', 'i3', 'q4', 'q:01', 1, '${S2}', 'detail:g2',
     true, false, true, true, true,
     'wrong detail', '["wrong","detail"]', '2026-02-07T01:00:00Z'),
    ('bas_grammar', 'i3', 'q4', 'q:01', 1, '${S3}', 'detail:g3',
     true, false, true, true, true,
     'wrong detail', '["wrong","detail"]', '2026-02-07T01:00:00Z'),

    -- Coverage only: never enters valid answers, accuracy or rank.
    ('bas_formal', 'i3', 'q4', 'q:01', 1, '${S4}', 'detail:unanswered',
     false, null, false, false, true,
     null, '', '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i3', 'q4', 'q:01', 1, '${S5}', 'detail:ungraded',
     false, null, false, true, true,
     null, '["ungraded","detail"]', '2026-02-01T01:00:00Z'),

    ('bas_formal', 'i3', 'q5', 'q:02', 2, '${S1}', 'detail:s1',
     true, false, true, true, true,
     'wrong detail q2', '["wrong","detail","q2"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i3', 'q5', 'q:02', 2, '${S2}', 'detail:s2',
     true, false, true, true, true,
     'wrong detail q2', '["wrong","detail","q2"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i3', 'q5', 'q:02', 2, '${S3}', 'detail:s3',
     true, false, true, true, true,
     'wrong detail q2', '["wrong","detail","q2"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i3', 'q5', 'q:02', 2, '${S4}', 'detail:s4',
     true, false, true, true, true,
     'wrong detail q2', '["wrong","detail","q2"]', '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i3', 'q5', 'q:02', 2, '${S5}', 'detail:s5',
     true, true, true, true, true,
     'correct detail q2', '["correct","detail","q2"]', '2026-02-01T01:00:00Z'),
    ('bas_grammar', 'i3', 'q5', 'q:02', 2, '${S6}', 'detail:g6',
     true, true, true, true, true,
     'correct detail q2', '["correct","detail","q2"]', '2026-02-07T01:00:00Z'),

    -- Exactly ten wrong groups.
    ('bas_formal', 'i5', 'q6', 'q:01', 1, '${S1}', 'ten:1',
     true, false, true, true, true,
     'ten one', '["ten","one"]', '2026-03-01T01:00:00Z'),
    ('bas_formal', 'i5', 'q6', 'q:01', 1, '${S2}', 'ten:2',
     true, false, true, true, true,
     'ten two', '["ten","two"]', '2026-03-01T01:00:00Z'),
    ('bas_formal', 'i5', 'q6', 'q:01', 1, '${S3}', 'ten:3',
     true, false, true, true, true,
     'ten three', '["ten","three"]', '2026-03-01T01:00:00Z'),
    ('bas_formal', 'i5', 'q6', 'q:01', 1, '${S4}', 'ten:4',
     true, false, true, true, true,
     'ten four', '["ten","four"]', '2026-03-01T01:00:00Z'),
    ('bas_formal', 'i5', 'q6', 'q:01', 1, '${S5}', 'ten:5',
     true, false, true, true, true,
     'ten five', '["ten","five"]', '2026-03-01T01:00:00Z'),
    ('bas_formal', 'i5', 'q6', 'q:01', 1, '${S6}', 'ten:6',
     true, false, true, true, true,
     'ten six', '["ten","six"]', '2026-03-01T01:00:00Z'),
    ('bas_formal', 'i5', 'q6', 'q:01', 1, '${S7}', 'ten:7',
     true, false, true, true, true,
     'ten seven', '["ten","seven"]', '2026-03-01T01:00:00Z'),
    ('bas_formal', 'i5', 'q6', 'q:01', 1, '${S1}', 'ten:8',
     true, false, true, true, true,
     'ten eight', '["ten","eight"]', '2026-03-01T01:00:00Z'),
    ('bas_formal', 'i5', 'q6', 'q:01', 1, '${S2}', 'ten:9',
     true, false, true, true, true,
     'ten nine', '["ten","nine"]', '2026-03-01T01:00:00Z'),
    ('bas_formal', 'i5', 'q6', 'q:01', 1, '${S3}', 'ten:10',
     true, false, true, true, true,
     'ten ten', '["ten","ten"]', '2026-03-01T01:00:00Z'),

    -- Five wrong groups.
    ('bas_formal', 'i6', 'q7', 'q:01', 1, '${S1}', 'five:1',
     true, false, true, true, true,
     'five one', '["five","one"]', '2026-03-01T01:00:00Z'),
    ('bas_formal', 'i6', 'q7', 'q:01', 1, '${S2}', 'five:2',
     true, false, true, true, true,
     'five two', '["five","two"]', '2026-03-01T01:00:00Z'),
    ('bas_formal', 'i6', 'q7', 'q:01', 1, '${S3}', 'five:3',
     true, false, true, true, true,
     'five three', '["five","three"]', '2026-03-01T01:00:00Z'),
    ('bas_formal', 'i6', 'q7', 'q:01', 1, '${S4}', 'five:4',
     true, false, true, true, true,
     'five four', '["five","four"]', '2026-03-01T01:00:00Z'),
    ('bas_formal', 'i6', 'q7', 'q:01', 1, '${S5}', 'five:5',
     true, false, true, true, true,
     'five five', '["five","five"]', '2026-03-01T01:00:00Z')
  ;
`;

const number = (value) => Number(value);
const rows = async (db, sql, params) => (await db.query(sql, params)).rows;

async function createDatabase() {
  const db = new PGlite();
  await db.exec(fixtureSql);
  await db.exec(phase2Sql);
  await db.exec(phase3Sql);
  return db;
}

test("Phase 3 RPCs keep wrong-answer pagination and student totals exact", async (t) => {
  const db = await createDatabase();
  t.after(() => db.close());

  await t.test("first-practice elapsed time never substitutes a later attempt", async () => {
    const allTime = (await rows(
      db,
      "select * from public.admin_stats_bas_set_first_elapsed($1, null, null)",
      [ITEM]
    ))[0];
    assert.equal(number(allTime.first_timed_students), 4);
    assert.equal(number(allTime.first_elapsed_seconds), 1000);
    assert.equal(number(allTime.first_average_elapsed_seconds), 250);

    const ranged = (await rows(
      db,
      "select * from public.admin_stats_bas_set_first_elapsed($1, '2026-02-01', '2026-02-28')",
      [ITEM]
    ))[0];
    assert.equal(number(ranged.first_timed_students), 2);
    assert.equal(number(ranged.first_elapsed_seconds), 300);
    assert.equal(number(ranged.first_average_elapsed_seconds), 150);
  });

  await t.test("correct and unparseable answers are removed before pagination", async () => {
    const pageOne = await rows(
      db,
      `select * from public.admin_stats_bas_error_answers(
        $1, $2, null, null, 'all', true, 1, 10
      )`,
      [ITEM, QUESTION]
    );
    assert.equal(pageOne.length, 10);
    assert.equal(number(pageOne[0].total_count), 12);
    assert.ok(pageOne.every((row) => row.answer_group_key !== "correct answer"));
    assert.ok(pageOne.every((row) => row.answer_group_key !== "wrong correction"));
    assert.ok(pageOne.every((row) => row.answer_group_key !== null));
    assert.equal(number(pageOne[0].participant_count), 7);

    const pageTwo = await rows(
      db,
      `select * from public.admin_stats_bas_error_answers(
        $1, $2, null, null, 'all', true, 2, 10
      )`,
      [ITEM, QUESTION]
    );
    assert.equal(pageTwo.length, 2);
    assert.equal(number(pageTwo[0].total_count), 12);
    const keys = new Set(pageOne.concat(pageTwo).map((row) => row.answer_group_key));
    assert.equal(keys.size, 12);
    assert.ok(keys.has("wrong specialty"));
    assert.ok(!keys.has("wrong correction"));
    assert.ok(!keys.has("correct answer"));
  });

  await t.test("sorts by distinct students then occurrences then key", async () => {
    const pageOne = await rows(
      db,
      `select * from public.admin_stats_bas_error_answers(
        $1, $2, null, null, 'all', true, 1, 10
      )`,
      [ITEM, QUESTION]
    );
    assert.equal(pageOne[0].answer_group_key, "wrong alpha");
    assert.equal(number(pageOne[0].student_count), 2);
    assert.equal(number(pageOne[0].answer_count), 3);
    assert.equal(pageOne[1].answer_group_key, "wrong beta");
    assert.equal(number(pageOne[1].student_count), 2);
    assert.equal(number(pageOne[1].answer_count), 2);
    assert.equal(pageOne[2].answer_group_key, "wrong d");
    assert.equal(number(pageOne[2].student_count), 1);
    assert.equal(number(pageOne[2].answer_count), 1);
  });

  await t.test("page boundaries are correct below, at and above ten groups", async () => {
    const five = await rows(
      db,
      `select * from public.admin_stats_bas_error_answers(
        'i6', 'q:01', null, null, 'all', true, 1, 10
      )`
    );
    assert.equal(five.length, 5);
    assert.equal(number(five[0].total_count), 5);

    const ten = await rows(
      db,
      `select * from public.admin_stats_bas_error_answers(
        'i5', 'q:01', null, null, 'all', true, 1, 10
      )`
    );
    assert.equal(ten.length, 10);
    assert.equal(number(ten[0].total_count), 10);
    const tenSecond = await rows(
      db,
      `select * from public.admin_stats_bas_error_answers(
        'i5', 'q:01', null, null, 'all', true, 2, 10
      )`
    );
    assert.equal(tenSecond.length, 0);
  });

  await t.test("first selection follows Phase 1 first identity and formal scope", async () => {
    const first = await rows(
      db,
      `select * from public.admin_stats_bas_error_answers(
        $1, $2, null, null, 'first', true, 1, 50
      )`,
      [ITEM, QUESTION]
    );
    const alpha = first.find((row) => row.answer_group_key === "wrong alpha");
    assert.equal(number(alpha.answer_count), 2);
    assert.equal(number(alpha.student_count), 2);
    assert.ok(!first.some((row) => row.answer_group_key === "wrong specialty"));
    assert.ok(!first.some((row) => row.answer_group_key === "wrong correction"));
    assert.ok(!first.some((row) => row.answer_group_key === "wrong z"));
    assert.equal(number(alpha.participant_count), 4);
  });

  await t.test("date range applies after first identity is fixed", async () => {
    const firstInRange = await rows(
      db,
      `select * from public.admin_stats_bas_error_answers(
        $1, $2, '2026-02-01', '2026-02-28', 'first', true, 1, 50
      )`,
      [ITEM, QUESTION]
    );
    // S7's first attempt is outside the range; the later in-range attempt is
    // not substituted, so 'wrong z' must stay absent.
    assert.ok(!firstInRange.some((row) => row.answer_group_key === "wrong z"));
    // S4's first attempt is outside the range, but the correct row is excluded.
    assert.ok(!firstInRange.some((row) => row.answer_group_key === "correct answer"));
  });

  await t.test("student list is distinct, paged and counts the same submissions", async () => {
    const pageOne = await rows(
      db,
      `select * from public.admin_stats_bas_error_answer_students(
        $1, $2, 'wrong alpha', null, null, 'all', true, 1, 1
      )`,
      [ITEM, QUESTION]
    );
    assert.equal(pageOne.length, 1);
    assert.equal(pageOne[0].student_id, S1);
    assert.equal(pageOne[0].display_name, "张三");
    assert.equal(number(pageOne[0].submit_count), 2);
    assert.equal(number(pageOne[0].total_count), 2);

    const pageTwo = await rows(
      db,
      `select * from public.admin_stats_bas_error_answer_students(
        $1, $2, 'wrong alpha', null, null, 'all', true, 2, 1
      )`,
      [ITEM, QUESTION]
    );
    assert.equal(pageTwo.length, 1);
    assert.equal(pageTwo[0].student_id, S2);
    assert.equal(number(pageTwo[0].submit_count), 1);
    assert.equal(number(pageTwo[0].total_count), 2);

    const group = (await rows(
      db,
      `select * from public.admin_stats_bas_error_answers(
        $1, $2, null, null, 'all', true, 1, 10
      )`,
      [ITEM, QUESTION]
    )).find((row) => row.answer_group_key === "wrong alpha");
    assert.equal(number(group.student_count), number(pageOne[0].total_count));
  });
});

test("Phase 3 grammar question detail matches the Phase 2 source ranking", async (t) => {
  const db = await createDatabase();
  t.after(() => db.close());

  await t.test("accuracy, valid answers, students and rank match the category row", async () => {
    const ranking = await rows(
      db,
      "select * from public.admin_stats_bas_grammar_questions('A', null, null, true, 5, 1, 50)"
    );
    const source = ranking.find(
      (row) => row.item_id === DETAIL_ITEM && row.question_identity === DETAIL_QUESTION
    );
    assert.ok(source);

    const detail = (await rows(
      db,
      `select * from public.admin_stats_bas_grammar_question_detail(
        'A', $1, $2, null, null, true, 5
      )`,
      [DETAIL_ITEM, DETAIL_QUESTION]
    ))[0];
    assert.equal(number(detail.valid_answers), number(source.valid_answers));
    assert.equal(number(detail.correct_answers), number(source.correct_answers));
    assert.equal(number(detail.student_count), number(source.student_count));
    assert.equal(number(detail.accuracy), number(source.accuracy));
    assert.equal(number(detail.accuracy_rank), number(source.accuracy_rank));
    assert.equal(detail.prompt, source.prompt);

    const q2 = (await rows(
      db,
      "select * from public.admin_stats_bas_grammar_question_detail('A', $1, 'q:02', null, null, true, 5)",
      [DETAIL_ITEM]
    ))[0];
    const q2Source = ranking.find(
      (row) => row.item_id === DETAIL_ITEM && row.question_identity === "q:02"
    );
    assert.ok(q2Source);
    assert.equal(number(q2.valid_answers), number(q2Source.valid_answers));
    assert.equal(number(q2.accuracy_rank), number(q2Source.accuracy_rank));
  });

  await t.test("formal-only detail excludes specialty rows", async () => {
    const detail = (await rows(
      db,
      "select * from public.admin_stats_bas_grammar_question_detail('A', $1, $2, null, null, false, 5)",
      [DETAIL_ITEM, DETAIL_QUESTION]
    ))[0];
    assert.equal(number(detail.valid_answers), 6);
    assert.equal(number(detail.correct_answers), 4);
    assert.equal(number(detail.student_count), 6);
    assert.equal(number(detail.accuracy), 0.666667);
  });

  await t.test("coverage distinguishes unanswered and ungraded rows", async () => {
    const detail = (await rows(
      db,
      "select * from public.admin_stats_bas_grammar_question_detail('A', $1, $2, null, null, true, 5)",
      [DETAIL_ITEM, DETAIL_QUESTION]
    ))[0];
    assert.ok(number(detail.answer_rows) > number(detail.valid_answers));
  });

  await t.test("functions are stable security-invoker and re-runnable", async () => {
    const attributes = await rows(db, `
      select
        p.proname,
        p.prosecdef,
        p.provolatile,
        pg_get_function_identity_arguments(p.oid) as args
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname in (
          'admin_stats_bas_set_first_elapsed',
          'admin_stats_bas_error_answers',
          'admin_stats_bas_error_answer_students',
          'admin_stats_bas_grammar_question_detail'
        )
      order by p.proname
    `);
    assert.equal(attributes.length, 4);
    assert.ok(attributes.every((row) => row.prosecdef === false));
    assert.ok(attributes.every((row) => row.provolatile === "s"));

    await db.exec(phase3Sql);
    const rerun = await rows(db, `
      select count(*)::integer as count
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname in (
          'admin_stats_bas_set_first_elapsed',
          'admin_stats_bas_error_answers',
          'admin_stats_bas_error_answer_students',
          'admin_stats_bas_grammar_question_detail'
        )
    `);
    assert.equal(number(rerun[0].count), 4);
    const stillWorks = await rows(
      db,
      "select * from public.admin_stats_bas_set_first_elapsed($1, null, null)",
      [ITEM]
    );
    assert.equal(number(stillWorks[0].first_timed_students), 4);
  });

  await t.test("service_role only", async () => {
    const privileges = await rows(
      db,
      `select
        has_function_privilege(
          'service_role',
          'public.admin_stats_bas_error_answers(text,text,date,date,text,boolean,integer,integer)',
          'execute'
        ) as service_allowed,
        has_function_privilege(
          'anon',
          'public.admin_stats_bas_error_answers(text,text,date,date,text,boolean,integer,integer)',
          'execute'
        ) as anon_allowed,
        has_function_privilege(
          'authenticated',
          'public.admin_stats_bas_error_answer_students(text,text,text,date,date,text,boolean,integer,integer)',
          'execute'
        ) as authenticated_allowed`
    );
    assert.equal(privileges[0].service_allowed, true);
    assert.equal(privileges[0].anon_allowed, false);
    assert.equal(privileges[0].authenticated_allowed, false);
  });
});
