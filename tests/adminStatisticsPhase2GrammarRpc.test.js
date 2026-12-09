const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { PGlite } = require("@electric-sql/pglite");

const ROOT = path.resolve(__dirname, "..");
const rpcSql = fs.readFileSync(
  path.join(ROOT, "supabase/admin_statistics_phase2_grammar_20261201.sql"),
  "utf8"
);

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
  create table public.admin_statistics_answer_facts (
    source_kind text not null,
    item_id text not null,
    question_id text not null,
    question_identity text not null,
    question_order integer,
    student_id text not null,
    is_valid_sample boolean not null,
    is_correct boolean,
    group_completed_at timestamptz
  );

  insert into public.questions (question_id, prompt, grammar_tags_text) values
    ('q1', 'Q1 prompt', 'A'),
    ('q2', 'Q2 prompt', 'A;B'),
    ('q3', 'Q3 prompt', 'B'),
    ('q4', 'Q4 prompt', 'A');

  insert into public.practice_item_sources
    (source_id, item_id, task_type, is_canonical)
  values
    ('s1', 'i1', 'build_sentence', true),
    ('s2', 'i2', 'build_sentence', true);

  insert into public.practice_item_question_map
    (source_id, source_question_id, logical_question_order)
  values
    ('s1', 'q1', 1),
    ('s1', 'q2', 2),
    ('s2', 'q3', 1),
    ('s2', 'q4', 2);

  insert into public.admin_statistics_answer_facts
    (source_kind, item_id, question_id, question_identity, question_order,
     student_id, is_valid_sample, is_correct, group_completed_at)
  values
    ('bas_formal', 'i1', 'q1', 'q:01', 1, 's1', true, true, '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i1', 'q1', 'q:01', 1, 's2', true, true, '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i1', 'q1', 'q:01', 1, 's3', true, true, '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i1', 'q1', 'q:01', 1, 's4', true, false, '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i1', 'q1', 'q:01', 1, 's5', true, false, '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i1', 'q2', 'q:02', 2, 's1', true, true, '2026-02-01T01:00:00Z'),

    ('bas_formal', 'i2', 'q3', 'q:01', 1, 's6', true, false, '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i2', 'q3', 'q:01', 1, 's6', true, false, '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i2', 'q3', 'q:01', 1, 's6', true, false, '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i2', 'q3', 'q:01', 1, 's6', true, false, '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i2', 'q3', 'q:01', 1, 's6', true, false, '2026-02-01T01:00:00Z'),

    ('bas_grammar', 'i2', 'q3', 'q:01', 1, 's7', true, true, '2026-02-01T01:00:00Z'),
    ('bas_grammar', 'i2', 'q3', 'q:01', 1, 's8', true, true, '2026-02-01T01:00:00Z'),
    ('bas_grammar', 'i2', 'q3', 'q:01', 1, 's9', true, false, '2026-02-01T01:00:00Z'),
    ('bas_grammar', 'i2', 'q3', 'q:01', 1, 's10', true, false, '2026-02-01T01:00:00Z'),

    ('bas_wrongbook', 'i1', 'q1', 'q:01', 1, 'w1', true, true, '2026-02-01T01:00:00Z'),
    ('bas_wrongbook', 'i1', 'q1', 'q:01', 1, 'w2', true, true, '2026-02-01T01:00:00Z'),
    ('bas_wrongbook', 'i1', 'q1', 'q:01', 1, 'w3', true, true, '2026-02-01T01:00:00Z'),
    ('bas_wrongbook', 'i1', 'q1', 'q:01', 1, 'w4', true, true, '2026-02-01T01:00:00Z'),
    ('bas_wrongbook', 'i1', 'q1', 'q:01', 1, 'w5', true, true, '2026-02-01T01:00:00Z'),

    ('bas_formal', 'i2', 'q4', 'q:02', 2, 'a1', true, true, '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i2', 'q4', 'q:02', 2, 'a2', true, true, '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i2', 'q4', 'q:02', 2, 'a3', true, true, '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i2', 'q4', 'q:02', 2, 'a4', true, true, '2026-02-01T01:00:00Z'),
    ('bas_formal', 'i2', 'q4', 'q:02', 2, 'a5', true, true, '2026-02-01T01:00:00Z'),

    ('bas_formal', 'i1', 'q1', 'q:01', 1, 'old1', true, true, '2020-01-01T01:00:00Z'),
    ('bas_formal', 'i1', 'q1', 'q:01', 1, 'unsubmitted', true, true, null);
`;

const number = (value) => Number(value);
const rows = async (db, sql, params) => (await db.query(sql, params)).rows;

test("Phase 2 grammar RPC uses distinct students, current tags and safe isolation", async (t) => {
  const db = new PGlite();
  await db.exec(fixtureSql);
  await db.exec(rpcSql);

  await t.test("parses the existing grammar tag forms once per tag", async () => {
    const result = await rows(db, `
      select
        public.admin_statistics_grammar_tags('A;B;A') as semicolon_tags,
        public.admin_statistics_grammar_tags('["A","B"]') as json_tags,
        public.admin_statistics_grammar_tags('[]') as empty_tags,
        public.admin_statistics_grammar_tags('') as blank_tags
    `);
    assert.deepEqual(result[0].semicolon_tags, ["A", "B"]);
    assert.deepEqual(result[0].json_tags, ["A", "B"]);
    assert.deepEqual(result[0].empty_tags, []);
    assert.deepEqual(result[0].blank_tags, []);
  });

  await t.test("category accuracy uses answer facts but the threshold uses distinct students", async () => {
    const categories = await rows(
      db,
      "select * from public.admin_stats_bas_grammar_categories(null, null, true, 5)"
    );
    const a = categories.find((row) => row.category === "A");
    const b = categories.find((row) => row.category === "B");

    assert.equal(number(a.valid_answers), 12);
    assert.equal(number(a.correct_answers), 10);
    assert.equal(number(a.student_count), 11);
    assert.equal(number(a.item_count), 2);
    assert.equal(number(a.question_count), 3);
    assert.equal(number(a.sampled_item_count), 2);
    assert.equal(number(a.sampled_question_count), 3);
    assert.equal(number(a.accuracy), 0.833333);
    assert.equal(number(a.accuracy_rank), 2);

    assert.equal(number(b.valid_answers), 10);
    assert.equal(number(b.correct_answers), 3);
    assert.equal(number(b.student_count), 6);
    assert.equal(number(b.item_count), 2);
    assert.equal(number(b.question_count), 2);
    assert.equal(number(b.sampled_item_count), 2);
    assert.equal(number(b.sampled_question_count), 2);
    assert.equal(number(b.accuracy), 0.3);
    assert.equal(number(b.accuracy_rank), 1);

    // Wrongbook rows must not add five students to category A.
    assert.notEqual(number(a.student_count), 16);
  });

  await t.test("specialty answers are optional and first-practice isolation is untouched", async () => {
    const formalOnly = await rows(
      db,
      "select * from public.admin_stats_bas_grammar_categories(null, null, false, 5)"
    );
    const b = formalOnly.find((row) => row.category === "B");
    assert.equal(number(b.valid_answers), 6);
    assert.equal(number(b.correct_answers), 1);
    assert.equal(number(b.student_count), 2);
    assert.equal(b.accuracy_rank, null);
    assert.equal(number(b.valid_answers), 6);

    const all = await rows(db, `
      select * from public.admin_stats_bas_grammar_categories(
        '2026-01-01', '2026-12-31', true, 5
      )
    `);
    const a = all.find((row) => row.category === "A");
    assert.equal(number(a.valid_answers), 11);
    assert.equal(number(a.correct_answers), 9);
    assert.equal(number(a.student_count), 10);
    assert.equal(number(a.accuracy), 0.818182);
  });

  await t.test("a repeated answer by one student cannot pass the five-student threshold", async () => {
    const categories = await rows(
      db,
      "select * from public.admin_stats_bas_grammar_categories(null, null, true, 5)"
    );
    const b = categories.find((row) => row.category === "B");
    assert.equal(number(b.student_count), 6);
    assert.ok(number(b.valid_answers) > number(b.student_count));
    assert.equal(number(b.accuracy_rank), 1);

    const highThreshold = await rows(
      db,
      "select * from public.admin_stats_bas_grammar_categories(null, null, true, 12)"
    );
    assert.ok(highThreshold.every((row) => row.accuracy_rank === null));

    const questions = await rows(db, `
      select * from public.admin_stats_bas_grammar_questions(
        'B', null, null, true, 5, 1, 10
      )
    `);
    const q3 = questions.find((row) => row.question_identity === "q:01");
    assert.equal(number(q3.student_count), 5);
    assert.equal(number(q3.valid_answers), 9);
    assert.equal(number(q3.accuracy), 0.222222);
    assert.equal(number(q3.accuracy_rank), 1);
  });

  await t.test("a multi-tag question contributes exactly once inside each category", async () => {
    const categories = await rows(
      db,
      "select * from public.admin_stats_bas_grammar_categories(null, null, true, 1)"
    );
    const a = categories.find((row) => row.category === "A");
    const b = categories.find((row) => row.category === "B");
    assert.equal(number(a.valid_answers), 12);
    assert.equal(number(b.valid_answers), 10);

    const aQuestions = await rows(db, `
      select * from public.admin_stats_bas_grammar_questions('A', null, null, true, 1, 1, 10)
    `);
    const q2Rows = aQuestions.filter(
      (row) => row.item_id === "i1" && row.question_identity === "q:02"
    );
    assert.equal(q2Rows.length, 1);
    assert.equal(number(q2Rows[0].valid_answers), 1);
    assert.equal(number(q2Rows[0].student_count), 1);
    assert.equal(number(aQuestions[0].total_count), 3);
  });

  await t.test("question ranking uses database pagination with stable ties", async () => {
    const pageOne = await rows(db, `
      select * from public.admin_stats_bas_grammar_questions('A', null, null, true, 5, 1, 1)
    `);
    const pageTwo = await rows(db, `
      select * from public.admin_stats_bas_grammar_questions('A', null, null, true, 5, 2, 1)
    `);
    assert.equal(pageOne.length, 1);
    assert.equal(pageTwo.length, 1);
    assert.equal(pageOne[0].question_identity, "q:01");
    assert.equal(pageTwo[0].question_identity, "q:02");
    assert.equal(number(pageOne[0].accuracy_rank), 1);
    assert.equal(number(pageTwo[0].accuracy_rank), 2);
    assert.equal(number(pageOne[0].total_count), 2);
    assert.equal(number(pageTwo[0].total_count), 2);
    assert.notEqual(pageOne[0].item_id + pageOne[0].question_identity, pageTwo[0].item_id + pageTwo[0].question_identity);

    const q1 = pageOne[0];
    assert.equal(number(q1.student_count), 6);
    assert.equal(number(q1.valid_answers), 6);
    assert.equal(number(q1.accuracy), 0.666667);
    assert.equal(number(pageTwo[0].student_count), 5);
    assert.equal(number(pageTwo[0].accuracy), 1);
  });

  await t.test("formal-only question ranking excludes a specialty-only threshold", async () => {
    const withSpecialty = await rows(db, `
      select * from public.admin_stats_bas_grammar_questions('B', null, null, true, 5, 1, 10)
    `);
    const withoutSpecialty = await rows(db, `
      select * from public.admin_stats_bas_grammar_questions('B', null, null, false, 5, 1, 10)
    `);
    assert.equal(withSpecialty.length, 1);
    assert.equal(withoutSpecialty.length, 0);
    assert.equal(number(withSpecialty[0].total_count), 1);
  });
});
