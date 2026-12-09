const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { PGlite } = require("@electric-sql/pglite");

const ROOT = path.resolve(__dirname, "..");
const migration = fs.readFileSync(
  path.join(ROOT, "supabase/admin_statistics_phase1_20261129.sql"),
  "utf8"
);
const performanceFix = fs.readFileSync(
  path.join(ROOT, "supabase/admin_statistics_phase1_performance_fix_20261129.sql"),
  "utf8"
);
const finalOptimization = fs.readFileSync(
  path.join(ROOT, "supabase/admin_statistics_phase1_final_optimization_20261129.sql"),
  "utf8"
);

const ADMIN = "10000000-0000-4000-8000-000000000001";
const TEACHER = "10000000-0000-4000-8000-000000000002";
const A = "10000000-0000-4000-8000-000000000011";
const B = "10000000-0000-4000-8000-000000000012";
const C = "10000000-0000-4000-8000-000000000013";
const D = "10000000-0000-4000-8000-000000000014";
const E = "10000000-0000-4000-8000-000000000015";
const F = "10000000-0000-4000-8000-000000000016";
const INACTIVE = "10000000-0000-4000-8000-000000000021";
const TEST1 = "523be430-1f13-4660-8f11-1d263fc1438e";
const TEST2 = "aefbd636-e118-40b4-a7fd-4b2492bc17a3";

const MAIN_ITEM = "aaaaaaaa-0000-4000-8000-000000000001";
const FALLBACK_ITEM = "aaaaaaaa-0000-4000-8000-000000000002";
const REPAIR_ITEM = "aaaaaaaa-0000-4000-8000-000000000003";
const NORM_ITEM = "aaaaaaaa-0000-4000-8000-000000000004";
const EMPTY_ITEM = "aaaaaaaa-0000-4000-8000-000000000099";
const RANK_ITEMS = [
  "cccccccc-cccc-4ccc-8ccc-000000000001",
  "cccccccc-cccc-4ccc-8ccc-000000000002",
  "cccccccc-cccc-4ccc-8ccc-000000000003",
  "cccccccc-cccc-4ccc-8ccc-000000000004",
  "cccccccc-cccc-4ccc-8ccc-000000000005"
];

const CTW_ITEM = "reading-ctw-1";
const CTW_ITEM_2 = "reading-ctw-2";
const RDL_ITEM = "reading-rdl-1";
const RAP_ITEM = "reading-rap-1";
const NORM_CTW_ITEM = "reading-ctw-norm";
const CTW_RANK_ITEM = "reading-ctw-rank";
const RDL_RANK_ITEM = "reading-rdl-rank";
const RAP_RANK_ITEM = "reading-rap-rank";
const RANK_READING_ITEMS = [CTW_RANK_ITEM, RDL_RANK_ITEM, RAP_RANK_ITEM];

const SRC_MAIN_1 = "bbbbbbbb-0000-4000-8000-000000000001";
const SRC_MAIN_2 = "bbbbbbbb-0000-4000-8000-000000000002";
const SRC_FALLBACK = "bbbbbbbb-0000-4000-8000-000000000003";
const SRC_REPAIR = "bbbbbbbb-0000-4000-8000-000000000004";
const SRC_NORM = "bbbbbbbb-0000-4000-8000-000000000005";
const SRC_RANK = RANK_ITEMS.map(
  (_, index) => `bbbbbbbb-0000-4000-8000-00000000001${index + 1}`
);

const attemptIds = {
  a1: "30000000-0000-4000-8000-000000000001",
  a2: "30000000-0000-4000-8000-000000000002",
  b1: "30000000-0000-4000-8000-000000000003",
  c1: "30000000-0000-4000-8000-000000000004",
  d1: "30000000-0000-4000-8000-000000000005",
  e1: "30000000-0000-4000-8000-000000000006",
  f1: "30000000-0000-4000-8000-000000000007",
  admin: "30000000-0000-4000-8000-000000000011",
  teacher: "30000000-0000-4000-8000-000000000012",
  inactive: "30000000-0000-4000-8000-000000000013",
  test1: "30000000-0000-4000-8000-000000000014",
  eFallback: "30000000-0000-4000-8000-000000000020",
  eFallbackSecond: "30000000-0000-4000-8000-000000000021",
  cRepair: "30000000-0000-4000-8000-000000000022",
  normBas1: "30000000-0000-4000-8000-000000000030",
  normBas2: "30000000-0000-4000-8000-000000000031",
  grammarNew: "32000000-0000-4000-8000-000000000001",
  grammarLegacy: "32000000-0000-4000-8000-000000000002"
};

const readingAttemptIds = {
  ctwF: "40000000-0000-4000-8000-000000000001",
  rdlA: "40000000-0000-4000-8000-000000000002",
  rdlC: "40000000-0000-4000-8000-000000000003",
  rapD: "40000000-0000-4000-8000-000000000004",
  rapB: "40000000-0000-4000-8000-000000000005",
  inactive: "40000000-0000-4000-8000-000000000011",
  test1: "40000000-0000-4000-8000-000000000012",
  normCtw1: "40000000-0000-4000-8000-000000000030",
  normCtw2: "40000000-0000-4000-8000-000000000031"
};

const fullSetIds = {
  f: "50000000-0000-4000-8000-000000000001",
  c: "50000000-0000-4000-8000-000000000002",
  e: "50000000-0000-4000-8000-000000000003",
  fRetake: "50000000-0000-4000-8000-000000000004"
};

const moduleIds = {
  f1: "51000000-0000-4000-8000-000000000001",
  f2: "51000000-0000-4000-8000-000000000002",
  c1: "51000000-0000-4000-8000-000000000003",
  c2: "51000000-0000-4000-8000-000000000004",
  e1: "51000000-0000-4000-8000-000000000005",
  e2: "51000000-0000-4000-8000-000000000006",
  fRetake1: "51000000-0000-4000-8000-000000000007",
  fRetake2: "51000000-0000-4000-8000-000000000008"
};

const grammarSession = "60000000-0000-4000-8000-000000000001";
const categorySession = "61000000-0000-4000-8000-000000000001";

let nextAnswer = 1;
const answerId = (prefix) =>
  `${prefix}-0000-4000-8000-${String(nextAnswer++).padStart(12, "0")}`;

function basAnswerRows(attemptId, setId, studentId, flags, options = {}) {
  const answeredAt = options.answeredAt ?? "2026-01-01T01:00:00Z";
  const tags = options.grammarTags ?? null;
  const rows = [];
  for (let index = 0; index < flags.length; index += 1) {
    const order = index + 1;
    const correct = flags[index];
    rows.push({
      id: answerId("70000000"),
      attemptId,
      questionId: `${setId}-q${order}`,
      studentId,
      setId,
      order,
      submitted: correct ? `${setId}-correct-${order}` : `${setId}-wrong-${order}`,
      isCorrect: correct,
      tags,
      answeredAt
    });
  }
  return rows;
}

const basAnswerSql = (rows) =>
  rows
    .map(
      (row) => `(
        '${row.id}', '${row.attemptId}', '${row.questionId}', '${row.studentId}',
        '${row.setId}', ${row.order}, '${row.submitted}', '${row.submitted}',
        ${row.isCorrect}, 20, ${row.tags === null ? "null" : `'${row.tags}'`},
        '${row.answeredAt}'
      )`
    )
    .join(",\n");

const allBasAnswers = [];
const basAttemptRows = [];

// Main logical BAS set: one canonical source and one reused source.
const mainFlagsA1 = Array.from({ length: 10 }, (_, index) => index !== 9);
const mainFlagsA2 = Array.from({ length: 10 }, () => true);
const mainFlagsB = Array.from({ length: 10 }, (_, index) => index > 1);
const mainFlagsC = Array.from({ length: 10 }, (_, index) => index > 2);
const mainFlagsD = Array.from({ length: 10 }, (_, index) => index > 3);
const mainFlagsE = Array.from({ length: 10 }, (_, index) => index > 4);

basAttemptRows.push(
  [attemptIds.a1, A, "set-main-1", 9, 10, 600, "2026-01-01T01:00:00Z"],
  [attemptIds.a2, A, "set-main-2", 10, 10, 500, "2026-01-02T01:00:00Z"],
  [attemptIds.b1, B, "set-main-2", 8, 10, 610, "2026-01-03T01:00:00Z"],
  [attemptIds.c1, C, "set-main-1", 7, 10, 620, "2026-01-04T01:00:00Z"],
  [attemptIds.d1, D, "set-main-2", 6, 10, 630, "2026-01-05T01:00:00Z"],
  [attemptIds.e1, E, "set-main-1", 5, 10, 640, "2026-01-06T01:00:00Z"],
  [attemptIds.f1, F, "set-main-1", 0, 10, 650, "2026-01-07T01:00:00Z"],
  [attemptIds.admin, ADMIN, "set-main-1", 10, 10, 100, "2026-01-01T01:00:00Z"],
  [attemptIds.teacher, TEACHER, "set-main-1", 10, 10, 100, "2026-01-01T01:00:00Z"],
  [attemptIds.inactive, INACTIVE, "set-main-1", 10, 10, 100, "2026-01-01T01:00:00Z"],
  [attemptIds.test1, TEST1, "set-main-1", 10, 10, 100, "2026-01-01T01:00:00Z"]
);

allBasAnswers.push(
  ...basAnswerRows(attemptIds.a1, "set-main-1", A, mainFlagsA1, {
    answeredAt: "2026-01-01T01:00:00Z"
  }),
  ...basAnswerRows(attemptIds.a2, "set-main-2", A, mainFlagsA2, {
    answeredAt: "2026-01-02T01:00:00Z"
  }),
  ...basAnswerRows(attemptIds.b1, "set-main-2", B, mainFlagsB, {
    answeredAt: "2026-01-03T01:00:00Z",
    grammarTags: "snapshot-b"
  }),
  ...basAnswerRows(attemptIds.c1, "set-main-1", C, mainFlagsC, {
    answeredAt: "2026-01-04T01:00:00Z"
  }),
  ...basAnswerRows(attemptIds.d1, "set-main-2", D, mainFlagsD, {
    answeredAt: "2026-01-05T01:00:00Z"
  }),
  ...basAnswerRows(attemptIds.e1, "set-main-1", E, mainFlagsE, {
    answeredAt: "2026-01-06T01:00:00Z"
  })
);

// Fallback item: saved score is invalid, only 4 of 10 answer rows exist.
basAttemptRows.push([
  attemptIds.eFallback,
  E,
  "set-fallback-1",
  15,
  10,
  300,
  "2026-01-08T01:00:00Z"
]);
allBasAnswers.push(
  ...basAnswerRows(attemptIds.eFallback, "set-fallback-1", E, [true, true, true, false], {
    answeredAt: "2026-01-08T01:00:00Z"
  })
);
basAttemptRows.push(
  [
    attemptIds.eFallbackSecond,
    E,
    "set-fallback-1",
    10,
    10,
    300,
    "2026-01-09T01:00:00Z"
  ],
  [attemptIds.cRepair, C, "set-repair-1", 15, 10, 500, "2026-01-11T01:00:00Z"]
);
allBasAnswers.push(
  ...basAnswerRows(
    attemptIds.cRepair,
    "set-repair-1",
    C,
    [true, true, true, true, true, true, false, false, false, false],
    { answeredAt: "2026-01-11T01:00:00Z" }
  )
);

const normBasFlags = [...Array.from({ length: 9 }, () => true), false];
const normBas1Rows = basAnswerRows(
  attemptIds.normBas1,
  "set-norm-1",
  A,
  normBasFlags,
  { answeredAt: "2026-01-12T01:00:00Z" }
);
const normBas2Rows = basAnswerRows(
  attemptIds.normBas2,
  "set-norm-1",
  A,
  normBasFlags,
  { answeredAt: "2026-01-13T01:00:00Z" }
);
normBas1Rows[9].submitted = '["wrong   chunk","TAIL"]';
normBas2Rows[9].submitted = "wrong chunk|tail";
basAttemptRows.push(
  [attemptIds.normBas1, A, "set-norm-1", 9, 10, 500, "2026-01-12T01:00:00Z"],
  [attemptIds.normBas2, A, "set-norm-1", 9, 10, 500, "2026-01-13T01:00:00Z"]
);
allBasAnswers.push(...normBas1Rows, ...normBas2Rows);

// Ranking items: attempt-layer only, no answer rows.
const rankScores = [
  [8, 5],
  [8, 5],
  [9, 5],
  [7, 4],
  [7, 5]
];
for (const [index, itemId] of RANK_ITEMS.entries()) {
  const [correct, studentCount] = rankScores[index];
  for (let studentIndex = 0; studentIndex < studentCount; studentIndex += 1) {
    const student = [A, B, C, D, E][studentIndex];
    const id = `31000000-0000-4000-8000-${String(index + 1).padStart(2, "0")}${String(studentIndex).padStart(10, "0")}`;
    basAttemptRows.push([
      id,
      student,
      `set-rank-${index + 1}`,
      correct,
      10,
      500,
      `2026-01-${String(10 + index).padStart(2, "0")}T0${studentIndex}:00:00Z`
    ]);
  }
}

// New grammar session attempt and a legacy grammar attempt.
basAttemptRows.push(
  [attemptIds.grammarNew, A, `grammar-random-${grammarSession}`, 9, 10, 300, "2026-01-09T01:00:00Z"],
  [attemptIds.grammarLegacy, B, "grammar-all-2025", 8, 10, 240, "2026-01-10T01:00:00Z"]
);

const grammarFlags = Array.from({ length: 10 }, (_, index) => index !== 2);
allBasAnswers.push(
  ...basAnswerRows(attemptIds.grammarNew, "set-main-1", A, grammarFlags, {
    answeredAt: "2026-01-09T01:00:00Z"
  }),
  ...basAnswerRows(
    attemptIds.grammarLegacy,
    "set-main-2",
    B,
    Array.from({ length: 10 }, (_, index) => index > 2),
    { answeredAt: "2026-01-10T01:00:00Z" }
  )
);

const basAttemptSql = basAttemptRows
  .map(
    (row) => `(
      '${row[0]}', '${row[1]}', '${row[2]}', ${row[3]}, ${row[4]}, ${row[5]},
      '${row[6]}', '${row[6]}'
    )`
  )
  .join(",\n");

// Reading ranking / normalization fixture rows.
const rankStudents = [A, B, C, D, E];
const readingFixtureAttempts = [
  {
    id: readingAttemptIds.normCtw1,
    student: B,
    item: NORM_CTW_ITEM,
    task: "ctw",
    total: 1,
    correct: 0,
    submitted: "2026-01-14T01:00:00Z"
  },
  {
    id: readingAttemptIds.normCtw2,
    student: B,
    item: NORM_CTW_ITEM,
    task: "ctw",
    total: 1,
    correct: 0,
    submitted: "2026-01-15T01:00:00Z"
  }
];
const readingFixtureAnswers = [
  {
    id: "44000000-0000-4000-8000-000000000001",
    attempt: readingAttemptIds.normCtw1,
    item: NORM_CTW_ITEM,
    question: "ctw-norm-q1",
    slot: "s1",
    kind: "ctw_slot",
    answer: " WRONG ",
    correct: false,
    at: "2026-01-14T01:00:00Z"
  },
  {
    id: "44000000-0000-4000-8000-000000000002",
    attempt: readingAttemptIds.normCtw2,
    item: NORM_CTW_ITEM,
    question: "ctw-norm-q1",
    slot: "s1",
    kind: "ctw_slot",
    answer: "wrong",
    correct: false,
    at: "2026-01-15T01:00:00Z"
  }
];

const readingRankSpecs = [
  {
    code: "01",
    item: CTW_RANK_ITEM,
    task: "ctw",
    total: 1,
    correct: 1,
    day: "16",
    answers: [{ question: "ctw-rank-q1", slot: "s1", kind: "ctw_slot", answer: "right", correct: true }]
  },
  {
    code: "02",
    item: RDL_RANK_ITEM,
    task: "rdl",
    total: 2,
    correct: 1,
    day: "17",
    answers: [
      { question: "rdl-rank-q1", slot: null, kind: "option", answer: "A", correct: true },
      { question: "rdl-rank-q2", slot: null, kind: "option", answer: "B", correct: false }
    ]
  },
  {
    code: "03",
    item: RAP_RANK_ITEM,
    task: "rap",
    total: 2,
    correct: 0,
    day: "18",
    answers: [
      { question: "rap-rank-q1", slot: null, kind: "option", answer: "B", correct: false },
      { question: "rap-rank-q2", slot: null, kind: "option", answer: "B", correct: false }
    ]
  }
];

for (const spec of readingRankSpecs) {
  for (const [studentIndex, student] of rankStudents.entries()) {
    const id = `43000000-0000-4000-8000-${spec.code}${String(studentIndex).padStart(10, "0")}`;
    const submitted = `2026-01-${spec.day}T0${studentIndex}:00:00Z`;
    readingFixtureAttempts.push({
      id,
      student,
      item: spec.item,
      task: spec.task,
      total: spec.total,
      correct: spec.correct,
      submitted
    });
    for (const [answerIndex, answer] of spec.answers.entries()) {
      readingFixtureAnswers.push({
        id: `44000000-0000-4000-8000-${spec.code}${String(studentIndex).padStart(2, "0")}${String(answerIndex + 1).padStart(8, "0")}`,
        attempt: id,
        item: spec.item,
        question: answer.question,
        slot: answer.slot,
        kind: answer.kind,
        answer: answer.answer,
        correct: answer.correct,
        at: submitted
      });
    }
  }
}

const readingFixtureAttemptSql = readingFixtureAttempts
  .map(
    (row) => `(
      '${row.id}', '${row.student}', '${row.item}', '${row.task}', 'submitted',
      60, '${row.submitted}', '${row.submitted}', ${row.total}, ${row.correct}
    )`
  )
  .join(",\n");

const readingFixtureAnswerSql = readingFixtureAnswers
  .map(
    (row) => `(
      '${row.id}', '${row.attempt}', '${row.item}', '${row.question}',
      ${row.slot === null ? "null" : `'${row.slot}'`}, '${row.kind}',
      '${row.answer.replace(/'/g, "''")}', ${row.correct}, 10, '${row.at}'
    )`
  )
  .join(",\n");

const fixtureSql = `
  create role anon;
  create role authenticated;
  create role service_role bypassrls;

  create table public.profiles (
    id uuid primary key,
    role text not null,
    is_active boolean not null default true,
    full_name text,
    email text,
    created_at timestamptz not null default now()
  );
  create table public.attempts (
    attempt_id uuid primary key,
    student_id uuid not null,
    set_id text not null,
    correct_count integer,
    total_questions integer,
    time_spent_seconds integer,
    started_at timestamptz,
    submitted_at timestamptz
  );
  create table public.attempt_answers (
    attempt_answer_id uuid primary key,
    attempt_id uuid not null,
    question_id text not null,
    student_id uuid not null,
    set_id text not null,
    question_order integer,
    submitted_order_text text,
    correct_order_text text,
    is_correct boolean,
    question_time_seconds integer,
    grammar_tags_text text,
    answered_at timestamptz
  );
  create table public.questions (
    question_id text primary key,
    set_id text not null,
    question_order integer,
    options_text text,
    correct_order_text text,
    grammar_tags_text text
  );
  create table public.practice_items (
    item_id uuid primary key,
    task_type text not null
  );
  create table public.practice_item_sources (
    source_id uuid primary key,
    item_id uuid not null,
    task_type text not null,
    source_set_id text,
    source_question_id text,
    is_canonical boolean not null default false
  );
  create table public.practice_item_question_map (
    source_id uuid not null,
    source_question_id text not null,
    source_question_order integer not null,
    logical_question_order integer not null
  );

  create table public.reading_logical_items (
    logical_item_id text primary key,
    module text not null,
    scored_item_count integer not null,
    is_active boolean not null default true
  );
  create table public.reading_questions (
    question_id text primary key,
    logical_item_id text not null,
    question_order integer not null,
    module text not null,
    question_type text not null,
    question_category text
  );
  create table public.reading_ctw_slots (
    question_id text not null,
    slot_id text not null,
    slot_order integer not null,
    primary key (question_id, slot_id)
  );
  create table public.reading_question_options (
    question_id text not null,
    option_id text not null,
    option_order integer not null,
    option_text text not null,
    primary key (question_id, option_id)
  );
  create table public.reading_attempts (
    attempt_id uuid primary key,
    student_id uuid not null,
    logical_item_id text not null,
    task_type text not null,
    status text not null,
    elapsed_seconds integer not null default 0,
    started_at timestamptz,
    submitted_at timestamptz,
    total_points integer not null default 0,
    correct_points integer not null default 0
  );
  create table public.reading_attempt_answers (
    attempt_answer_id uuid primary key,
    attempt_id uuid not null,
    logical_item_id text not null,
    question_id text not null,
    slot_id text,
    answer_kind text not null,
    student_answer text,
    is_correct boolean,
    question_time_seconds integer,
    created_at timestamptz
  );
  create table public.reading_source_occurrences (
    occurrence_id text primary key,
    logical_item_id text not null,
    occurrence_date date not null,
    source_label text not null,
    source_module text not null
  );
  create table public.reading_full_set_attempts (
    attempt_id uuid primary key,
    student_id uuid not null,
    full_set_id text not null,
    status text not null,
    current_module smallint not null default 1,
    started_at timestamptz,
    completed_at timestamptz
  );
  create table public.reading_full_set_module_attempts (
    module_attempt_id uuid primary key,
    attempt_id uuid not null,
    module_number smallint not null,
    status text not null,
    time_limit_seconds integer not null default 540,
    started_at timestamptz,
    deadline_at timestamptz,
    submitted_at timestamptz,
    total_points integer not null default 0,
    correct_points integer not null default 0
  );
  create table public.reading_full_set_answers (
    answer_id uuid primary key,
    module_attempt_id uuid not null,
    occurrence_id text not null,
    logical_item_id text not null,
    question_id text not null,
    slot_id text,
    answer_kind text not null,
    student_answer text,
    is_correct boolean,
    question_time_seconds integer,
    created_at timestamptz,
    updated_at timestamptz
  );
  create table public.bas_grammar_practice_sessions (
    session_id uuid primary key,
    student_id uuid not null,
    category text,
    status text not null,
    elapsed_seconds integer not null default 0,
    total_questions integer not null default 0,
    correct_count integer not null default 0,
    attempt_id uuid,
    started_at timestamptz,
    completed_at timestamptz
  );
  create table public.reading_question_category_sessions (
    session_id uuid primary key,
    student_id uuid not null,
    question_category text not null,
    status text not null,
    elapsed_seconds integer not null default 0,
    total_points integer not null default 0,
    correct_points integer not null default 0,
    completed_at timestamptz
  );
  create table public.reading_question_category_session_answers (
    answer_id uuid primary key,
    session_id uuid not null,
    logical_item_id text not null,
    question_id text not null,
    answer_kind text not null,
    student_answer text,
    is_correct boolean not null,
    question_time_seconds integer not null,
    created_at timestamptz
  );

  create function public.reading_occurrence_full_set_id(p_occurrence_date date, p_source_label text)
  returns text language plpgsql immutable as $$
  declare v_match text[];
  begin
    v_match := regexp_match(p_source_label, '^(\\d{1,2})\\.(\\d{1,2})([A-Za-z]*)$');
    if v_match is null
      or v_match[1]::integer <> extract(month from p_occurrence_date)::integer
      or v_match[2]::integer <> extract(day from p_occurrence_date)::integer then
      return null;
    end if;
    return to_char(p_occurrence_date, 'YYYYMMDD') || v_match[3];
  end;
  $$;

  insert into public.profiles (id, role, is_active, full_name, email) values
    ('${ADMIN}', 'admin', true, 'Admin', 'admin@example.test'),
    ('${TEACHER}', 'teacher', true, 'Teacher', 'teacher@example.test'),
    ('${A}', 'student', true, 'Student A', 'a@example.test'),
    ('${B}', 'student', true, 'Student B', 'b@example.test'),
    ('${C}', 'student', true, 'Student C', 'c@example.test'),
    ('${D}', 'student', true, 'Student D', 'd@example.test'),
    ('${E}', 'student', true, 'Student E', 'e@example.test'),
    ('${F}', 'student', true, 'Student F', 'f@example.test'),
    ('${INACTIVE}', 'student', false, 'Inactive', 'inactive@example.test'),
    ('${TEST1}', 'student', true, 'jiangzhuocheng2', 'test1@example.test'),
    ('${TEST2}', 'student', true, 'xiongmaoyan2', 'test2@example.test');

  insert into public.practice_items (item_id, task_type) values
    ('${MAIN_ITEM}', 'build_sentence'),
    ('${FALLBACK_ITEM}', 'build_sentence'),
    ('${REPAIR_ITEM}', 'build_sentence'),
    ('${NORM_ITEM}', 'build_sentence'),
    ('${EMPTY_ITEM}', 'build_sentence'),
    ${RANK_ITEMS.map((id) => `('${id}', 'build_sentence')`).join(",\n    ")};

  insert into public.practice_item_sources
    (source_id, item_id, task_type, source_set_id, source_question_id, is_canonical)
  values
    ('${SRC_MAIN_1}', '${MAIN_ITEM}', 'build_sentence', 'set-main-1', null, true),
    ('${SRC_MAIN_2}', '${MAIN_ITEM}', 'build_sentence', 'set-main-2', null, false),
    ('${SRC_FALLBACK}', '${FALLBACK_ITEM}', 'build_sentence', 'set-fallback-1', null, true),
    ('${SRC_REPAIR}', '${REPAIR_ITEM}', 'build_sentence', 'set-repair-1', null, true),
    ('${SRC_NORM}', '${NORM_ITEM}', 'build_sentence', 'set-norm-1', null, true),
    ${SRC_RANK.map(
      (id, index) =>
        `('${id}', '${RANK_ITEMS[index]}', 'build_sentence', 'set-rank-${index + 1}', null, true)`
    ).join(",\n    ")};

  insert into public.practice_item_question_map
    (source_id, source_question_id, source_question_order, logical_question_order)
  select source_id::uuid, source_set_id || '-q' || n, n, n
  from (
    values
      ('${SRC_MAIN_1}', 'set-main-1'),
      ('${SRC_MAIN_2}', 'set-main-2'),
      ('${SRC_FALLBACK}', 'set-fallback-1'),
      ('${SRC_REPAIR}', 'set-repair-1'),
      ('${SRC_NORM}', 'set-norm-1'),
      ${SRC_RANK.map((id, index) => `('${id}', 'set-rank-${index + 1}')`).join(",\n      ")}
  ) source(source_id, source_set_id)
  cross join generate_series(1, 10) n;

  insert into public.questions (question_id, set_id, question_order, grammar_tags_text)
  select source_set_id || '-q' || n, source_set_id, n, 'tag-main'
  from (
    values ('set-main-1'), ('set-main-2'), ('set-fallback-1'),
      ('set-repair-1'), ('set-norm-1')
  ) source(source_set_id)
  cross join generate_series(1, 10) n;

  update public.questions
  set options_text = 'Wrong Chunk|Tail|Distractor',
      correct_order_text = 'Right Chunk|Tail'
  where question_id = 'set-norm-1-q10';

  insert into public.attempts
    (attempt_id, student_id, set_id, correct_count, total_questions,
     time_spent_seconds, started_at, submitted_at)
  values ${basAttemptSql};

  insert into public.attempt_answers
    (attempt_answer_id, attempt_id, question_id, student_id, set_id,
     question_order, submitted_order_text, correct_order_text, is_correct,
     question_time_seconds, grammar_tags_text, answered_at)
  values ${basAnswerSql(allBasAnswers)};

  insert into public.bas_grammar_practice_sessions
    (session_id, student_id, category, status, elapsed_seconds,
     total_questions, correct_count, attempt_id, started_at, completed_at)
  values
    ('${grammarSession}', '${A}', '定语从句', 'completed', 300, 10, 9,
     '${attemptIds.grammarNew}', '2026-01-09T00:55:00Z', '2026-01-09T01:05:00Z');

  insert into public.reading_logical_items
    (logical_item_id, module, scored_item_count, is_active)
  values
    ('${CTW_ITEM}', 'ctw', 3, false),
    ('${CTW_ITEM_2}', 'ctw', 1, true),
    ('${RDL_ITEM}', 'rdl', 2, true),
    ('${RAP_ITEM}', 'rap', 5, true);

  insert into public.reading_questions
    (question_id, logical_item_id, question_order, module, question_type, question_category)
  values
    ('ctw-q1', '${CTW_ITEM}', 1, 'ctw', 'ctw', null),
    ('ctw2-q1', '${CTW_ITEM_2}', 1, 'ctw', 'ctw', null),
    ('rdl-q1', '${RDL_ITEM}', 1, 'rdl', 'rdl', null),
    ('rdl-q2', '${RDL_ITEM}', 2, 'rdl', 'rdl', null),
    ('rap-q1', '${RAP_ITEM}', 1, 'rap', 'rap_multiple_choice', '推断题'),
    ('rap-q2', '${RAP_ITEM}', 2, 'rap', 'rap_multiple_choice', '推断题'),
    ('rap-q3', '${RAP_ITEM}', 3, 'rap', 'rap_multiple_choice', '修辞目的题'),
    ('rap-q4', '${RAP_ITEM}', 4, 'rap', 'rap_multiple_choice', '推断题'),
    ('rap-q5', '${RAP_ITEM}', 5, 'rap', 'rap_multiple_choice', '推断题');

  insert into public.reading_ctw_slots (question_id, slot_id, slot_order) values
    ('ctw-q1', 's1', 1), ('ctw-q1', 's2', 2), ('ctw-q1', 's3', 3),
    ('ctw2-q1', 's1', 1);

  insert into public.reading_question_options
    (question_id, option_id, option_order, option_text)
  values
    ('rdl-q1', 'A', 1, 'Option A'), ('rdl-q1', 'B', 2, 'Option B'),
    ('rdl-q1', 'C', 3, 'Option C'), ('rdl-q1', 'D', 4, 'Option D'),
    ('rap-q1', 'A', 1, 'Option A'), ('rap-q1', 'B', 2, 'Option B'),
    ('rap-q1', 'C', 3, 'Option C'), ('rap-q1', 'D', 4, 'Option D');

  insert into public.reading_source_occurrences
    (occurrence_id, logical_item_id, occurrence_date, source_label, source_module)
  values
    ('OC1', '${CTW_ITEM}', '2026-01-25', '1.25A', 'm1'),
    ('OC2', '${CTW_ITEM}', '2026-01-26', 'legacy-A', 'm1'),
    ('OC3', '${CTW_ITEM_2}', '2026-01-26', 'legacy-B', 'm1'),
    ('OC4', '${CTW_ITEM_2}', '2026-01-28', 'legacy-C', 'm1'),
    ('OR1', '${RAP_ITEM}', '2026-01-25', '1.25B', 'm2'),
    ('OR2', '${RDL_ITEM}', '2026-01-26', 'legacy-D', 'm2'),
    ('OR3', '${RDL_ITEM}', '2026-01-28', 'legacy-E', 'm2');

  insert into public.reading_attempts
    (attempt_id, student_id, logical_item_id, task_type, status,
     elapsed_seconds, started_at, submitted_at, total_points, correct_points)
  values
    ('${readingAttemptIds.ctwF}', '${F}', '${CTW_ITEM}', 'ctw', 'submitted', 300,
     '2026-01-20T00:55:00Z', '2026-01-20T01:00:00Z', 3, 1),
    ('${readingAttemptIds.rdlA}', '${A}', '${RDL_ITEM}', 'rdl', 'submitted', 200,
     '2026-01-23T00:55:00Z', '2026-01-23T01:00:00Z', 2, 2),
    ('${readingAttemptIds.rdlC}', '${C}', '${RDL_ITEM}', 'rdl', 'submitted', 210,
     '2026-01-21T00:55:00Z', '2026-01-21T01:00:00Z', 2, 1),
    ('${readingAttemptIds.rapD}', '${D}', '${RAP_ITEM}', 'rap', 'submitted', 220,
     '2026-01-22T00:55:00Z', '2026-01-22T01:00:00Z', 5, 4),
    ('${readingAttemptIds.rapB}', '${B}', '${RAP_ITEM}', 'rap', 'submitted', 230,
     '2026-01-24T00:55:00Z', '2026-01-24T01:00:00Z', 5, 3),
    ('${readingAttemptIds.inactive}', '${INACTIVE}', '${CTW_ITEM}', 'ctw', 'submitted', 100,
     '2026-01-20T00:55:00Z', '2026-01-20T01:00:00Z', 3, 3),
    ('${readingAttemptIds.test1}', '${TEST1}', '${CTW_ITEM}', 'ctw', 'submitted', 100,
     '2026-01-20T00:55:00Z', '2026-01-20T01:00:00Z', 3, 3);

  insert into public.reading_attempt_answers
    (attempt_answer_id, attempt_id, logical_item_id, question_id, slot_id,
     answer_kind, student_answer, is_correct, question_time_seconds, created_at)
  values
    ('${answerId("80000000")}', '${readingAttemptIds.ctwF}', '${CTW_ITEM}', 'ctw-q1',
     's1', 'ctw_slot', 'alpha', true, 20, '2026-01-20T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.ctwF}', '${CTW_ITEM}', 'ctw-q1',
     's2', 'ctw_slot', 'wrong', false, 20, '2026-01-20T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.ctwF}', '${CTW_ITEM}', 'ctw-q1',
     's3', 'ctw_slot', null, false, 20, '2026-01-20T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.rdlA}', '${RDL_ITEM}', 'rdl-q1',
     null, 'option', 'A', true, 20, '2026-01-23T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.rdlA}', '${RDL_ITEM}', 'rdl-q2',
     null, 'option', 'B', true, 20, '2026-01-23T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.rdlC}', '${RDL_ITEM}', 'rdl-q1',
     null, 'option', 'A', true, 20, '2026-01-21T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.rdlC}', '${RDL_ITEM}', 'rdl-q2',
     null, 'option', 'C', false, 20, '2026-01-21T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.rapD}', '${RAP_ITEM}', 'rap-q1',
     null, 'option', 'A', true, 20, '2026-01-22T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.rapD}', '${RAP_ITEM}', 'rap-q2',
     null, 'option', 'A', true, 20, '2026-01-22T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.rapD}', '${RAP_ITEM}', 'rap-q3',
     null, 'option', 'A', true, 20, '2026-01-22T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.rapD}', '${RAP_ITEM}', 'rap-q4',
     null, 'option', 'A', true, 20, '2026-01-22T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.rapD}', '${RAP_ITEM}', 'rap-q5',
     null, 'option', 'B', false, 20, '2026-01-22T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.rapB}', '${RAP_ITEM}', 'rap-q1',
     null, 'option', 'A', true, 20, '2026-01-24T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.rapB}', '${RAP_ITEM}', 'rap-q2',
     null, 'option', 'A', true, 20, '2026-01-24T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.rapB}', '${RAP_ITEM}', 'rap-q3',
     null, 'option', 'A', true, 20, '2026-01-24T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.rapB}', '${RAP_ITEM}', 'rap-q4',
     null, 'option', 'B', false, 20, '2026-01-24T01:00:00Z'),
    ('${answerId("80000000")}', '${readingAttemptIds.rapB}', '${RAP_ITEM}', 'rap-q5',
     null, 'option', 'B', false, 20, '2026-01-24T01:00:00Z');

  insert into public.reading_full_set_attempts
    (attempt_id, student_id, full_set_id, status, current_module, started_at, completed_at)
  values
    ('${fullSetIds.f}', '${F}', '20260125A', 'completed', 2,
     '2026-01-25T01:00:00Z', '2026-01-25T04:00:00Z'),
    ('${fullSetIds.c}', '${C}', '20260126A', 'completed', 2,
     '2026-01-26T01:00:00Z', '2026-01-26T04:00:00Z'),
    ('${fullSetIds.e}', '${E}', '20260128A', 'completed', 2,
     '2026-01-28T01:00:00Z', '2026-01-28T04:00:00Z');

  insert into public.reading_full_set_module_attempts
    (module_attempt_id, attempt_id, module_number, status, time_limit_seconds,
     started_at, deadline_at, submitted_at, total_points, correct_points)
  values
    ('${moduleIds.f1}', '${fullSetIds.f}', 1, 'submitted', 540,
     '2026-01-25T01:00:00Z', '2026-01-25T01:09:00Z', '2026-01-25T02:00:00Z', 3, 3),
    ('${moduleIds.f2}', '${fullSetIds.f}', 2, 'submitted', 1110,
     '2026-01-25T02:10:00Z', '2026-01-25T02:28:30Z', '2026-01-25T04:00:00Z', 5, 4),
    ('${moduleIds.c1}', '${fullSetIds.c}', 1, 'submitted', 540,
     '2026-01-26T01:00:00Z', '2026-01-26T01:09:00Z', '2026-01-26T02:00:00Z', 4, 3),
    ('${moduleIds.c2}', '${fullSetIds.c}', 2, 'submitted', 1110,
     '2026-01-26T02:10:00Z', '2026-01-26T02:28:30Z', '2026-01-26T04:00:00Z', 2, 1),
    ('${moduleIds.e1}', '${fullSetIds.e}', 1, 'submitted', 540,
     '2026-01-28T01:00:00Z', '2026-01-28T01:09:00Z', '2026-01-28T02:00:00Z', 1, 0),
    ('${moduleIds.e2}', '${fullSetIds.e}', 2, 'submitted', 1110,
     '2026-01-28T02:10:00Z', '2026-01-28T02:28:30Z', '2026-01-28T04:00:00Z', 2, 1);

  insert into public.reading_full_set_answers
    (answer_id, module_attempt_id, occurrence_id, logical_item_id, question_id,
     slot_id, answer_kind, student_answer, is_correct, question_time_seconds,
     created_at, updated_at)
  values
    ('${answerId("90000000")}', '${moduleIds.f1}', 'OC1', '${CTW_ITEM}', 'ctw-q1',
     's1', 'ctw_slot', 'alpha', true, 30, '2026-01-25T02:00:00Z', '2026-01-25T02:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.f1}', 'OC1', '${CTW_ITEM}', 'ctw-q1',
     's2', 'ctw_slot', 'beta', true, 30, '2026-01-25T02:00:00Z', '2026-01-25T02:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.f1}', 'OC1', '${CTW_ITEM}', 'ctw-q1',
     's3', 'ctw_slot', 'gamma', true, 30, '2026-01-25T02:00:00Z', '2026-01-25T02:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.f2}', 'OR1', '${RAP_ITEM}', 'rap-q1',
     null, 'option', 'A', true, 30, '2026-01-25T04:00:00Z', '2026-01-25T04:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.f2}', 'OR1', '${RAP_ITEM}', 'rap-q2',
     null, 'option', 'A', true, 30, '2026-01-25T04:00:00Z', '2026-01-25T04:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.f2}', 'OR1', '${RAP_ITEM}', 'rap-q3',
     null, 'option', 'A', true, 30, '2026-01-25T04:00:00Z', '2026-01-25T04:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.f2}', 'OR1', '${RAP_ITEM}', 'rap-q4',
     null, 'option', 'A', true, 30, '2026-01-25T04:00:00Z', '2026-01-25T04:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.f2}', 'OR1', '${RAP_ITEM}', 'rap-q5',
     null, 'option', 'B', false, 30, '2026-01-25T04:00:00Z', '2026-01-25T04:00:00Z'),

    ('${answerId("90000000")}', '${moduleIds.c1}', 'OC2', '${CTW_ITEM}', 'ctw-q1',
     's1', 'ctw_slot', 'alpha', true, 30, '2026-01-26T02:00:00Z', '2026-01-26T02:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.c1}', 'OC2', '${CTW_ITEM}', 'ctw-q1',
     's2', 'ctw_slot', 'beta', true, 30, '2026-01-26T02:00:00Z', '2026-01-26T02:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.c1}', 'OC2', '${CTW_ITEM}', 'ctw-q1',
     's3', 'ctw_slot', 'wrong-c', false, 30, '2026-01-26T02:00:00Z', '2026-01-26T02:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.c1}', 'OC3', '${CTW_ITEM_2}', 'ctw2-q1',
     's1', 'ctw_slot', 'alpha', true, 30, '2026-01-26T02:00:00Z', '2026-01-26T02:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.c2}', 'OR2', '${RDL_ITEM}', 'rdl-q1',
     null, 'option', 'A', true, 30, '2026-01-26T04:00:00Z', '2026-01-26T04:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.c2}', 'OR2', '${RDL_ITEM}', 'rdl-q2',
     null, 'option', 'C', false, 30, '2026-01-26T04:00:00Z', '2026-01-26T04:00:00Z'),

    ('${answerId("90000000")}', '${moduleIds.e1}', 'OC4', '${CTW_ITEM_2}', 'ctw2-q1',
     's1', 'ctw_slot', 'alpha', null, null, '2026-01-28T02:00:00Z', '2026-01-28T02:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.e2}', 'OR3', '${RDL_ITEM}', 'rdl-q1',
     null, 'option', 'A', true, 30, '2026-01-28T04:00:00Z', '2026-01-28T04:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.e2}', 'OR3', '${RDL_ITEM}', 'rdl-q2',
     null, 'option', 'B', false, 30, '2026-01-28T04:00:00Z', '2026-01-28T04:00:00Z');

  insert into public.reading_question_category_sessions
    (session_id, student_id, question_category, status, elapsed_seconds,
     total_points, correct_points, completed_at)
  values
    ('${categorySession}', '${D}', '推断题', 'completed', 400, 3, 2,
     '2026-01-27T07:00:00Z');

  insert into public.reading_question_category_session_answers
    (answer_id, session_id, logical_item_id, question_id, answer_kind,
     student_answer, is_correct, question_time_seconds, created_at)
  values
    ('${answerId("a0000000")}', '${categorySession}', '${RAP_ITEM}', 'rap-q1',
     'option', 'A', true, 30, '2026-01-27T07:00:00Z'),
    ('${answerId("a0000000")}', '${categorySession}', '${RAP_ITEM}', 'rap-q2',
     'option', 'A', true, 30, '2026-01-27T07:00:00Z'),
    ('${answerId("a0000000")}', '${categorySession}', '${RAP_ITEM}', 'rap-q3',
     'option', 'B', false, 30, '2026-01-27T07:00:00Z');

  -- Additional Reading items for answer normalization and independent rankings.
  insert into public.reading_logical_items
    (logical_item_id, module, scored_item_count, is_active)
  values
    ('${NORM_CTW_ITEM}', 'ctw', 1, true),
    ('${CTW_RANK_ITEM}', 'ctw', 1, true),
    ('${RDL_RANK_ITEM}', 'rdl', 2, true),
    ('${RAP_RANK_ITEM}', 'rap', 2, true);

  insert into public.reading_questions
    (question_id, logical_item_id, question_order, module, question_type, question_category)
  values
    ('ctw-norm-q1', '${NORM_CTW_ITEM}', 1, 'ctw', 'ctw', null),
    ('ctw-rank-q1', '${CTW_RANK_ITEM}', 1, 'ctw', 'ctw', null),
    ('rdl-rank-q1', '${RDL_RANK_ITEM}', 1, 'rdl', 'rdl', null),
    ('rdl-rank-q2', '${RDL_RANK_ITEM}', 2, 'rdl', 'rdl', null),
    ('rap-rank-q1', '${RAP_RANK_ITEM}', 1, 'rap', 'rap_multiple_choice', '推断题'),
    ('rap-rank-q2', '${RAP_RANK_ITEM}', 2, 'rap', 'rap_multiple_choice', '推断题');

  insert into public.reading_ctw_slots (question_id, slot_id, slot_order) values
    ('ctw-norm-q1', 's1', 1), ('ctw-rank-q1', 's1', 1);

  insert into public.reading_question_options
    (question_id, option_id, option_order, option_text)
  values
    ('rdl-rank-q1', 'A', 1, 'Option A'), ('rdl-rank-q1', 'B', 2, 'Option B'),
    ('rdl-rank-q1', 'C', 3, 'Option C'), ('rdl-rank-q1', 'D', 4, 'Option D'),
    ('rdl-rank-q2', 'A', 1, 'Option A'), ('rdl-rank-q2', 'B', 2, 'Option B'),
    ('rdl-rank-q2', 'C', 3, 'Option C'), ('rdl-rank-q2', 'D', 4, 'Option D'),
    ('rap-rank-q1', 'A', 1, 'Option A'), ('rap-rank-q1', 'B', 2, 'Option B'),
    ('rap-rank-q1', 'C', 3, 'Option C'), ('rap-rank-q1', 'D', 4, 'Option D'),
    ('rap-rank-q2', 'A', 1, 'Option A'), ('rap-rank-q2', 'B', 2, 'Option B'),
    ('rap-rank-q2', 'C', 3, 'Option C'), ('rap-rank-q2', 'D', 4, 'Option D');

  insert into public.reading_attempts
    (attempt_id, student_id, logical_item_id, task_type, status,
     elapsed_seconds, started_at, submitted_at, total_points, correct_points)
  values ${readingFixtureAttemptSql};

  insert into public.reading_attempt_answers
    (attempt_answer_id, attempt_id, logical_item_id, question_id, slot_id,
     answer_kind, student_answer, is_correct, question_time_seconds, created_at)
  values ${readingFixtureAnswerSql};

  -- Same Full Set paper retaken later: the first mechanism must keep the
  -- earlier completion as the student's first attempt for 20260125A.
  insert into public.reading_full_set_attempts
    (attempt_id, student_id, full_set_id, status, current_module, started_at, completed_at)
  values
    ('${fullSetIds.fRetake}', '${F}', '20260125A', 'completed', 2,
     '2026-01-30T01:00:00Z', '2026-01-30T04:00:00Z');

  insert into public.reading_full_set_module_attempts
    (module_attempt_id, attempt_id, module_number, status, time_limit_seconds,
     started_at, deadline_at, submitted_at, total_points, correct_points)
  values
    ('${moduleIds.fRetake1}', '${fullSetIds.fRetake}', 1, 'submitted', 540,
     '2026-01-30T01:00:00Z', '2026-01-30T01:09:00Z', '2026-01-30T02:00:00Z', 3, 3),
    ('${moduleIds.fRetake2}', '${fullSetIds.fRetake}', 2, 'submitted', 1110,
     '2026-01-30T02:10:00Z', '2026-01-30T02:28:30Z', '2026-01-30T04:00:00Z', 5, 5);

  insert into public.reading_full_set_answers
    (answer_id, module_attempt_id, occurrence_id, logical_item_id, question_id,
     slot_id, answer_kind, student_answer, is_correct, question_time_seconds,
     created_at, updated_at)
  values
    ('${answerId("90000000")}', '${moduleIds.fRetake1}', 'OC1', '${CTW_ITEM}', 'ctw-q1',
     's1', 'ctw_slot', 'alpha', true, 30, '2026-01-30T02:00:00Z', '2026-01-30T02:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.fRetake1}', 'OC1', '${CTW_ITEM}', 'ctw-q1',
     's2', 'ctw_slot', 'beta', true, 30, '2026-01-30T02:00:00Z', '2026-01-30T02:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.fRetake1}', 'OC1', '${CTW_ITEM}', 'ctw-q1',
     's3', 'ctw_slot', 'gamma', true, 30, '2026-01-30T02:00:00Z', '2026-01-30T02:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.fRetake2}', 'OR1', '${RAP_ITEM}', 'rap-q1',
     null, 'option', 'A', true, 30, '2026-01-30T04:00:00Z', '2026-01-30T04:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.fRetake2}', 'OR1', '${RAP_ITEM}', 'rap-q2',
     null, 'option', 'A', true, 30, '2026-01-30T04:00:00Z', '2026-01-30T04:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.fRetake2}', 'OR1', '${RAP_ITEM}', 'rap-q3',
     null, 'option', 'A', true, 30, '2026-01-30T04:00:00Z', '2026-01-30T04:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.fRetake2}', 'OR1', '${RAP_ITEM}', 'rap-q4',
     null, 'option', 'A', true, 30, '2026-01-30T04:00:00Z', '2026-01-30T04:00:00Z'),
    ('${answerId("90000000")}', '${moduleIds.fRetake2}', 'OR1', '${RAP_ITEM}', 'rap-q5',
     null, 'option', 'A', true, 30, '2026-01-30T04:00:00Z', '2026-01-30T04:00:00Z');

  grant usage on schema public to service_role;
  grant select on all tables in schema public to service_role;
`;

const number = (value) => Number(value);
const rows = async (db, sql, params) => (await db.query(sql, params)).rows;

test("admin statistics phase 1 data layer", async (t) => {
  const db = new PGlite();
  await db.exec(fixtureSql);
  await db.exec(migration);
  await db.exec(performanceFix);
  await db.exec(finalOptimization);

  await t.test("excludes Admin, Teacher, inactive students and the two test accounts", async () => {
    const scope = await rows(
      db,
      "select student_id from public.admin_statistics_students order by student_id"
    );
    assert.deepEqual(
      scope.map((row) => row.student_id),
      [A, B, C, D, E, F]
    );

    const summary = (await rows(db, "select * from public.admin_stats_scope_summary()"))[0];
    assert.equal(number(summary.active_student_count), 8);
    assert.equal(number(summary.scope_student_count), 6);
    assert.equal(number(summary.total_excluded_count), 3);
    assert.equal(number(summary.excluded_test_account_count), 2);
    assert.equal(number(summary.excluded_admin_count), 1);
    assert.equal(number(summary.excluded_teacher_count), 1);
    assert.equal(number(summary.excluded_inactive_student_count), 1);

    const main = (
      await rows(
        db,
        "select * from public.admin_stats_group_activity($1, $2)",
        [null, [MAIN_ITEM]]
      )
    )[0];
    assert.equal(number(main.group_attempt_count), 7);
    assert.equal(number(main.participant_count), 6);
  });

  await t.test("merges reused BAS sources into one logical set and question identity", async () => {
    const main = (
      await rows(
        db,
        "select * from public.admin_stats_group_activity($1, $2)",
        [null, [MAIN_ITEM]]
      )
    )[0];
    assert.equal(main.item_id, MAIN_ITEM);
    assert.equal(main.practice_type, "build_sentence");
    assert.equal(number(main.group_attempt_count), 7);
    assert.equal(number(main.complete_attempt_count), 7);
    assert.equal(number(main.participant_count), 6);
    assert.equal(number(main.first_sample_students), 6);
    assert.equal(number(main.first_valid_students), 6);
    assert.equal(number(main.first_correct), 35);
    assert.equal(number(main.first_total), 60);
    assert.equal(number(main.first_accuracy), 0.583333);
    assert.equal(number(main.all_correct), 45);
    assert.equal(number(main.all_total), 70);
    assert.equal(number(main.all_accuracy), 0.642857);

    const questions = await rows(
      db,
      `select * from public.admin_stats_question_performance(
        null, $1, array['build_sentence'], null, null, null, 'first', false
      )`,
      [[MAIN_ITEM]]
    );
    const q1 = questions.find((row) => row.question_identity === "q:01");
    assert.ok(q1);
    assert.equal(number(q1.valid_answers), 5);
    assert.equal(number(q1.correct_answers), 1);
    assert.equal(number(q1.expected_points), 10);
    assert.equal(number(q1.observed_points), 10);

    const allQuestions = await rows(
      db,
      `select * from public.admin_stats_question_performance(
        null, $1, array['build_sentence'], null, null, null, 'all', false
      )`,
      [[MAIN_ITEM]]
    );
    const allQ1 = allQuestions.find((row) => row.question_identity === "q:01");
    assert.equal(number(allQ1.valid_answers), 6);
    assert.equal(number(allQ1.correct_answers), 2);

    const pointFiltered = await rows(
      db,
      `select * from public.admin_stats_question_performance(
        null, $1, array['build_sentence'], null, null, null, 'first', false, array['q:05']
      )`,
      [[MAIN_ITEM]]
    );
    assert.equal(pointFiltered.length, 1);
    assert.equal(pointFiltered[0].point_identity, "q:05");

    const tag = await rows(
      db,
      `select grammar_tags, grammar_tags_source
       from public.admin_statistics_answer_facts
       where group_attempt_id = $1
       order by question_order
       limit 1`,
      [`bas:${attemptIds.a1}`]
    );
    assert.equal(tag[0].grammar_tags, "tag-main");
    assert.equal(tag[0].grammar_tags_source, "question");

    const snapshot = await rows(
      db,
      `select grammar_tags_source
       from public.admin_statistics_answer_facts
       where group_attempt_id = $1
       limit 1`,
      [`bas:${attemptIds.b1}`]
    );
    assert.equal(snapshot[0].grammar_tags_source, "snapshot");
  });

  await t.test("selects first, all and latest practice from full history", async () => {
    const first = await rows(
      db,
      "select * from public.admin_stats_student_ability($1, 'first', $2)",
      [A, [MAIN_ITEM]]
    );
    const all = await rows(
      db,
      "select * from public.admin_stats_student_ability($1, 'all', $2)",
      [A, [MAIN_ITEM]]
    );
    const latest = await rows(
      db,
      "select * from public.admin_stats_student_ability($1, 'latest', $2)",
      [A, [MAIN_ITEM]]
    );

    assert.equal(number(first[0].attempt_count), 1);
    assert.equal(number(first[0].accuracy), 0.9);
    assert.equal(number(all[0].attempt_count), 2);
    assert.equal(number(all[0].correct_points), 19);
    assert.equal(number(all[0].total_points), 20);
    assert.equal(number(all[0].accuracy), 0.95);
    assert.equal(number(latest[0].attempt_count), 1);
    assert.equal(number(latest[0].accuracy), 1);

    const firstGroup = await rows(
      db,
      `select group_attempt_id from public.admin_statistics_group_first_attempts
       where student_id = $1 and item_id = $2`,
      [A, MAIN_ITEM]
    );
    assert.equal(firstGroup[0].group_attempt_id, `bas:${attemptIds.a1}`);
  });

  await t.test("applies a time range after first identity is fixed", async () => {
    const ranged = (
      await rows(
        db,
        `select * from public.admin_stats_group_activity(
          null, $1, null, null, '2026-01-02', '2026-01-02'
        )`,
        [[MAIN_ITEM]]
      )
    )[0];
    assert.equal(number(ranged.group_attempt_count), 1);
    assert.equal(number(ranged.complete_attempt_count), 1);
    assert.equal(number(ranged.participant_count), 1);
    assert.equal(number(ranged.first_sample_students), 0);
    assert.equal(number(ranged.first_valid_students), 0);
    assert.equal(ranged.first_accuracy, null);

    const firstInRange = await rows(
      db,
      `select * from public.admin_stats_student_ability(
        $1, 'first', $2, null, null, '2026-01-02', '2026-01-02'
      )`,
      [A, [MAIN_ITEM]]
    );
    assert.equal(firstInRange.length, 0);

    const latestInRange = await rows(
      db,
      `select * from public.admin_stats_student_ability(
        $1, 'latest', $2, null, null, '2026-01-02', '2026-01-02'
      )`,
      [A, [MAIN_ITEM]]
    );
    assert.equal(number(latestInRange[0].accuracy), 1);
  });

  await t.test("combines Full Set child groups with independent Reading for first practice", async () => {
    const ctw = (
      await rows(
        db,
        "select * from public.admin_stats_group_activity($1, $2, array['ctw'])",
        [null, [CTW_ITEM]]
      )
    )[0];
    assert.equal(number(ctw.group_attempt_count), 4);
    assert.equal(number(ctw.complete_attempt_count), 4);
    assert.equal(number(ctw.participant_count), 2);
    assert.equal(number(ctw.first_sample_students), 2);
    assert.equal(number(ctw.first_correct), 3);
    assert.equal(number(ctw.first_total), 6);
    assert.equal(number(ctw.first_accuracy), 0.5);
    assert.equal(number(ctw.latest_correct), 5);
    assert.equal(number(ctw.latest_total), 6);
    assert.equal(number(ctw.latest_accuracy), 0.833333);

    const firstF = await rows(
      db,
      `select group_attempt_id, source_kind, effective_accuracy
       from public.admin_statistics_group_first_attempts
       where student_id = $1 and item_id = $2`,
      [F, CTW_ITEM]
    );
    assert.equal(firstF[0].group_attempt_id, `reading:${readingAttemptIds.ctwF}`);
    assert.equal(firstF[0].source_kind, "reading_independent");
    assert.equal(number(firstF[0].effective_accuracy), 0.333333);
  });

  await t.test("does not count a Full Set parent as extra type practice", async () => {
    const total = (
      await rows(
        db,
        `select
          (select count(*) from public.admin_statistics_group_attempts
            where practice_type in ('ctw', 'rdl', 'rap'))::integer as child_count,
          (select count(*) from public.admin_statistics_full_set_attempts)::integer
            as parent_count,
          (select count(*) from public.admin_statistics_group_attempts
            where parent_attempt_id is not null)::integer as child_of_full_set`
      )
    )[0];
    assert.equal(number(total.child_count), 31);
    assert.equal(number(total.parent_count), 4);
    assert.equal(number(total.child_of_full_set), 9);

    const overview = await rows(
      db,
      "select * from public.admin_stats_full_set_overview() order by student_id"
    );
    assert.equal(overview.length, 3);
    const fOverview = overview.find((row) => row.student_id === F);
    assert.equal(number(fOverview.full_set_count), 2);
    assert.equal(number(fOverview.total_correct), 15);
    assert.equal(number(fOverview.total_points), 16);
    assert.equal(number(fOverview.accuracy), 0.9375);
  });

  await t.test("counts new and legacy BAS Grammar practice exactly once", async () => {
    const summary = await rows(
      db,
      "select * from public.admin_stats_specialty_summary() order by specialty_kind, student_id"
    );
    const grammarA = summary.find(
      (row) => row.specialty_kind === "bas_grammar" && row.student_id === A
    );
    const grammarB = summary.find(
      (row) => row.specialty_kind === "bas_grammar" && row.student_id === B
    );
    const categoryD = summary.find(
      (row) => row.specialty_kind === "rap_category" && row.student_id === D
    );

    assert.equal(number(grammarA.practice_count), 1);
    assert.equal(number(grammarA.session_practice_count), 1);
    assert.equal(number(grammarA.legacy_practice_count), 0);
    assert.equal(number(grammarA.total_elapsed_seconds), 300);
    assert.equal(number(grammarA.answer_rows), 10);
    assert.equal(number(grammarA.correct_answers), 9);

    assert.equal(number(grammarB.practice_count), 1);
    assert.equal(number(grammarB.session_practice_count), 0);
    assert.equal(number(grammarB.legacy_practice_count), 1);
    assert.equal(number(grammarB.total_elapsed_seconds), 240);

    assert.equal(number(categoryD.practice_count), 1);
    assert.equal(number(categoryD.total_elapsed_seconds), 400);
    assert.equal(number(categoryD.answer_rows), 3);
    assert.equal(number(categoryD.correct_answers), 2);

    const grammarTotals = await rows(
      db,
      `select count(*)::integer as practice_count,
        coalesce(sum(elapsed_seconds), 0)::integer as elapsed
       from public.admin_statistics_specialty_sessions
       where specialty_kind = 'bas_grammar'`
    );
    assert.equal(number(grammarTotals[0].practice_count), 2);
    assert.equal(number(grammarTotals[0].elapsed), 540);

    const grammarGroups = await rows(
      db,
      `select count(*)::integer as count
       from public.admin_statistics_group_attempts
       where source_kind = 'bas_grammar'`
    );
    assert.equal(number(grammarGroups[0].count), 0);
  });

  await t.test("adds specialty answers to all-error analysis but not to first accuracy", async () => {
    const first = await rows(
      db,
      `select * from public.admin_stats_question_performance(
        null, $1, array['build_sentence'], null, null, null, 'first', true
      )`,
      [[MAIN_ITEM]]
    );
    const all = await rows(
      db,
      `select * from public.admin_stats_question_performance(
        null, $1, array['build_sentence'], null, null, null, 'all', true
      )`,
      [[MAIN_ITEM]]
    );
    const firstQ3 = first.find((row) => row.question_identity === "q:03");
    const allQ3 = all.find((row) => row.question_identity === "q:03");
    assert.equal(number(firstQ3.valid_answers), 5);
    assert.equal(number(allQ3.valid_answers), 8);

    const distribution = await rows(
      db,
      `select * from public.admin_stats_answer_distribution(
        null, $1, array['build_sentence'], null, null, null, 'all', true
      )`,
      [[MAIN_ITEM]]
    );
    const specialtyRows = distribution.filter(
      (row) => number(row.specialty_answer_count) > 0
    );
    assert.ok(specialtyRows.length > 0);

    const firstDistribution = await rows(
      db,
      `select * from public.admin_stats_answer_distribution(
        null, $1, array['build_sentence'], null, null, null, 'first', true
      )`,
      [[MAIN_ITEM]]
    );
    assert.equal(
      firstDistribution.reduce(
        (total, row) => total + number(row.specialty_answer_count),
        0
      ),
      0
    );
  });

  await t.test("accepts a reliable saved score when answer rows are absent", async () => {
    const firstF = await rows(
      db,
      `select is_complete, score_status, effective_accuracy
       from public.admin_statistics_group_first_attempts
       where student_id = $1 and item_id = $2`,
      [F, MAIN_ITEM]
    );
    assert.equal(firstF[0].is_complete, true);
    assert.equal(firstF[0].score_status, "saved_score");
    assert.equal(number(firstF[0].effective_accuracy), 0);

    const factCount = await rows(
      db,
      `select count(*)::integer as count
       from public.admin_statistics_answer_facts
       where group_attempt_id = $1`,
      [`bas:${attemptIds.f1}`]
    );
    assert.equal(number(factCount[0].count), 0);
  });

  await t.test("uses complete graded answer rows when a saved score is invalid", async () => {
    const item = (
      await rows(
        db,
        "select * from public.admin_stats_group_activity(null, $1)",
        [[REPAIR_ITEM]]
      )
    )[0];
    assert.equal(number(item.group_attempt_count), 1);
    assert.equal(number(item.complete_attempt_count), 1);
    assert.equal(number(item.first_sample_students), 1);
    assert.equal(number(item.first_valid_students), 1);
    assert.equal(number(item.first_accuracy), 0.6);

    const resolved = await rows(
      db,
      `select is_complete, score_status, effective_accuracy,
        observed_answer_rows, expected_points
       from public.admin_statistics_group_attempts_resolved
       where group_attempt_id = $1`,
      [`bas:${attemptIds.cRepair}`]
    );
    assert.equal(resolved[0].is_complete, true);
    assert.equal(resolved[0].score_status, "answer_fallback");
    assert.equal(number(resolved[0].effective_accuracy), 0.6);
    assert.equal(number(resolved[0].observed_answer_rows), 10);
    assert.equal(number(resolved[0].expected_points), 10);

    const questions = await rows(
      db,
      `select * from public.admin_stats_question_performance(
        $1, $2, array['build_sentence'], null, null, null, 'all', false
      )`,
      [[C], [REPAIR_ITEM]]
    );
    assert.equal(questions.length, 10);
    assert.equal(
      questions.reduce((total, row) => total + number(row.correct_answers), 0),
      6
    );
  });

  await t.test("refuses an answer fallback when saved score is invalid and answers are incomplete", async () => {
    const item = (
      await rows(
        db,
        "select * from public.admin_stats_group_activity(null, $1)",
        [[FALLBACK_ITEM]]
      )
    )[0];
    assert.equal(number(item.group_attempt_count), 2);
    assert.equal(number(item.complete_attempt_count), 2);
    assert.equal(number(item.participant_count), 1);
    assert.equal(number(item.first_sample_students), 1);
    assert.equal(number(item.first_valid_students), 0);
    assert.equal(item.first_accuracy, null);
    assert.equal(number(item.all_accuracy), 1);
    assert.equal(number(item.latest_accuracy), 1);

    const resolved = await rows(
      db,
      `select is_complete, score_status, effective_accuracy,
        observed_answer_rows, expected_points
       from public.admin_statistics_group_attempts_resolved
       where group_attempt_id = $1`,
      [`bas:${attemptIds.eFallback}`]
    );
    assert.equal(resolved[0].is_complete, true);
    assert.equal(resolved[0].score_status, "unavailable");
    assert.equal(resolved[0].effective_accuracy, null);
    assert.equal(number(resolved[0].observed_answer_rows), 4);
    assert.equal(number(resolved[0].expected_points), 10);

    const abilityFirst = await rows(
      db,
      "select * from public.admin_stats_student_ability($1, 'first', $2)",
      [E, [FALLBACK_ITEM]]
    );
    assert.equal(number(abilityFirst[0].attempt_count), 1);
    assert.equal(number(abilityFirst[0].scored_attempt_count), 0);
    assert.equal(abilityFirst[0].accuracy, null);
  });

  await t.test("distinguishes missing, unanswered and ungraded answers", async () => {
    const ctw = await rows(
      db,
      `select * from public.admin_stats_question_performance(
        $1, $2, array['ctw'], null, null, null, 'all', false
      )`,
      [[F], [CTW_ITEM]]
    );
    const slot3 = ctw.find((row) => row.point_identity === "q:ctw-q1:s3");
    assert.ok(slot3);
    assert.equal(number(slot3.answer_rows), 3);
    assert.equal(number(slot3.valid_answers), 2);
    assert.equal(number(slot3.unanswered_answers), 1);

    const ungraded = await rows(
      db,
      `select * from public.admin_stats_question_performance(
        $1, $2, array['ctw'], null, null, null, 'all', false
      )`,
      [[E], [CTW_ITEM_2]]
    );
    assert.equal(number(ungraded[0].answer_rows), 1);
    assert.equal(number(ungraded[0].valid_answers), 0);
    assert.equal(number(ungraded[0].ungraded_answers), 1);

    const missing = await rows(
      db,
      `select * from public.admin_stats_question_performance(
        $1, $2, array['build_sentence'], null, null, null, 'all', false
      )`,
      [[E], [FALLBACK_ITEM]]
    );
    assert.equal(number(missing[0].expected_points), 10);
    assert.equal(number(missing[0].observed_points), 4);
  });

  await t.test("standardizes BAS and CTW answers before grouping and student de-duplication", async () => {
    const keys = await rows(
      db,
      `select
        public.admin_statistics_standardize_order_answer(
          '["wrong   chunk","TAIL"]',
          'Wrong Chunk|Tail|Distractor',
          'Right Chunk|Tail'
        ) as bas_key,
        public.admin_statistics_ctw_answer_key(' WRONG ') as ctw_key,
        public.admin_statistics_ctw_answer_key('ＷＲＯＮＧ') as ctw_fullwidth_key,
        public.admin_statistics_parse_text_items('a|b') as parsed_items`
    );
    assert.equal(keys[0].bas_key, "Wrong Chunk Tail");
    assert.equal(keys[0].ctw_key, "wrong");
    assert.equal(keys[0].ctw_fullwidth_key, "wrong");
    assert.deepEqual(keys[0].parsed_items, ["a", "b"]);

    const basDistribution = await rows(
      db,
      `select * from public.admin_stats_answer_distribution(
        $1, $2, null, null, null, null, 'all', false, $3
      )`,
      [[A], [NORM_ITEM], ["q:10"]]
    );
    assert.equal(basDistribution.length, 1);
    assert.equal(basDistribution[0].answer_group_key, "Wrong Chunk Tail");
    assert.equal(number(basDistribution[0].answer_count), 2);
    assert.equal(number(basDistribution[0].student_count), 1);
    assert.equal(number(basDistribution[0].raw_variant_count), 2);
    assert.equal(basDistribution[0].raw_variants.length, 2);

    const ctwDistribution = await rows(
      db,
      `select * from public.admin_stats_answer_distribution(
        $1, $2, null, null, null, null, 'all', false, $3
      )`,
      [[B], [NORM_CTW_ITEM], ["q:ctw-norm-q1:s1"]]
    );
    assert.equal(ctwDistribution.length, 1);
    assert.equal(ctwDistribution[0].answer_group_key, "wrong");
    assert.equal(number(ctwDistribution[0].answer_count), 2);
    assert.equal(number(ctwDistribution[0].student_count), 1);
    assert.equal(number(ctwDistribution[0].raw_variant_count), 2);

    const unpaged = await rows(
      db,
      `select * from public.admin_stats_answer_distribution(
        null, $1, null, null, null, null, 'all', false, $2, 1, 200
      )`,
      [[MAIN_ITEM], ["q:01"]]
    );
    const firstPage = await rows(
      db,
      `select * from public.admin_stats_answer_distribution(
        null, $1, null, null, null, null, 'all', false, $2, 1, 1
      )`,
      [[MAIN_ITEM], ["q:01"]]
    );
    assert.ok(unpaged.length > 1);
    assert.equal(firstPage.length, 1);
    assert.equal(number(firstPage[0].total_count), unpaged.length);
    assert.equal(firstPage[0].answer_group_key, unpaged[0].answer_group_key);
    assert.equal(number(firstPage[0].answer_count), number(unpaged[0].answer_count));
  });

  await t.test("selects Full Set first practice by student and full_set_id", async () => {
    const first = await rows(
      db,
      `select * from public.admin_statistics_full_set_first_attempts
       where student_id = $1 and full_set_id = '20260125A'`,
      [F]
    );
    assert.equal(first.length, 1);
    assert.equal(first[0].full_set_attempt_id, fullSetIds.f);
    assert.equal(number(first[0].total_correct), 7);
    assert.equal(number(first[0].total_points), 8);

    const firstInLaterRange = await rows(
      db,
      `select * from public.admin_statistics_full_set_first_attempts
       where student_id = $1 and full_set_id = '20260125A'
         and completed_at >= '2026-01-30'`,
      [F]
    );
    assert.equal(firstInLaterRange.length, 0);

    const childFirst = await rows(
      db,
      `select * from public.admin_statistics_full_set_first_group_attempts
       where student_id = $1 and full_set_id = '20260125A'
       order by practice_type`,
      [F]
    );
    assert.equal(childFirst.length, 2);
    assert.ok(childFirst.every((row) => row.parent_attempt_id === fullSetIds.f));
    const ctw = childFirst.find((row) => row.practice_type === "ctw");
    const rap = childFirst.find((row) => row.practice_type === "rap");
    assert.equal(number(ctw.effective_accuracy), 1);
    assert.equal(number(rap.effective_accuracy), 0.8);
  });

  await t.test("deduplicates CTW slot time and never presents Full Set wall-clock as practice time", async () => {
    const groups = await rows(
      db,
      `select practice_type, elapsed_seconds, elapsed_seconds_complete
       from public.admin_statistics_group_attempts
       where parent_attempt_id = $1
       order by practice_type`,
      [fullSetIds.f]
    );
    const ctw = groups.find((row) => row.practice_type === "ctw");
    const rap = groups.find((row) => row.practice_type === "rap");
    assert.equal(number(ctw.elapsed_seconds), 30);
    assert.equal(ctw.elapsed_seconds_complete, true);
    assert.equal(number(rap.elapsed_seconds), 150);
    assert.equal(rap.elapsed_seconds_complete, true);

    const firstParent = await rows(
      db,
      `select practice_elapsed_seconds, practice_elapsed_complete,
        wall_clock_seconds_audit_only
       from public.admin_statistics_full_set_attempts
       where full_set_attempt_id = $1`,
      [fullSetIds.f]
    );
    assert.equal(number(firstParent[0].practice_elapsed_seconds), 180);
    assert.equal(firstParent[0].practice_elapsed_complete, true);
    assert.equal(number(firstParent[0].wall_clock_seconds_audit_only), 10800);

    const incompleteParent = await rows(
      db,
      `select practice_elapsed_seconds, practice_elapsed_complete
       from public.admin_statistics_full_set_attempts
       where full_set_attempt_id = $1`,
      [fullSetIds.e]
    );
    assert.equal(incompleteParent[0].practice_elapsed_seconds, null);
    assert.equal(incompleteParent[0].practice_elapsed_complete, false);

    const overview = await rows(
      db,
      "select * from public.admin_stats_full_set_overview() order by student_id"
    );
    const fOverview = overview.find((row) => row.student_id === F);
    const eOverview = overview.find((row) => row.student_id === E);
    assert.equal(number(fOverview.total_practice_elapsed_seconds), 360);
    assert.equal(number(fOverview.full_sets_with_reliable_elapsed), 2);
    assert.equal(number(fOverview.full_sets_without_reliable_elapsed), 0);
    assert.equal(eOverview.total_practice_elapsed_seconds, null);
    assert.equal(number(eOverview.full_sets_with_reliable_elapsed), 0);
    assert.equal(number(eOverview.full_sets_without_reliable_elapsed), 1);
  });

  await t.test("keeps BAS, CTW, RDL and RAP rankings independent", async () => {
    const readingRanks = await rows(
      db,
      `select item_id, practice_type, first_accuracy, accuracy_rank
       from public.admin_stats_group_activity(null, $1, null, null, null, null, null, 1, 50)`,
      [RANK_READING_ITEMS]
    );
    assert.equal(readingRanks.length, 3);
    assert.ok(readingRanks.every((row) => number(row.accuracy_rank) === 1));
    assert.equal(
      number(readingRanks.find((row) => row.practice_type === "ctw").first_accuracy),
      1
    );
    assert.equal(
      number(readingRanks.find((row) => row.practice_type === "rdl").first_accuracy),
      0.5
    );
    assert.equal(
      number(readingRanks.find((row) => row.practice_type === "rap").first_accuracy),
      0
    );

    const r3 = await rows(
      db,
      `select item_id, accuracy_rank
       from public.admin_stats_group_activity(null, $1)`,
      [[RANK_ITEMS[2]]]
    );
    assert.equal(number(r3[0].accuracy_rank), 5);

    const main = await rows(
      db,
      `select item_id, accuracy_rank
       from public.admin_stats_group_activity(null, $1)`,
      [[MAIN_ITEM]]
    );
    assert.equal(number(main[0].accuracy_rank), 1);

    const beforeAbility = await rows(
      db,
      `select accuracy_rank from public.admin_stats_group_activity(null, $1)`,
      [[RANK_ITEMS[2]]]
    );
    await rows(
      db,
      "select * from public.admin_stats_student_ability($1, 'first')",
      [A]
    );
    const afterAbility = await rows(
      db,
      `select accuracy_rank from public.admin_stats_group_activity(null, $1)`,
      [[RANK_ITEMS[2]]]
    );
    assert.equal(number(beforeAbility[0].accuracy_rank), number(afterAbility[0].accuracy_rank));
  });

  await t.test("separates first valid students from cumulative participants", async () => {
    const fallback = (
      await rows(
        db,
        "select * from public.admin_stats_group_activity(null, $1)",
        [[FALLBACK_ITEM]]
      )
    )[0];
    assert.equal(number(fallback.first_sample_students), 1);
    assert.equal(number(fallback.first_valid_students), 0);
    assert.equal(number(fallback.participant_count), 1);
  });

  await t.test("applies the five-student threshold, RANK ties and stable display order", async () => {
    const result = await rows(
      db,
      "select * from public.admin_stats_group_activity(null, $1)",
      [RANK_ITEMS]
    );
    assert.deepEqual(
      result.map((row) => row.item_id),
      [RANK_ITEMS[4], RANK_ITEMS[0], RANK_ITEMS[1], RANK_ITEMS[2], RANK_ITEMS[3]]
    );
    assert.deepEqual(
      result.map((row) => (row.accuracy_rank === null ? null : number(row.accuracy_rank))),
      [2, 3, 3, 5, null]
    );
    assert.equal(number(result[0].first_valid_students), 5);
    assert.equal(number(result[4].first_valid_students), 4);

    const pageOne = await rows(
      db,
      `select * from public.admin_stats_group_activity(
        null, $1, null, null, null, null, null, 1, 2
      )`,
      [RANK_ITEMS]
    );
    const pageTwo = await rows(
      db,
      `select * from public.admin_stats_group_activity(
        null, $1, null, null, null, null, null, 2, 2
      )`,
      [RANK_ITEMS]
    );
    const pageThree = await rows(
      db,
      `select * from public.admin_stats_group_activity(
        null, $1, null, null, null, null, null, 3, 2
      )`,
      [RANK_ITEMS]
    );
    assert.deepEqual(
      [...pageOne, ...pageTwo, ...pageThree].map((row) => row.item_id),
      result.map((row) => row.item_id)
    );
    assert.deepEqual(
      [...pageOne, ...pageTwo, ...pageThree].map((row) =>
        row.accuracy_rank === null ? null : number(row.accuracy_rank)
      ),
      [2, 3, 3, 5, null]
    );
    assert.equal(number(pageOne[0].total_count), 5);

    const searched = await rows(
      db,
      `select * from public.admin_stats_group_activity(
        null, $1, null, null, null, null, '000003'
      )`,
      [RANK_ITEMS]
    );
    assert.equal(searched.length, 1);
    assert.equal(searched[0].item_id, RANK_ITEMS[2]);
    assert.equal(number(searched[0].accuracy_rank), 5);
    assert.equal(number(searched[0].total_count), 1);

    const defaultHome = await rows(
      db,
      "select * from public.admin_stats_group_activity()"
    );
    assert.equal(defaultHome.length, 8);
    assert.equal(number(defaultHome[0].total_count), 8);
    assert.equal(defaultHome[0].item_id, MAIN_ITEM);
    assert.equal(number(defaultHome[0].accuracy_rank), 1);
    assert.ok(!defaultHome.some((row) => row.item_id === RANK_ITEMS[3]));
    assert.deepEqual(
      defaultHome.map((row) => number(row.accuracy_rank)),
      [1, 1, 1, 1, 2, 3, 3, 5]
    );

    const searchedUnranked = await rows(
      db,
      `select * from public.admin_stats_group_activity(
        null, null, null, null, null, null, $1
      )`,
      [RANK_ITEMS[3]]
    );
    assert.equal(searchedUnranked.length, 1);
    assert.equal(searchedUnranked[0].item_id, RANK_ITEMS[3]);
    assert.equal(searchedUnranked[0].accuracy_rank, null);
    assert.equal(number(searchedUnranked[0].total_count), 1);

    const searchedEmpty = await rows(
      db,
      `select * from public.admin_stats_group_activity(
        null, $1, array['build_sentence']
      )`,
      [[EMPTY_ITEM]]
    );
    assert.equal(searchedEmpty.length, 1);
    assert.equal(searchedEmpty[0].item_id, EMPTY_ITEM);
    assert.equal(number(searchedEmpty[0].group_attempt_count), 0);
    assert.equal(number(searchedEmpty[0].first_valid_students), 0);
    assert.equal(searchedEmpty[0].accuracy_rank, null);
  });

  await t.test("does not filter Reading statistics through is_active", async () => {
    const inactiveItem = await rows(
      db,
      "select is_active from public.reading_logical_items where logical_item_id = $1",
      [CTW_ITEM]
    );
    assert.equal(inactiveItem[0].is_active, false);

    const ctw = (
      await rows(
        db,
        "select * from public.admin_stats_group_activity($1, $2, array['ctw'])",
        [null, [CTW_ITEM]]
      )
    )[0];
    assert.equal(number(ctw.group_attempt_count), 4);
  });

  await t.test("keeps NULL legacy Full Set identities separate", async () => {
    const identity = await rows(
      db,
      "select public.reading_occurrence_full_set_id('2026-01-26'::date, 'legacy-A') as id"
    );
    assert.equal(identity[0].id, null);

    const groups = await rows(
      db,
      `select count(*)::integer as count
       from public.admin_statistics_group_attempts
       where parent_attempt_id = $1`,
      [fullSetIds.c]
    );
    assert.equal(number(groups[0].count), 3);

    const distinctGroups = await rows(
      db,
      `select count(distinct group_attempt_id)::integer as count
       from public.admin_statistics_group_attempts
       where parent_attempt_id = $1`,
      [fullSetIds.c]
    );
    assert.equal(number(distinctGroups[0].count), 3);
  });

  await t.test("reconciles acceptance summary counts across all fact layers", async () => {
    const summary = (
      await rows(
        db,
        `select
          (select count(*) from public.admin_statistics_group_attempts
            where source_kind = 'bas_formal')::integer as bas_groups,
          (select count(*) from public.admin_statistics_group_attempts
            where source_kind = 'reading_independent')::integer as reading_independent_groups,
          (select count(*) from public.admin_statistics_group_attempts
            where source_kind = 'reading_full_set')::integer as full_set_groups,
          (select count(*) from public.admin_statistics_full_set_attempts)::integer
            as full_set_parents,
          (select count(*) from public.admin_statistics_answer_facts
            where source_kind = 'bas_formal')::integer as bas_answers,
          (select count(*) from public.admin_statistics_answer_facts
            where source_kind = 'bas_grammar')::integer as grammar_answers,
          (select count(*) from public.admin_statistics_specialty_sessions)::integer
            as specialty_practices,
          (select count(*) from public.admin_statistics_group_attempts_resolved
            where is_complete and effective_accuracy is null)::integer as complete_unscored,
          (select count(*) from public.admin_statistics_group_attempts_resolved
            where not is_complete)::integer as incomplete`
      )
    )[0];
    assert.equal(number(summary.bas_groups), 36);
    assert.equal(number(summary.reading_independent_groups), 22);
    assert.equal(number(summary.full_set_groups), 9);
    assert.equal(number(summary.full_set_parents), 4);
    assert.equal(number(summary.bas_answers), 94);
    assert.equal(number(summary.grammar_answers), 20);
    assert.equal(number(summary.specialty_practices), 3);
    assert.equal(number(summary.complete_unscored), 2);
    assert.equal(number(summary.incomplete), 0);
  });

  await t.test("runs the manual acceptance query shapes", async () => {
    const sourceTotals = await rows(
      db,
      `select source_kind,
        count(*)::bigint as group_attempts,
        count(*) filter (where is_complete)::bigint as complete_attempts,
        count(distinct student_id)::bigint as participants
       from public.admin_statistics_group_attempts_resolved
       group by source_kind
       order by source_kind`
    );
    assert.deepEqual(
      sourceTotals.map((row) => row.source_kind),
      ["bas_formal", "reading_full_set", "reading_independent"]
    );

    const answerTotals = await rows(
      db,
      `select source_kind,
        count(*)::bigint as answer_rows,
        count(*) filter (where is_valid_sample)::bigint as valid_answers
       from public.admin_statistics_answer_facts
       group by source_kind
       order by source_kind`
    );
    assert.deepEqual(
      answerTotals.map((row) => row.source_kind),
      [
        "bas_formal",
        "bas_grammar",
        "rap_category",
        "reading_full_set",
        "reading_independent"
      ]
    );

    const specialty = await rows(
      db,
      `select specialty_kind, record_kind,
        count(*)::bigint as practices,
        coalesce(sum(elapsed_seconds), 0)::bigint as elapsed_seconds,
        coalesce(sum(total_points), 0)::bigint as total_points,
        coalesce(sum(correct_points), 0)::bigint as correct_points
       from public.admin_statistics_specialty_sessions
       group by specialty_kind, record_kind
       order by specialty_kind, record_kind`
    );
    assert.ok(specialty.length >= 3);

    const grammar = (
      await rows(
        db,
        `select
          (select count(*) from public.bas_grammar_practice_sessions session
            join public.admin_statistics_students student
              on student.student_id = session.student_id
            where session.status = 'completed')::integer as completed_sessions,
          (select count(*) from public.attempts attempt
            join public.admin_statistics_students student
              on student.student_id = attempt.student_id
            where attempt.set_id::text like 'grammar-%'
              and attempt.submitted_at is not null)::integer
            as grammar_attempts,
          (select count(*) from public.admin_statistics_specialty_sessions
            where specialty_kind = 'bas_grammar')::integer as specialty_events,
          (select count(*) from public.admin_statistics_specialty_sessions
            where specialty_kind = 'bas_grammar' and record_kind = 'legacy_attempt')::integer
            as legacy_events`
      )
    )[0];
    assert.equal(number(grammar.completed_sessions), 1);
    assert.equal(number(grammar.grammar_attempts), 2);
    assert.equal(number(grammar.specialty_events), 2);
    assert.equal(number(grammar.legacy_events), 1);

    const anomalies = (
      await rows(
        db,
        `select
          (select count(*) from public.admin_statistics_group_attempts_resolved
            where is_complete and effective_accuracy is null)::integer
            as complete_unscored,
          (select count(*) from public.admin_statistics_group_attempts_resolved
            where not is_complete)::integer as incomplete,
          (select count(*) from public.admin_statistics_answer_facts
            where not identity_reliable)::integer as unreliable_answer_identity,
          (select count(*) from public.admin_statistics_group_attempts
            where source_kind = 'reading_full_set'
              and (
                answer_rows is null
                or answer_rows <> expected_points
                or graded_answer_rows <> answer_rows
              ))::integer as full_set_group_coverage_issues`
      )
    )[0];
    assert.equal(number(anomalies.complete_unscored), 2);
    assert.equal(number(anomalies.incomplete), 0);
    assert.equal(number(anomalies.unreliable_answer_identity), 0);
    assert.equal(number(anomalies.full_set_group_coverage_issues), 1);

    const moduleMismatch = (
      await rows(
        db,
        `select count(*)::integer as module_point_mismatches
         from (
           select module_attempt_id,
             sum(expected_points) as expected_points
           from public.admin_statistics_group_attempts
           where source_kind = 'reading_full_set'
           group by module_attempt_id
         ) groups
         join public.reading_full_set_module_attempts module
           on module.module_attempt_id = groups.module_attempt_id
         where module.status = 'submitted'
           and groups.expected_points <> module.total_points`
      )
    )[0];
    assert.equal(number(moduleMismatch.module_point_mismatches), 0);

    const nullIdentity = (
      await rows(
        db,
        `select count(*)::integer as null_identities
         from public.reading_source_occurrences occurrence
         where public.reading_occurrence_full_set_id(
           occurrence.occurrence_date,
           occurrence.source_label
         ) is null`
      )
    )[0];
    assert.equal(number(nullIdentity.null_identities), 5);

    const activeDistribution = await rows(
      db,
      `select is_active, count(*)::integer as item_count
       from public.reading_logical_items
       group by is_active
       order by is_active`
    );
    assert.deepEqual(
      activeDistribution.map((row) => [row.is_active, number(row.item_count)]),
      [[false, 1], [true, 7]]
    );
  });

  await t.test("returns one-row JSON acceptance report with independent original/fact diffs", async () => {
    const reportRow = (
      await rows(
        db,
        `with
        scope as (
          select student_id from public.admin_statistics_students
        ),
        bas_formal_attempts as (
          select attempt.*
          from public.attempts attempt
          join scope on scope.student_id = attempt.student_id
          where attempt.submitted_at is not null
            and exists (
              select 1 from public.practice_item_sources source
              where source.task_type = 'build_sentence'
                and source.source_set_id = attempt.set_id::text
            )
        ),
        bas_formal_answers as (
          select answer.*
          from public.attempt_answers answer
          join bas_formal_attempts attempt on attempt.attempt_id = answer.attempt_id
        ),
        reading_submitted as (
          select attempt.*
          from public.reading_attempts attempt
          join scope on scope.student_id = attempt.student_id
          where attempt.status = 'submitted'
            and attempt.submitted_at is not null
        ),
        reading_answers as (
          select answer.*
          from public.reading_attempt_answers answer
          join reading_submitted attempt on attempt.attempt_id = answer.attempt_id
        ),
        full_set_completed as (
          select attempt.*
          from public.reading_full_set_attempts attempt
          join scope on scope.student_id = attempt.student_id
          where attempt.status = 'completed'
        ),
        full_set_modules as (
          select module.*
          from public.reading_full_set_module_attempts module
          join full_set_completed attempt on attempt.attempt_id = module.attempt_id
        ),
        full_set_answers as (
          select answer.*
          from public.reading_full_set_answers answer
          join full_set_modules module on module.module_attempt_id = answer.module_attempt_id
          where module.status = 'submitted'
        ),
        full_set_orig_scores as (
          select
            module.attempt_id,
            coalesce(sum(module.correct_points) filter (where module.status = 'submitted'), 0)::numeric
              as correct_points,
            coalesce(sum(module.total_points) filter (where module.status = 'submitted'), 0)::numeric
              as total_points
          from full_set_modules module
          group by module.attempt_id
        ),
        grammar_sessions as (
          select session.*
          from public.bas_grammar_practice_sessions session
          join scope on scope.student_id = session.student_id
          where session.status = 'completed'
        ),
        grammar_legacy as (
          select attempt.*
          from public.attempts attempt
          join scope on scope.student_id = attempt.student_id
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
        ),
        grammar_answers as (
          select answer.*
          from public.attempt_answers answer
          join public.attempts attempt on attempt.attempt_id = answer.attempt_id
          join scope on scope.student_id = attempt.student_id
          where attempt.set_id::text like 'grammar-%'
            and attempt.submitted_at is not null
        ),
        rap_sessions as (
          select session.*
          from public.reading_question_category_sessions session
          join scope on scope.student_id = session.student_id
          where session.status = 'completed'
        ),
        rap_answers as (
          select answer.*
          from public.reading_question_category_session_answers answer
          join rap_sessions session on session.session_id = answer.session_id
        ),
        original_metrics as (
          select 'scope_students'::text as metric,
            (select count(*) from public.profiles profile
             where profile.role::text = 'student' and profile.is_active
               and not exists (
                 select 1 from public.admin_statistics_excluded_accounts excluded
                 where excluded.account_id = profile.id
               ))::numeric as value
          union all select 'bas_formal_group_attempts', count(*)::numeric from bas_formal_attempts
          union all select 'bas_formal_students', count(distinct student_id)::numeric from bas_formal_attempts
          union all select 'bas_formal_answers', count(*)::numeric from bas_formal_answers
          union all select 'reading_independent_group_attempts', count(*)::numeric from reading_submitted
          union all select 'reading_independent_students', count(distinct student_id)::numeric from reading_submitted
          union all select 'reading_independent_answers', count(*)::numeric from reading_answers
          union all select 'full_set_completed_parents', count(*)::numeric from full_set_completed
          union all select 'full_set_first_pairs',
            (select count(*) from (select distinct student_id, full_set_id from full_set_completed) pairs)::numeric
          union all select 'full_set_parent_correct_points', coalesce(sum(correct_points), 0) from full_set_orig_scores
          union all select 'full_set_parent_total_points', coalesce(sum(total_points), 0) from full_set_orig_scores
          union all select 'full_set_child_groups',
            (select count(*) from (
              select distinct module_attempt_id, occurrence_id, logical_item_id
              from full_set_answers
            ) groups)::numeric
          union all select 'full_set_answers', count(*)::numeric from full_set_answers
          union all select 'bas_grammar_completed_sessions', count(*)::numeric from grammar_sessions
          union all select 'bas_grammar_legacy_events', count(*)::numeric from grammar_legacy
          union all select 'bas_grammar_practice_events',
            ((select count(*) from grammar_sessions)
             + (select count(*) from grammar_legacy))::numeric
          union all select 'bas_grammar_answers', count(*)::numeric from grammar_answers
          union all select 'bas_grammar_elapsed_seconds',
            ((select coalesce(sum(elapsed_seconds), 0) from grammar_sessions)
             + (select coalesce(sum(time_spent_seconds), 0) from grammar_legacy))::numeric
          union all select 'bas_grammar_correct_points',
            ((select coalesce(sum(correct_count), 0) from grammar_sessions)
             + (select coalesce(sum(correct_count), 0) from grammar_legacy))::numeric
          union all select 'bas_grammar_total_points',
            ((select coalesce(sum(total_questions), 0) from grammar_sessions)
             + (select coalesce(sum(total_questions), 0) from grammar_legacy))::numeric
          union all select 'rap_category_practice_events', count(*)::numeric from rap_sessions
          union all select 'rap_category_answers', count(*)::numeric from rap_answers
          union all select 'rap_category_elapsed_seconds', coalesce(sum(elapsed_seconds), 0)::numeric from rap_sessions
          union all select 'rap_category_correct_points', coalesce(sum(correct_points), 0)::numeric from rap_sessions
          union all select 'rap_category_total_points', coalesce(sum(total_points), 0)::numeric from rap_sessions
        ),
        fact_metrics as (
          select 'scope_students'::text as metric,
            (select count(*) from scope)::numeric as value
          union all select 'bas_formal_group_attempts', count(*)::numeric
            from public.admin_statistics_group_attempts where source_kind = 'bas_formal'
          union all select 'bas_formal_students', count(distinct student_id)::numeric
            from public.admin_statistics_group_attempts where source_kind = 'bas_formal'
          union all select 'bas_formal_answers', count(*)::numeric
            from public.admin_statistics_answer_facts where source_kind = 'bas_formal'
          union all select 'reading_independent_group_attempts', count(*)::numeric
            from public.admin_statistics_group_attempts where source_kind = 'reading_independent'
          union all select 'reading_independent_students', count(distinct student_id)::numeric
            from public.admin_statistics_group_attempts where source_kind = 'reading_independent'
          union all select 'reading_independent_answers', count(*)::numeric
            from public.admin_statistics_answer_facts where source_kind = 'reading_independent'
          union all select 'full_set_completed_parents', count(*)::numeric
            from public.admin_statistics_full_set_attempts
          union all select 'full_set_first_pairs', count(*)::numeric
            from public.admin_statistics_full_set_first_attempts
          union all select 'full_set_parent_correct_points', coalesce(sum(total_correct), 0)::numeric
            from public.admin_statistics_full_set_attempts
          union all select 'full_set_parent_total_points', coalesce(sum(total_points), 0)::numeric
            from public.admin_statistics_full_set_attempts
          union all select 'full_set_child_groups', count(*)::numeric
            from public.admin_statistics_group_attempts where source_kind = 'reading_full_set'
          union all select 'full_set_answers', count(*)::numeric
            from public.admin_statistics_answer_facts where source_kind = 'reading_full_set'
          union all select 'bas_grammar_completed_sessions',
            count(*) filter (where record_kind in ('session', 'category_session'))::numeric
            from public.admin_statistics_specialty_sessions where specialty_kind = 'bas_grammar'
          union all select 'bas_grammar_legacy_events',
            count(*) filter (where record_kind = 'legacy_attempt')::numeric
            from public.admin_statistics_specialty_sessions where specialty_kind = 'bas_grammar'
          union all select 'bas_grammar_practice_events', count(*)::numeric
            from public.admin_statistics_specialty_sessions where specialty_kind = 'bas_grammar'
          union all select 'bas_grammar_answers', count(*)::numeric
            from public.admin_statistics_answer_facts where source_kind = 'bas_grammar'
          union all select 'bas_grammar_elapsed_seconds', coalesce(sum(elapsed_seconds), 0)::numeric
            from public.admin_statistics_specialty_sessions where specialty_kind = 'bas_grammar'
          union all select 'bas_grammar_correct_points', coalesce(sum(correct_points), 0)::numeric
            from public.admin_statistics_specialty_sessions where specialty_kind = 'bas_grammar'
          union all select 'bas_grammar_total_points', coalesce(sum(total_points), 0)::numeric
            from public.admin_statistics_specialty_sessions where specialty_kind = 'bas_grammar'
          union all select 'rap_category_practice_events', count(*)::numeric
            from public.admin_statistics_specialty_sessions where specialty_kind = 'rap_category'
          union all select 'rap_category_answers', count(*)::numeric
            from public.admin_statistics_answer_facts where source_kind = 'rap_category'
          union all select 'rap_category_elapsed_seconds', coalesce(sum(elapsed_seconds), 0)::numeric
            from public.admin_statistics_specialty_sessions where specialty_kind = 'rap_category'
          union all select 'rap_category_correct_points', coalesce(sum(correct_points), 0)::numeric
            from public.admin_statistics_specialty_sessions where specialty_kind = 'rap_category'
          union all select 'rap_category_total_points', coalesce(sum(total_points), 0)::numeric
            from public.admin_statistics_specialty_sessions where specialty_kind = 'rap_category'
        ),
        comparisons as (
          select
            coalesce(original.metric, fact.metric) as metric,
            coalesce(original.value, 0) as original_value,
            coalesce(fact.value, 0) as fact_value,
            coalesce(fact.value, 0) - coalesce(original.value, 0) as diff
          from original_metrics original
          full join fact_metrics fact using (metric)
        ),
        first_uniqueness as (
          select
            (select count(*) from public.admin_statistics_group_first_attempts)::integer as first_rows,
            (select count(*) from (
              select distinct student_id, item_id, practice_type
              from public.admin_statistics_group_first_attempts
            ) partitions)::integer as first_partitions,
            (select count(*) from public.admin_statistics_group_latest_attempts)::integer as latest_rows,
            (select count(*) from (
              select distinct student_id, item_id, practice_type
              from public.admin_statistics_group_latest_attempts
            ) partitions)::integer as latest_partitions,
            (select count(*) from public.admin_statistics_group_first_attempts first_attempt
             where exists (
               select 1 from public.admin_statistics_group_attempts_resolved other
               where other.student_id = first_attempt.student_id
                 and other.item_id = first_attempt.item_id
                 and other.practice_type = first_attempt.practice_type
                 and other.is_complete
                 and (
                   other.completed_at < first_attempt.completed_at
                   or (
                     other.completed_at = first_attempt.completed_at
                     and other.group_attempt_id < first_attempt.group_attempt_id
                   )
                 )
             ))::integer as first_identity_mismatches,
            (select count(*) from public.admin_statistics_group_latest_attempts latest_attempt
             where exists (
               select 1 from public.admin_statistics_group_attempts_resolved other
               where other.student_id = latest_attempt.student_id
                 and other.item_id = latest_attempt.item_id
                 and other.practice_type = latest_attempt.practice_type
                 and other.is_complete
                 and (
                   other.completed_at > latest_attempt.completed_at
                   or (
                     other.completed_at = latest_attempt.completed_at
                     and other.group_attempt_id > latest_attempt.group_attempt_id
                   )
                 )
             ))::integer as latest_identity_mismatches
        ),
        full_set_first_uniqueness as (
          select
            (select count(*) from public.admin_statistics_full_set_first_attempts)::integer
              as first_rows,
            (select count(*) from (
              select distinct student_id, full_set_id
              from public.admin_statistics_full_set_first_attempts
            ) pairs)::integer as first_pairs,
            (select count(*) from public.admin_statistics_full_set_first_group_attempts)::integer
              as first_child_groups,
            (select count(*) from (
              select distinct student_id, full_set_id
              from public.admin_statistics_full_set_attempts
              where is_complete
            ) pairs)::integer as expected_first_pairs,
            (select count(*) from public.admin_statistics_full_set_first_attempts first_attempt
             where exists (
               select 1 from public.admin_statistics_full_set_attempts other
               where other.student_id = first_attempt.student_id
                 and other.full_set_id = first_attempt.full_set_id
                 and other.is_complete
                 and (
                   other.completed_at < first_attempt.completed_at
                   or (
                     other.completed_at = first_attempt.completed_at
                     and other.full_set_attempt_id < first_attempt.full_set_attempt_id
                   )
                 )
             ))::integer as first_identity_mismatches
        ),
        score_consistency as (
          select
            (select count(*) from public.admin_statistics_group_attempts_resolved
             where saved_score_valid
               and (
                 effective_correct is distinct from attempt_correct
                 or effective_total is distinct from attempt_total
               ))::integer as saved_score_mismatches,
            (select count(*) from public.admin_statistics_group_attempts_resolved
             where is_complete and effective_accuracy is null)::integer
              as complete_without_score,
            (select count(*) from public.admin_statistics_full_set_attempts full_set
             join full_set_orig_scores original
               on original.attempt_id = full_set.full_set_attempt_id
             where full_set.total_correct <> original.correct_points
                or full_set.total_points <> original.total_points)::integer
              as full_set_parent_score_mismatches,
            (select count(*) from public.admin_statistics_group_attempts_resolved group_attempt
             join (
               select module_attempt_id, occurrence_id, logical_item_id,
                 count(*)::integer as answer_rows,
                 count(*) filter (where is_correct)::integer as correct_rows
               from full_set_answers
               group by module_attempt_id, occurrence_id, logical_item_id
             ) original
               on original.module_attempt_id = group_attempt.module_attempt_id
              and original.occurrence_id = group_attempt.occurrence_id
              and original.logical_item_id = group_attempt.item_id
             where group_attempt.source_kind = 'reading_full_set'
               and (
                 group_attempt.attempt_total <> original.answer_rows
                 or group_attempt.attempt_correct <> original.correct_rows
               ))::integer as full_set_child_score_mismatches
        ),
        answer_uniqueness as (
          select
            (select count(*) from public.admin_statistics_answer_facts)::integer as answer_rows,
            (select count(*) from (
              select answer_fact_id
              from public.admin_statistics_answer_facts
              group by answer_fact_id
              having count(*) > 1
            ) duplicates)::integer as duplicate_answer_ids,
            (select count(*) from (
              select group_attempt_id, point_identity
              from public.admin_statistics_answer_facts
              where group_attempt_id is not null
              group by group_attempt_id, point_identity
              having count(*) > 1
            ) duplicates)::integer as duplicate_group_point_rows,
            (select count(*) from public.admin_statistics_answer_facts
             where not identity_reliable)::integer as unreliable_identity_rows
        ),
        grammar_tags as (
          select
            count(*) filter (where grammar_tags_source = 'snapshot')::integer as snapshot_answers,
            count(*) filter (where grammar_tags_source = 'question')::integer as question_fallback_answers,
            count(*) filter (where grammar_tags is null)::integer as missing_answers,
            count(*)::integer as total_answers
          from public.admin_statistics_answer_facts
          where source_kind in ('bas_formal', 'bas_grammar')
        )
        select jsonb_pretty(jsonb_build_object(
          'generated_at', now(),
          'account_scope', jsonb_build_object(
            'active_students', (select count(*) from public.profiles
              where role::text = 'student' and is_active),
            'scoped_students', (select count(*) from scope),
            'excluded_test_accounts', (select count(*) from public.admin_statistics_excluded_accounts excluded
              join public.profiles profile on profile.id = excluded.account_id
              where profile.role::text = 'student' and profile.is_active),
            'excluded_admins', (select count(*) from public.profiles where role::text = 'admin'),
            'excluded_teachers', (select count(*) from public.profiles where role::text = 'teacher'),
            'excluded_inactive_students', (select count(*) from public.profiles
              where role::text = 'student' and not is_active),
            'excluded_account_ids', (
              select coalesce(jsonb_agg(account_id order by account_id), '[]'::jsonb)
              from public.admin_statistics_excluded_accounts
            )
          ),
          'comparisons', (select jsonb_object_agg(
            metric,
            jsonb_build_object(
              'original', original_value,
              'fact', fact_value,
              'diff', diff
            )
            order by metric
          ) from comparisons),
          'group_first_uniqueness', jsonb_build_object(
            'first_rows', first_uniqueness.first_rows,
            'first_partitions', first_uniqueness.first_partitions,
            'first_duplicate_rows',
              first_uniqueness.first_rows - first_uniqueness.first_partitions,
            'latest_rows', first_uniqueness.latest_rows,
            'latest_partitions', first_uniqueness.latest_partitions,
            'latest_duplicate_rows',
              first_uniqueness.latest_rows - first_uniqueness.latest_partitions,
            'first_identity_mismatches', first_uniqueness.first_identity_mismatches,
            'latest_identity_mismatches', first_uniqueness.latest_identity_mismatches
          ),
          'full_set_first_uniqueness', jsonb_build_object(
            'first_rows', full_set_first_uniqueness.first_rows,
            'first_pairs', full_set_first_uniqueness.first_pairs,
            'expected_first_pairs', full_set_first_uniqueness.expected_first_pairs,
            'duplicate_rows',
              full_set_first_uniqueness.first_rows - full_set_first_uniqueness.first_pairs,
            'first_child_groups', full_set_first_uniqueness.first_child_groups,
            'first_identity_mismatches',
              full_set_first_uniqueness.first_identity_mismatches
          ),
          'score_consistency', jsonb_build_object(
            'saved_score_mismatches', saved_score_mismatches,
            'complete_without_score', complete_without_score,
            'full_set_parent_score_mismatches', full_set_parent_score_mismatches,
            'full_set_child_score_mismatches', full_set_child_score_mismatches
          ),
          'answer_fact_uniqueness', jsonb_build_object(
            'answer_rows', answer_rows,
            'duplicate_answer_ids', duplicate_answer_ids,
            'duplicate_group_point_rows', duplicate_group_point_rows,
            'unreliable_identity_rows', unreliable_identity_rows
          ),
          'grammar_tag_coverage', jsonb_build_object(
            'snapshot_answers', snapshot_answers,
            'question_fallback_answers', question_fallback_answers,
            'missing_answers', missing_answers,
            'total_answers', total_answers
          ),
          'permissions', jsonb_build_object(
            'authenticated_scope_view',
              has_table_privilege('authenticated', 'public.admin_statistics_students', 'select'),
            'anon_scope_view',
              has_table_privilege('anon', 'public.admin_statistics_students', 'select'),
            'service_scope_view',
              has_table_privilege('service_role', 'public.admin_statistics_students', 'select'),
            'authenticated_excluded_table',
              has_table_privilege('authenticated', 'public.admin_statistics_excluded_accounts', 'select'),
            'authenticated_group_rpc',
              has_function_privilege(
                'authenticated',
                'public.admin_stats_group_activity(uuid[],text[],text[],text[],date,date,text,integer,integer)',
                'execute'
              ),
            'service_group_rpc',
              has_function_privilege(
                'service_role',
                'public.admin_stats_group_activity(uuid[],text[],text[],text[],date,date,text,integer,integer)',
                'execute'
              ),
            'authenticated_distribution_rpc',
              has_function_privilege(
                'authenticated',
                'public.admin_stats_answer_distribution(uuid[],text[],text[],text[],date,date,text,boolean,text[],integer,integer)',
                'execute'
              ),
            'service_distribution_rpc',
              has_function_privilege(
                'service_role',
                'public.admin_stats_answer_distribution(uuid[],text[],text[],text[],date,date,text,boolean,text[],integer,integer)',
                'execute'
              ),
            'excluded_table_rls', (
              select relrowsecurity from pg_class
              where oid = 'public.admin_statistics_excluded_accounts'::regclass
            )
          )
        )) as report
        from first_uniqueness, full_set_first_uniqueness, score_consistency,
          answer_uniqueness, grammar_tags`
      )
    )[0];

    const report = JSON.parse(reportRow.report);
    assert.ok(report.account_scope);
    assert.ok(report.comparisons.bas_formal_group_attempts);
    assert.ok(report.group_first_uniqueness);
    assert.ok(report.full_set_first_uniqueness);
    assert.ok(report.score_consistency);
    assert.ok(report.answer_fact_uniqueness);
    assert.ok(report.grammar_tag_coverage);
    assert.equal(report.permissions.authenticated_scope_view, false);
    assert.equal(report.permissions.service_scope_view, true);
    assert.equal(report.permissions.excluded_table_rls, true);

    for (const [metric, values] of Object.entries(report.comparisons)) {
      assert.equal(values.diff, 0, `unexpected original/fact diff for ${metric}`);
    }
    assert.equal(report.group_first_uniqueness.first_duplicate_rows, 0);
    assert.equal(report.group_first_uniqueness.latest_duplicate_rows, 0);
    assert.equal(report.group_first_uniqueness.first_identity_mismatches, 0);
    assert.equal(report.group_first_uniqueness.latest_identity_mismatches, 0);
    assert.equal(report.full_set_first_uniqueness.duplicate_rows, 0);
    assert.equal(
      report.full_set_first_uniqueness.first_pairs,
      report.full_set_first_uniqueness.expected_first_pairs
    );
    assert.equal(report.full_set_first_uniqueness.first_identity_mismatches, 0);
    assert.equal(report.score_consistency.saved_score_mismatches, 0);
    assert.equal(report.score_consistency.full_set_parent_score_mismatches, 0);
    assert.equal(report.score_consistency.full_set_child_score_mismatches, 0);
    assert.equal(report.answer_fact_uniqueness.duplicate_answer_ids, 0);
    assert.equal(report.answer_fact_uniqueness.duplicate_group_point_rows, 0);
    assert.equal(report.answer_fact_uniqueness.unreliable_identity_rows, 0);
    assert.equal(
      report.grammar_tag_coverage.total_answers,
      report.grammar_tag_coverage.snapshot_answers
        + report.grammar_tag_coverage.question_fallback_answers
        + report.grammar_tag_coverage.missing_answers
    );
  });

  await t.test("split acceptance queries execute without repeated heavy view scans", async () => {
    const scope = await rows(
      db,
      `select
        (select count(*) from public.profiles
          where role::text = 'student' and is_active)::integer as active_students,
        (select count(*) from public.admin_statistics_students)::integer as scoped_students,
        (select count(*) from public.admin_statistics_excluded_accounts excluded
          join public.profiles profile on profile.id = excluded.account_id
          where profile.role::text = 'student' and profile.is_active)::integer
          as excluded_test_accounts,
        has_table_privilege('authenticated', 'public.admin_statistics_students', 'select')
          as authenticated_scope_view,
        has_table_privilege('service_role', 'public.admin_statistics_students', 'select')
          as service_scope_view`
    );
    assert.equal(number(scope[0].scoped_students), 6);

    const sourceComparison = await rows(
      db,
      `with
      scope as (select student_id from public.admin_statistics_students),
      bas_attempts as (
        select attempt.* from public.attempts attempt
        join scope on scope.student_id = attempt.student_id
        where attempt.submitted_at is not null
          and exists (
            select 1 from public.practice_item_sources source
            where source.task_type = 'build_sentence'
              and source.source_set_id = attempt.set_id::text
          )
      ),
      reading_submitted as (
        select attempt.* from public.reading_attempts attempt
        join scope on scope.student_id = attempt.student_id
        where attempt.status = 'submitted' and attempt.submitted_at is not null
      ),
      full_set_completed as (
        select attempt.* from public.reading_full_set_attempts attempt
        join scope on scope.student_id = attempt.student_id
        where attempt.status = 'completed'
      ),
      full_set_modules as (
        select module.* from public.reading_full_set_module_attempts module
        join full_set_completed attempt on attempt.attempt_id = module.attempt_id
      ),
      full_set_answers as (
        select answer.* from public.reading_full_set_answers answer
        join full_set_modules module on module.module_attempt_id = answer.module_attempt_id
        where module.status = 'submitted'
      ),
      grammar_sessions as (
        select session.* from public.bas_grammar_practice_sessions session
        join scope on scope.student_id = session.student_id
        where session.status = 'completed'
      ),
      grammar_legacy as (
        select attempt.* from public.attempts attempt
        join scope on scope.student_id = attempt.student_id
        where attempt.set_id::text like 'grammar-%'
          and attempt.submitted_at is not null
          and not exists (
            select 1 from public.bas_grammar_practice_sessions session
            where session.status = 'completed'
              and (
                session.attempt_id = attempt.attempt_id
                or attempt.set_id::text = 'grammar-random-' || session.session_id::text
              )
          )
      ),
      rap_sessions as (
        select session.* from public.reading_question_category_sessions session
        join scope on scope.student_id = session.student_id
        where session.status = 'completed'
      ),
      fact_group as materialized (
        select source_kind, count(*)::numeric as attempts,
          count(distinct student_id)::numeric as students
        from public.admin_statistics_group_attempts group by source_kind
      ),
      fact_parent as materialized (
        select full_set_attempt_id, student_id, full_set_id, is_complete,
          total_correct, total_points
        from public.admin_statistics_full_set_attempts
      ),
      fact_specialty as materialized (
        select specialty_kind, record_kind, elapsed_seconds, correct_points, total_points
        from public.admin_statistics_specialty_sessions
      ),
      original_metrics as (
        select 'bas_formal_group_attempts' metric, count(*)::numeric value from bas_attempts
        union all select 'bas_formal_students', count(distinct student_id)::numeric from bas_attempts
        union all select 'reading_independent_group_attempts', count(*)::numeric from reading_submitted
        union all select 'reading_independent_students', count(distinct student_id)::numeric from reading_submitted
        union all select 'full_set_completed_parents', count(*)::numeric from full_set_completed
        union all select 'full_set_first_pairs',
          (select count(*) from (select distinct student_id, full_set_id from full_set_completed) x)::numeric
        union all select 'full_set_parent_correct_points',
          (select coalesce(sum(module.correct_points) filter (where module.status = 'submitted'), 0)
           from full_set_modules module)
        union all select 'full_set_parent_total_points',
          (select coalesce(sum(module.total_points) filter (where module.status = 'submitted'), 0)
           from full_set_modules module)
        union all select 'full_set_child_groups',
          (select count(*) from (
            select distinct module_attempt_id, occurrence_id, logical_item_id from full_set_answers
          ) x)::numeric
        union all select 'bas_grammar_completed_sessions', count(*)::numeric from grammar_sessions
        union all select 'bas_grammar_legacy_events', count(*)::numeric from grammar_legacy
        union all select 'bas_grammar_practice_events',
          ((select count(*) from grammar_sessions) + (select count(*) from grammar_legacy))::numeric
        union all select 'bas_grammar_elapsed_seconds',
          ((select coalesce(sum(elapsed_seconds), 0) from grammar_sessions)
           + (select coalesce(sum(time_spent_seconds), 0) from grammar_legacy))::numeric
        union all select 'bas_grammar_correct_points',
          ((select coalesce(sum(correct_count), 0) from grammar_sessions)
           + (select coalesce(sum(correct_count), 0) from grammar_legacy))::numeric
        union all select 'bas_grammar_total_points',
          ((select coalesce(sum(total_questions), 0) from grammar_sessions)
           + (select coalesce(sum(total_questions), 0) from grammar_legacy))::numeric
        union all select 'rap_category_practice_events', count(*)::numeric from rap_sessions
        union all select 'rap_category_elapsed_seconds', coalesce(sum(elapsed_seconds), 0)::numeric from rap_sessions
        union all select 'rap_category_correct_points', coalesce(sum(correct_points), 0)::numeric from rap_sessions
        union all select 'rap_category_total_points', coalesce(sum(total_points), 0)::numeric from rap_sessions
      ),
      fact_metrics as (
        select 'bas_formal_group_attempts' metric, attempts value from fact_group where source_kind = 'bas_formal'
        union all select 'bas_formal_students', students from fact_group where source_kind = 'bas_formal'
        union all select 'reading_independent_group_attempts', attempts from fact_group where source_kind = 'reading_independent'
        union all select 'reading_independent_students', students from fact_group where source_kind = 'reading_independent'
        union all select 'full_set_completed_parents', count(*)::numeric from fact_parent
        union all select 'full_set_first_pairs',
          (select count(*) from (
            select distinct student_id, full_set_id from fact_parent where is_complete
          ) x)::numeric
        union all select 'full_set_parent_correct_points', coalesce(sum(total_correct), 0)::numeric from fact_parent
        union all select 'full_set_parent_total_points', coalesce(sum(total_points), 0)::numeric from fact_parent
        union all select 'full_set_child_groups', attempts from fact_group where source_kind = 'reading_full_set'
        union all select 'bas_grammar_completed_sessions',
          count(*) filter (where record_kind in ('session', 'category_session'))::numeric
          from fact_specialty where specialty_kind = 'bas_grammar'
        union all select 'bas_grammar_legacy_events',
          count(*) filter (where record_kind = 'legacy_attempt')::numeric
          from fact_specialty where specialty_kind = 'bas_grammar'
        union all select 'bas_grammar_practice_events', count(*)::numeric
          from fact_specialty where specialty_kind = 'bas_grammar'
        union all select 'bas_grammar_elapsed_seconds', coalesce(sum(elapsed_seconds), 0)::numeric
          from fact_specialty where specialty_kind = 'bas_grammar'
        union all select 'bas_grammar_correct_points', coalesce(sum(correct_points), 0)::numeric
          from fact_specialty where specialty_kind = 'bas_grammar'
        union all select 'bas_grammar_total_points', coalesce(sum(total_points), 0)::numeric
          from fact_specialty where specialty_kind = 'bas_grammar'
        union all select 'rap_category_practice_events', count(*)::numeric
          from fact_specialty where specialty_kind = 'rap_category'
        union all select 'rap_category_elapsed_seconds', coalesce(sum(elapsed_seconds), 0)::numeric
          from fact_specialty where specialty_kind = 'rap_category'
        union all select 'rap_category_correct_points', coalesce(sum(correct_points), 0)::numeric
          from fact_specialty where specialty_kind = 'rap_category'
        union all select 'rap_category_total_points', coalesce(sum(total_points), 0)::numeric
          from fact_specialty where specialty_kind = 'rap_category'
      )
      select metric, original_value as original, fact_value as fact,
        fact_value - original_value as diff
      from (
        select coalesce(original.metric, fact.metric) metric,
          coalesce(original.value, 0) original_value,
          coalesce(fact.value, 0) fact_value
        from original_metrics original full join fact_metrics fact using (metric)
      ) compared
      order by metric`
    );
    assert.ok(sourceComparison.length > 10);
    assert.ok(sourceComparison.every((row) => number(row.diff) === 0));

    const answerAudit = await rows(
      db,
      `with
      scope as (select student_id from public.admin_statistics_students),
      bas_attempts as (
        select attempt.* from public.attempts attempt
        join scope on scope.student_id = attempt.student_id
        where attempt.submitted_at is not null
          and exists (
            select 1 from public.practice_item_sources source
            where source.task_type = 'build_sentence'
              and source.source_set_id = attempt.set_id::text
          )
      ),
      bas_answers as (
        select answer.* from public.attempt_answers answer
        join bas_attempts attempt on attempt.attempt_id = answer.attempt_id
      ),
      reading_submitted as (
        select attempt.* from public.reading_attempts attempt
        join scope on scope.student_id = attempt.student_id
        where attempt.status = 'submitted' and attempt.submitted_at is not null
      ),
      reading_answers as (
        select answer.* from public.reading_attempt_answers answer
        join reading_submitted attempt on attempt.attempt_id = answer.attempt_id
      ),
      full_set_completed as (
        select attempt.* from public.reading_full_set_attempts attempt
        join scope on scope.student_id = attempt.student_id
        where attempt.status = 'completed'
      ),
      full_set_modules as (
        select module.* from public.reading_full_set_module_attempts module
        join full_set_completed attempt on attempt.attempt_id = module.attempt_id
      ),
      full_set_answers as (
        select answer.* from public.reading_full_set_answers answer
        join full_set_modules module on module.module_attempt_id = answer.module_attempt_id
        where module.status = 'submitted'
      ),
      grammar_answers as (
        select answer.* from public.attempt_answers answer
        join public.attempts attempt on attempt.attempt_id = answer.attempt_id
        join scope on scope.student_id = attempt.student_id
        where attempt.set_id::text like 'grammar-%' and attempt.submitted_at is not null
      ),
      rap_sessions as (
        select session.* from public.reading_question_category_sessions session
        join scope on scope.student_id = session.student_id
        where session.status = 'completed'
      ),
      rap_answers as (
        select answer.* from public.reading_question_category_session_answers answer
        join rap_sessions session on session.session_id = answer.session_id
      ),
      original_counts as (
        select 'bas_formal_answers' metric, count(*)::numeric value from bas_answers
        union all select 'reading_independent_answers', count(*)::numeric from reading_answers
        union all select 'full_set_answers', count(*)::numeric from full_set_answers
        union all select 'bas_grammar_answers', count(*)::numeric from grammar_answers
        union all select 'rap_category_answers', count(*)::numeric from rap_answers
      ),
      fact_rows as materialized (
        select answer_fact_id, source_kind, group_attempt_id, point_identity,
          identity_reliable, grammar_tags, grammar_tags_source
        from public.admin_statistics_answer_facts
      ),
      fact_counts as (
        select case source_kind
          when 'bas_formal' then 'bas_formal_answers'
          when 'reading_independent' then 'reading_independent_answers'
          when 'reading_full_set' then 'full_set_answers'
          when 'bas_grammar' then 'bas_grammar_answers'
          when 'rap_category' then 'rap_category_answers'
        end metric, count(*)::numeric value
        from fact_rows group by source_kind
      ),
      comparisons as (
        select coalesce(original.metric, fact.metric) metric,
          coalesce(original.value, 0) original, coalesce(fact.value, 0) fact
        from original_counts original full join fact_counts fact using (metric)
      ),
      uniqueness as (
        select 'answer_rows' metric, count(*)::numeric value from fact_rows
        union all select 'duplicate_answer_ids',
          (select count(*) from (
            select answer_fact_id from fact_rows group by answer_fact_id having count(*) > 1
          ) x)::numeric
        union all select 'duplicate_group_point_rows',
          (select count(*) from (
            select group_attempt_id, point_identity from fact_rows
            where group_attempt_id is not null
            group by group_attempt_id, point_identity having count(*) > 1
          ) x)::numeric
        union all select 'unreliable_identity_rows',
          count(*) filter (where not identity_reliable)::numeric from fact_rows
      ),
      grammar as (
        select 'snapshot_answers' metric,
          count(*) filter (where grammar_tags_source = 'snapshot')::numeric value from fact_rows
        union all select 'question_fallback_answers',
          count(*) filter (where grammar_tags_source = 'question')::numeric from fact_rows
        union all select 'missing_answers',
          count(*) filter (where grammar_tags is null)::numeric from fact_rows
        union all select 'total_answers', count(*)::numeric from fact_rows
      )
      select section, metric, original, fact, diff from (
        select 'comparison' section, metric, original, fact, fact - original diff from comparisons
        union all select 'uniqueness', metric, null::numeric, value, null::numeric from uniqueness
        union all select 'grammar_tag', metric, null::numeric, value, null::numeric from grammar
      ) audit
      order by section, metric`
    );
    assert.ok(answerAudit.every((row) => row.section !== "comparison" || number(row.diff) === 0));

    const firstAudit = await rows(
      db,
      `with resolved as materialized (
        select student_id, item_id, practice_type, group_attempt_id, is_complete, completed_at
        from public.admin_statistics_group_attempts_resolved
      ),
      ranked as materialized (
        select resolved.*,
          row_number() over (
            partition by student_id, item_id, practice_type
            order by completed_at asc nulls last, group_attempt_id asc
          ) rn
        from resolved where is_complete
      ),
      expected as (select * from ranked where rn = 1),
      view_rows as materialized (
        select student_id, item_id, practice_type, group_attempt_id
        from public.admin_statistics_group_first_attempts
      )
      select
        (select count(*) from view_rows)::integer as first_rows,
        (select count(*) from (
          select distinct student_id, item_id, practice_type from view_rows
        ) x)::integer as first_partitions,
        (select count(*) from expected)::integer as expected_rows,
        (select count(*) from view_rows)::integer
          - (select count(*) from (
              select distinct student_id, item_id, practice_type from view_rows
            ) x)::integer as duplicate_rows,
        (select count(*) from expected expected
          full join view_rows view_row using (student_id, item_id, practice_type)
          where expected.group_attempt_id is distinct from view_row.group_attempt_id)::integer
          as identity_mismatches`
    );
    assert.equal(number(firstAudit[0].duplicate_rows), 0);
    assert.equal(number(firstAudit[0].identity_mismatches), 0);

    const latestAudit = await rows(
      db,
      `with resolved as materialized (
        select student_id, item_id, practice_type, group_attempt_id, is_complete, completed_at
        from public.admin_statistics_group_attempts_resolved
      ),
      ranked as materialized (
        select resolved.*,
          row_number() over (
            partition by student_id, item_id, practice_type
            order by completed_at desc nulls last, group_attempt_id desc
          ) rn
        from resolved where is_complete
      ),
      expected as (select * from ranked where rn = 1),
      view_rows as materialized (
        select student_id, item_id, practice_type, group_attempt_id
        from public.admin_statistics_group_latest_attempts
      )
      select
        (select count(*) from view_rows)::integer as latest_rows,
        (select count(*) from (
          select distinct student_id, item_id, practice_type from view_rows
        ) x)::integer as latest_partitions,
        (select count(*) from expected)::integer as expected_rows,
        (select count(*) from view_rows)::integer
          - (select count(*) from (
              select distinct student_id, item_id, practice_type from view_rows
            ) x)::integer as duplicate_rows,
        (select count(*) from expected expected
          full join view_rows view_row using (student_id, item_id, practice_type)
          where expected.group_attempt_id is distinct from view_row.group_attempt_id)::integer
          as identity_mismatches`
    );
    assert.equal(number(latestAudit[0].duplicate_rows), 0);
    assert.equal(number(latestAudit[0].identity_mismatches), 0);

    const fullSetFirstAudit = await rows(
      db,
      `with
      scope as (select student_id from public.admin_statistics_students),
      completed_base as materialized (
        select full_set.attempt_id, full_set.student_id, full_set.full_set_id,
          full_set.completed_at,
          (
            count(module.module_attempt_id) filter (where module.status = 'submitted') = 2
            and count(module.module_attempt_id) filter (
              where module.status = 'submitted' and module.module_number = 1
            ) > 0
            and count(module.module_attempt_id) filter (
              where module.status = 'submitted' and module.module_number = 2
            ) > 0
          ) as is_complete
        from public.reading_full_set_attempts full_set
        join scope on scope.student_id = full_set.student_id
        left join public.reading_full_set_module_attempts module
          on module.attempt_id = full_set.attempt_id
        where full_set.status = 'completed'
        group by full_set.attempt_id, full_set.student_id, full_set.full_set_id, full_set.completed_at
      ),
      ranked as materialized (
        select completed_base.*,
          row_number() over (
            partition by student_id, full_set_id
            order by completed_at asc nulls last, attempt_id asc
          ) rn
        from completed_base where is_complete
      ),
      expected as (select * from ranked where rn = 1),
      view_rows as materialized (
        select student_id, full_set_id, full_set_attempt_id
        from public.admin_statistics_full_set_first_attempts
      )
      select
        (select count(*) from view_rows)::integer as first_rows,
        (select count(*) from (
          select distinct student_id, full_set_id from view_rows
        ) x)::integer as first_pairs,
        (select count(*) from expected)::integer as expected_pairs,
        (select count(*) from view_rows)::integer
          - (select count(*) from (
              select distinct student_id, full_set_id from view_rows
            ) x)::integer as duplicate_rows,
        (select count(*) from expected expected
          full join view_rows view_row using (student_id, full_set_id)
          where expected.attempt_id is distinct from view_row.full_set_attempt_id)::integer
          as identity_mismatches`
    );
    assert.equal(number(fullSetFirstAudit[0].duplicate_rows), 0);
    assert.equal(number(fullSetFirstAudit[0].identity_mismatches), 0);

    const fullSetChildAudit = await rows(
      db,
      `select
        count(*)::integer as first_child_rows,
        count(distinct group_attempt_id)::integer as first_child_groups,
        count(*)::integer - count(distinct group_attempt_id)::integer as duplicate_rows
       from public.admin_statistics_full_set_first_group_attempts`
    );
    assert.equal(number(fullSetChildAudit[0].duplicate_rows), 0);

    const consistency = await rows(
      db,
      `with
      scope as (select student_id from public.admin_statistics_students),
      full_set_completed as (
        select attempt.* from public.reading_full_set_attempts attempt
        join scope on scope.student_id = attempt.student_id
        where attempt.status = 'completed'
      ),
      full_set_modules as (
        select module.* from public.reading_full_set_module_attempts module
        join full_set_completed attempt on attempt.attempt_id = module.attempt_id
      ),
      full_set_answers as (
        select answer.* from public.reading_full_set_answers answer
        join full_set_modules module on module.module_attempt_id = answer.module_attempt_id
        where module.status = 'submitted'
      ),
      original_child as (
        select module_attempt_id, occurrence_id, logical_item_id,
          count(*)::integer answer_rows,
          count(*) filter (where is_correct)::integer correct_rows
        from full_set_answers
        group by module_attempt_id, occurrence_id, logical_item_id
      ),
      resolved as materialized (
        select saved_score_valid, effective_correct, effective_total,
          attempt_correct, attempt_total, is_complete, effective_accuracy,
          source_kind, module_attempt_id, occurrence_id, item_id
        from public.admin_statistics_group_attempts_resolved
      ),
      fact_parent as materialized (
        select full_set_attempt_id, total_correct, total_points
        from public.admin_statistics_full_set_attempts
      ),
      original_parent as (
        select module.attempt_id,
          coalesce(sum(module.correct_points) filter (where module.status = 'submitted'), 0)::numeric correct,
          coalesce(sum(module.total_points) filter (where module.status = 'submitted'), 0)::numeric points
        from full_set_modules module
        group by module.attempt_id
      )
      select
        (select count(*) from resolved
          where saved_score_valid and (
            effective_correct is distinct from attempt_correct
            or effective_total is distinct from attempt_total
          ))::integer as saved_score_mismatches,
        (select count(*) from resolved
          where is_complete and effective_accuracy is null)::integer as complete_without_score,
        (select count(*) from fact_parent fact
          join original_parent original on original.attempt_id = fact.full_set_attempt_id
          where fact.total_correct <> original.correct or fact.total_points <> original.points)::integer
          as full_set_parent_score_mismatches,
        (select count(*) from resolved group_attempt
          join original_child original
            on original.module_attempt_id = group_attempt.module_attempt_id
           and original.occurrence_id = group_attempt.occurrence_id
           and original.logical_item_id = group_attempt.item_id
          where group_attempt.source_kind = 'reading_full_set'
            and (
              group_attempt.attempt_total <> original.answer_rows
              or group_attempt.attempt_correct <> original.correct_rows
            ))::integer as full_set_child_score_mismatches`
    );
    assert.equal(number(consistency[0].saved_score_mismatches), 0);
    assert.equal(number(consistency[0].full_set_parent_score_mismatches), 0);
    assert.equal(number(consistency[0].full_set_child_score_mismatches), 0);
  });

  await t.test("isolates new statistics objects from public, anon and authenticated", async () => {
    const privileges = (
      await rows(
        db,
        `select
          has_table_privilege('authenticated', 'public.admin_statistics_students', 'select')
            as authenticated_view,
          has_table_privilege('anon', 'public.admin_statistics_students', 'select')
            as anon_view,
          has_table_privilege('service_role', 'public.admin_statistics_students', 'select')
            as service_view,
          has_table_privilege('authenticated', 'public.admin_statistics_excluded_accounts', 'select')
            as authenticated_table,
          has_function_privilege(
            'authenticated',
            'public.admin_stats_group_activity(uuid[],text[],text[],text[],date,date,text,integer,integer)',
            'execute'
          ) as authenticated_function,
          has_function_privilege(
            'service_role',
            'public.admin_stats_group_activity(uuid[],text[],text[],text[],date,date,text,integer,integer)',
            'execute'
          ) as service_function,
          has_function_privilege(
            'authenticated',
            'public.admin_stats_question_performance(uuid[],text[],text[],text[],date,date,text,boolean,text[])',
            'execute'
          ) as authenticated_question_function,
          has_function_privilege(
            'service_role',
            'public.admin_stats_question_performance(uuid[],text[],text[],text[],date,date,text,boolean,text[])',
            'execute'
          ) as service_question_function,
          has_function_privilege(
            'authenticated',
            'public.admin_stats_answer_distribution(uuid[],text[],text[],text[],date,date,text,boolean,text[],integer,integer)',
            'execute'
          ) as authenticated_distribution_function,
          has_function_privilege(
            'service_role',
            'public.admin_stats_answer_distribution(uuid[],text[],text[],text[],date,date,text,boolean,text[],integer,integer)',
            'execute'
          ) as service_distribution_function,
          has_function_privilege(
            'authenticated',
            'public.admin_statistics_standardize_order_answer(text,text,text)',
            'execute'
          ) as authenticated_helper_function,
          has_function_privilege(
            'service_role',
            'public.admin_statistics_standardize_order_answer(text,text,text)',
            'execute'
          ) as service_helper_function,
          has_table_privilege(
            'authenticated',
            'public.admin_statistics_full_set_first_group_attempts',
            'select'
          ) as authenticated_full_set_first_view,
          has_table_privilege(
            'service_role',
            'public.admin_statistics_full_set_first_group_attempts',
            'select'
          ) as service_full_set_first_view,
          has_function_privilege(
            'authenticated',
            'public.admin_stats_bas_activity(uuid[],text[],date,date)',
            'execute'
          ) as authenticated_bas_activity,
          has_function_privilege(
            'service_role',
            'public.admin_stats_bas_activity(uuid[],text[],date,date)',
            'execute'
          ) as service_bas_activity,
          has_function_privilege(
            'authenticated',
            'public.admin_stats_reading_activity(text,uuid[],text[],date,date)',
            'execute'
          ) as authenticated_reading_activity,
          has_function_privilege(
            'service_role',
            'public.admin_stats_reading_activity(text,uuid[],text[],date,date)',
            'execute'
          ) as service_reading_activity,
          has_function_privilege(
            'authenticated',
            'public.admin_stats_item_universe(text[])',
            'execute'
          ) as authenticated_item_universe,
          has_function_privilege(
            'service_role',
            'public.admin_stats_item_universe(text[])',
            'execute'
          ) as service_item_universe`
      )
    )[0];
    assert.equal(privileges.authenticated_view, false);
    assert.equal(privileges.anon_view, false);
    assert.equal(privileges.service_view, true);
    assert.equal(privileges.authenticated_table, false);
    assert.equal(privileges.authenticated_function, false);
    assert.equal(privileges.service_function, true);
    assert.equal(privileges.authenticated_question_function, false);
    assert.equal(privileges.service_question_function, true);
    assert.equal(privileges.authenticated_distribution_function, false);
    assert.equal(privileges.service_distribution_function, true);
    assert.equal(privileges.authenticated_helper_function, false);
    assert.equal(privileges.service_helper_function, true);
    assert.equal(privileges.authenticated_full_set_first_view, false);
    assert.equal(privileges.service_full_set_first_view, true);
    assert.equal(privileges.authenticated_bas_activity, false);
    assert.equal(privileges.service_bas_activity, true);
    assert.equal(privileges.authenticated_reading_activity, false);
    assert.equal(privileges.service_reading_activity, true);
    assert.equal(privileges.authenticated_item_universe, false);
    assert.equal(privileges.service_item_universe, true);

    const rls = await rows(
      db,
      `select relrowsecurity from pg_class
       where oid = 'public.admin_statistics_excluded_accounts'::regclass`
    );
    assert.equal(rls[0].relrowsecurity, true);

    await db.exec("set role service_role");
    const serviceRows = await rows(
      db,
      "select * from public.admin_stats_group_activity(null, $1)",
      [[MAIN_ITEM]]
    );
    assert.equal(serviceRows.length, 1);
    const serviceDistribution = await rows(
      db,
      `select * from public.admin_stats_answer_distribution(
        null, $1, null, null, null, null, 'all', false, $2, 1, 10
      )`,
      [[NORM_ITEM], ["q:10"]]
    );
    assert.equal(serviceDistribution.length, 1);
    const serviceFirstGroups = await rows(
      db,
      `select * from public.admin_statistics_full_set_first_group_attempts
       where student_id = $1 and full_set_id = '20260125A'`,
      [F]
    );
    assert.equal(serviceFirstGroups.length, 2);
    await db.exec("reset role");
  });

  await db.close();
});

test("admin statistics performance at production-like scale", async () => {
  const db = new PGlite();
  await db.exec(fixtureSql);
  await db.exec(migration);
  await db.exec(performanceFix);
  await db.exec(finalOptimization);

  const scaleSql = `
    insert into public.profiles (id, role, is_active, full_name, email)
    select ('20000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
      'student', true, 'Perf Student ' || n, 'perf' || n || '@example.test'
    from generate_series(1, 169) n;

    insert into public.practice_items (item_id, task_type)
    select ('aaaaaaaa-0000-4000-8000-' || lpad((100000000000 + i)::text, 12, '0'))::uuid,
      'build_sentence'
    from generate_series(1, 50) i;

    insert into public.practice_item_sources
      (source_id, item_id, task_type, source_set_id, source_question_id, is_canonical)
    select ('bbbbbbbb-0000-4000-8000-' || lpad((200000000000 + i)::text, 12, '0'))::uuid,
      ('aaaaaaaa-0000-4000-8000-' || lpad((100000000000 + i)::text, 12, '0'))::uuid,
      'build_sentence', 'perf-set-' || i, null, true
    from generate_series(1, 50) i;

    insert into public.practice_item_question_map
      (source_id, source_question_id, source_question_order, logical_question_order)
    select ('bbbbbbbb-0000-4000-8000-' || lpad((200000000000 + i)::text, 12, '0'))::uuid,
      'perf-set-' || i || '-q' || q, q, q
    from generate_series(1, 50) i
    cross join generate_series(1, 10) q;

    insert into public.questions
      (question_id, set_id, question_order, options_text, correct_order_text, grammar_tags_text)
    select 'perf-set-' || i || '-q' || q, 'perf-set-' || i, q, null, null, 'perf-tag'
    from generate_series(1, 50) i
    cross join generate_series(1, 10) q;

    insert into public.attempts
      (attempt_id, student_id, set_id, correct_count, total_questions,
       time_spent_seconds, started_at, submitted_at)
    select ('34000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
      ('20000000-0000-4000-8000-' || lpad((((n - 1) % 169) + 1)::text, 12, '0'))::uuid,
      'perf-set-' || (((n - 1) % 50) + 1),
      8, 10, 300,
      timestamptz '2026-01-01 08:00:00+00' + ((n % 300) * interval '1 day'),
      timestamptz '2026-01-01 08:10:00+00' + ((n % 300) * interval '1 day')
    from generate_series(1, 2292) n;

    -- A small number of anomalous saved scores exercising the fallback path.
    insert into public.attempts
      (attempt_id, student_id, set_id, correct_count, total_questions,
       time_spent_seconds, started_at, submitted_at)
    select ('35000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
      ('20000000-0000-4000-8000-' || lpad((((n - 1) % 169) + 1)::text, 12, '0'))::uuid,
      'perf-set-' || (((n - 1) % 50) + 1),
      15, 10, 300,
      timestamptz '2026-06-01 08:00:00+00' + (n * interval '1 day'),
      timestamptz '2026-06-01 08:10:00+00' + (n * interval '1 day')
    from generate_series(1, 5) n;

    insert into public.attempt_answers
      (attempt_answer_id, attempt_id, question_id, student_id, set_id,
       question_order, submitted_order_text, correct_order_text, is_correct,
       question_time_seconds, grammar_tags_text, answered_at)
    select md5('ba-' || attempt.attempt_id::text || '-' || q)::uuid,
      attempt.attempt_id, attempt.set_id || '-q' || q, attempt.student_id,
      attempt.set_id, q, 'answer-' || q, 'answer-' || q, q <= 8, 20,
      'perf-tag', attempt.submitted_at
    from public.attempts attempt
    cross join generate_series(1, 10) q
    where attempt.set_id like 'perf-set-%';

    insert into public.reading_logical_items
      (logical_item_id, module, scored_item_count, is_active)
    select 'perf-rdl-' || i, 'rdl', 8, true from generate_series(1, 20) i
    union all
    select 'perf-ctw-' || i, 'ctw', 3, true from generate_series(1, 10) i
    union all
    select 'perf-rap-' || i, 'rap', 5, true from generate_series(1, 10) i
    union all
    select 'perf-fs-m1-' || i, 'rdl', 7, true from generate_series(1, 5) i
    union all
    select 'perf-fs-m2-' || i, 'rdl',
      case when i = 4 then 3 else 4 end, true
    from generate_series(1, 4) i
    union all
    select 'perf-rap-cat', 'rap', 8, true;

    insert into public.reading_questions
      (question_id, logical_item_id, question_order, module, question_type, question_category)
    select 'perf-rdl-' || i || '-q' || q, 'perf-rdl-' || i, q,
      'rdl', 'rdl', null
    from generate_series(1, 20) i
    cross join generate_series(1, 8) q
    union all
    select 'perf-ctw-' || i || '-q1', 'perf-ctw-' || i, 1,
      'ctw', 'ctw', null
    from generate_series(1, 10) i
    union all
    select 'perf-rap-' || i || '-q' || q, 'perf-rap-' || i, q,
      'rap', 'rap_multiple_choice', '推断题'
    from generate_series(1, 10) i
    cross join generate_series(1, 5) q
    union all
    select 'perf-fs-m1-' || i || '-q' || q, 'perf-fs-m1-' || i, q,
      'rdl', 'rdl', null
    from generate_series(1, 5) i
    cross join generate_series(1, 7) q
    union all
    select 'perf-fs-m2-' || i || '-q' || q, 'perf-fs-m2-' || i, q,
      'rdl', 'rdl', null
    from generate_series(1, 4) i
    cross join lateral generate_series(1, case when i = 4 then 3 else 4 end) q
    union all
    select 'perf-rap-cat-q' || q, 'perf-rap-cat', q,
      'rap', 'rap_multiple_choice', '推断题'
    from generate_series(1, 8) q;

    insert into public.reading_ctw_slots (question_id, slot_id, slot_order)
    select 'perf-ctw-' || i || '-q1', 's' || s, s
    from generate_series(1, 10) i
    cross join generate_series(1, 3) s;

    insert into public.reading_attempts
      (attempt_id, student_id, logical_item_id, task_type, status,
       elapsed_seconds, started_at, submitted_at, total_points, correct_points)
    select ('41000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
      ('20000000-0000-4000-8000-' || lpad((((n - 1) % 169) + 1)::text, 12, '0'))::uuid,
      case
        when n % 10 <= 6 then 'perf-rdl-' || (((n - 1) % 20) + 1)
        when n % 10 = 7 then 'perf-ctw-' || (((n - 1) % 10) + 1)
        else 'perf-rap-' || (((n - 1) % 10) + 1)
      end,
      case
        when n % 10 <= 6 then 'rdl'
        when n % 10 = 7 then 'ctw'
        else 'rap'
      end,
      'submitted', 300,
      timestamptz '2026-02-01 08:00:00+00' + ((n % 300) * interval '1 day'),
      timestamptz '2026-02-01 08:10:00+00' + ((n % 300) * interval '1 day'),
      case
        when n % 10 <= 6 then 8
        when n % 10 = 7 then 3
        else 5
      end,
      case
        when n % 10 <= 6 then 6
        when n % 10 = 7 then 2
        else 3
      end
    from generate_series(1, 3913) n;

    -- Anomalous independent Reading saved scores with complete answer rows.
    insert into public.reading_attempts
      (attempt_id, student_id, logical_item_id, task_type, status,
       elapsed_seconds, started_at, submitted_at, total_points, correct_points)
    select ('42000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
      ('20000000-0000-4000-8000-' || lpad((((n - 1) % 169) + 1)::text, 12, '0'))::uuid,
      'perf-rdl-' || (((n - 1) % 20) + 1), 'rdl', 'submitted', 300,
      timestamptz '2026-06-15 08:00:00+00' + (n * interval '1 day'),
      timestamptz '2026-06-15 08:10:00+00' + (n * interval '1 day'),
      0, 6
    from generate_series(1, 5) n;

    insert into public.reading_attempt_answers
      (attempt_answer_id, attempt_id, logical_item_id, question_id, slot_id,
       answer_kind, student_answer, is_correct, question_time_seconds, created_at)
    select md5('ra-rdl-' || attempt.attempt_id::text || '-' || question.question_id)::uuid,
      attempt.attempt_id, attempt.logical_item_id, question.question_id, null,
      'option', 'A', question.question_order <= 6, 20, attempt.submitted_at
    from public.reading_attempts attempt
    join public.reading_questions question
      on question.logical_item_id = attempt.logical_item_id
    where attempt.task_type = 'rdl'
      and attempt.logical_item_id like 'perf-rdl-%';

    insert into public.reading_attempt_answers
      (attempt_answer_id, attempt_id, logical_item_id, question_id, slot_id,
       answer_kind, student_answer, is_correct, question_time_seconds, created_at)
    select md5('ra-ctw-' || attempt.attempt_id::text || '-' || slot.slot_id)::uuid,
      attempt.attempt_id, attempt.logical_item_id, question.question_id, slot.slot_id,
      'ctw_slot', 'word', slot.slot_order <= 2, 20, attempt.submitted_at
    from public.reading_attempts attempt
    join public.reading_questions question
      on question.logical_item_id = attempt.logical_item_id
    join public.reading_ctw_slots slot on slot.question_id = question.question_id
    where attempt.task_type = 'ctw'
      and attempt.logical_item_id like 'perf-ctw-%';

    insert into public.reading_attempt_answers
      (attempt_answer_id, attempt_id, logical_item_id, question_id, slot_id,
       answer_kind, student_answer, is_correct, question_time_seconds, created_at)
    select md5('ra-rap-' || attempt.attempt_id::text || '-' || question.question_id)::uuid,
      attempt.attempt_id, attempt.logical_item_id, question.question_id, null,
      'option', 'A', question.question_order <= 3, 20, attempt.submitted_at
    from public.reading_attempts attempt
    join public.reading_questions question
      on question.logical_item_id = attempt.logical_item_id
    where attempt.task_type = 'rap'
      and attempt.logical_item_id like 'perf-rap-%';

    insert into public.reading_full_set_attempts
      (attempt_id, student_id, full_set_id, status, current_module, started_at, completed_at)
    select ('52000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
      ('20000000-0000-4000-8000-' || lpad((((n - 1) % 169) + 1)::text, 12, '0'))::uuid,
      '2026' || lpad(n::text, 4, '0'), 'completed', 2,
      timestamptz '2026-03-01 08:00:00+00' + ((n % 300) * interval '1 day'),
      timestamptz '2026-03-01 12:00:00+00' + ((n % 300) * interval '1 day')
    from generate_series(1, 191) n;

    insert into public.reading_full_set_module_attempts
      (module_attempt_id, attempt_id, module_number, status, time_limit_seconds,
       started_at, deadline_at, submitted_at, total_points, correct_points)
    select ('53000000-0000-4000-8000-' || lpad((n * 10 + m)::text, 12, '0'))::uuid,
      ('52000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
      m, 'submitted',
      case when m = 1 then 540 else 1110 end,
      timestamptz '2026-03-01 08:00:00+00' + ((n % 300) * interval '1 day')
        + ((m - 1) * interval '1 hour'),
      timestamptz '2026-03-01 08:10:00+00' + ((n % 300) * interval '1 day')
        + ((m - 1) * interval '1 hour'),
      timestamptz '2026-03-01 09:00:00+00' + ((n % 300) * interval '1 day')
        + ((m - 1) * interval '1 hour'),
      case when m = 1 then 35 else 15 end,
      case when m = 1 then 35 else 15 end
    from generate_series(1, 191) n
    cross join generate_series(1, 2) m;

    with groups as (
      select n, 1 as module_number, g, 'perf-fs-m1-' || g as logical_item_id,
        7 as question_count
      from generate_series(1, 191) n
      cross join generate_series(1, 5) g
      union all
      select n, 2, g, 'perf-fs-m2-' || g,
        case when g = 4 then 3 else 4 end
      from generate_series(1, 191) n
      cross join generate_series(1, 4) g
    )
    insert into public.reading_full_set_answers
      (answer_id, module_attempt_id, occurrence_id, logical_item_id, question_id,
       slot_id, answer_kind, student_answer, is_correct, question_time_seconds,
       created_at, updated_at)
    select md5('fs-' || groups.n || '-' || groups.module_number || '-' || groups.g || '-' || q)::uuid,
      ('53000000-0000-4000-8000-' || lpad((groups.n * 10 + groups.module_number)::text, 12, '0'))::uuid,
      'perf-oc-' || groups.n || '-' || groups.module_number || '-' || groups.g,
      groups.logical_item_id,
      groups.logical_item_id || '-q' || q,
      null, 'option', 'A', true, 30,
      timestamptz '2026-03-01 09:00:00+00' + ((groups.n % 300) * interval '1 day'),
      timestamptz '2026-03-01 09:00:00+00' + ((groups.n % 300) * interval '1 day')
    from groups
    cross join lateral generate_series(1, groups.question_count) q;

    insert into public.attempts
      (attempt_id, student_id, set_id, correct_count, total_questions,
       time_spent_seconds, started_at, submitted_at)
    select ('33000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
      ('20000000-0000-4000-8000-' || lpad((((n - 1) % 169) + 1)::text, 12, '0'))::uuid,
      'grammar-perf-' || n, 8, 10, 240,
      timestamptz '2026-04-01 08:00:00+00' + ((n % 300) * interval '1 day'),
      timestamptz '2026-04-01 08:04:00+00' + ((n % 300) * interval '1 day')
    from generate_series(1, 111) n;

    insert into public.attempt_answers
      (attempt_answer_id, attempt_id, question_id, student_id, set_id,
       question_order, submitted_order_text, correct_order_text, is_correct,
       question_time_seconds, grammar_tags_text, answered_at)
    select md5('ga-' || attempt.attempt_id::text || '-' || q)::uuid,
      attempt.attempt_id,
      'perf-set-' || (((regexp_replace(attempt.set_id, '\\D', '', 'g')::integer - 1) % 50) + 1)
        || '-q' || q,
      attempt.student_id,
      'perf-set-' || (((regexp_replace(attempt.set_id, '\\D', '', 'g')::integer - 1) % 50) + 1),
      q, 'grammar-' || q, 'grammar-' || q, q <= 8, 20,
      'perf-tag', attempt.submitted_at
    from public.attempts attempt
    cross join generate_series(1, 10) q
    where attempt.set_id like 'grammar-perf-%';

    insert into public.reading_question_category_sessions
      (session_id, student_id, question_category, status, elapsed_seconds,
       total_points, correct_points, completed_at)
    select ('62000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
      ('20000000-0000-4000-8000-' || lpad((((n - 1) % 169) + 1)::text, 12, '0'))::uuid,
      '推断题', 'completed', 300, 8, 6,
      timestamptz '2026-05-01 08:00:00+00' + ((n % 300) * interval '1 day')
    from generate_series(1, 31) n;

    insert into public.reading_question_category_session_answers
      (answer_id, session_id, logical_item_id, question_id, answer_kind,
       student_answer, is_correct, question_time_seconds, created_at)
    select md5('rc-' || session.session_id::text || '-' || q)::uuid,
      session.session_id, 'perf-rap-cat', 'perf-rap-cat-q' || q,
      'option', 'A', q <= 6, 20, session.completed_at
    from public.reading_question_category_sessions session
    cross join generate_series(1, 8) q
    where session.session_id::text like '62000000-%';

    -- Mirror the relevant production indexes in the local scale fixture.
    create index perf_attempts_student_idx on public.attempts (student_id);
    create index perf_attempts_set_idx on public.attempts (set_id);
    create index perf_attempt_answers_attempt_idx on public.attempt_answers (attempt_id);
    create index perf_attempt_answers_student_idx on public.attempt_answers (student_id);
    create index perf_reading_attempts_student_idx on public.reading_attempts (student_id);
    create index perf_reading_attempt_answers_attempt_idx on public.reading_attempt_answers (attempt_id);
    create index perf_full_set_attempts_student_idx on public.reading_full_set_attempts (student_id);
    create index perf_full_set_modules_attempt_idx on public.reading_full_set_module_attempts (attempt_id);
    create index perf_full_set_answers_module_idx on public.reading_full_set_answers (module_attempt_id);
    create index perf_category_answers_session_idx on public.reading_question_category_session_answers (session_id);
    create index perf_sources_set_idx on public.practice_item_sources (source_set_id);
    create index perf_map_source_question_idx on public.practice_item_question_map (source_id, source_question_id);
    create index perf_reading_questions_item_idx on public.reading_questions (logical_item_id);
    create index perf_reading_slots_question_idx on public.reading_ctw_slots (question_id);

    analyze public.profiles;
    analyze public.attempts;
    analyze public.attempt_answers;
    analyze public.reading_attempts;
    analyze public.reading_attempt_answers;
    analyze public.reading_full_set_attempts;
    analyze public.reading_full_set_module_attempts;
    analyze public.reading_full_set_answers;
    analyze public.reading_question_category_sessions;
    analyze public.reading_question_category_session_answers;
    analyze public.practice_item_sources;
    analyze public.practice_item_question_map;
    analyze public.reading_questions;
    analyze public.reading_ctw_slots;
  `;
  await db.exec(scaleSql);

  const timings = {};
  const timed = async (label, sql, params) => {
    const start = process.hrtime.bigint();
    const result = await rows(db, sql, params);
    const elapsed = Number(process.hrtime.bigint() - start) / 1e6;
    timings[label] = Math.round(elapsed);
    return result;
  };

  await db.exec("set statement_timeout = '30000ms'");

  const dataset = (
    await rows(
      db,
      `select
        (select count(*) from public.admin_statistics_students)::integer as students,
        (select count(*) from public.admin_statistics_group_attempts)::integer as groups,
        (select count(*) from public.admin_statistics_answer_facts)::integer as answers`
    )
  )[0];
  console.log("admin-statistics performance dataset:", dataset);

  const baseCount = await timed(
    "base_group_count",
    "select count(*)::integer as count from public.admin_statistics_group_attempts"
  );
  const resolved = await timed(
    "resolved_count",
    `select count(*)::integer as total,
      count(*) filter (where is_complete)::integer as complete,
      count(effective_accuracy)::integer as scored
     from public.admin_statistics_group_attempts_resolved`
  );
  const fallback = await timed(
    "fallback_count",
    `select
      count(*) filter (where score_status = 'answer_fallback')::integer as fallback,
      count(*) filter (where score_status = 'unavailable')::integer as unavailable
     from public.admin_statistics_group_attempts_resolved`
  );
  const candidateResolved = await timed(
    "candidate_resolved",
    `with
    scope as materialized (
      select profile.id as student_id
      from public.profiles profile
      where profile.is_active
        and profile.role = 'student'
        and not exists (
          select 1 from public.admin_statistics_excluded_accounts excluded
          where excluded.account_id = profile.id
        )
    ),
    bas_counts as materialized (
      select source.item_id,
        count(distinct mapping.logical_question_order)::integer as question_count
      from public.practice_item_sources source
      join public.practice_item_question_map mapping
        on mapping.source_id = source.source_id
      where source.task_type = 'build_sentence'
        and mapping.logical_question_order between 1 and 10
      group by source.item_id
    ),
    bas_groups as materialized (
      select
        'bas:' || attempt.attempt_id::text as group_attempt_id,
        'bas_formal'::text as source_kind,
        attempt.student_id,
        source.item_id::text as item_id,
        attempt.attempt_id as source_attempt_id,
        attempt.submitted_at as completed_at,
        counts.question_count as expected_points,
        attempt.correct_count as saved_correct,
        attempt.total_questions as saved_total,
        coalesce(
          attempt.total_questions = counts.question_count
          and counts.question_count > 0,
          false
        ) as attempt_total_matches,
        coalesce(
          attempt.correct_count is not null
          and attempt.total_questions = counts.question_count
          and counts.question_count > 0
          and attempt.correct_count between 0 and attempt.total_questions,
          false
        ) as saved_score_valid
      from public.attempts attempt
      join scope on scope.student_id = attempt.student_id
      join public.practice_item_sources source
        on source.task_type = 'build_sentence'
       and source.source_set_id = attempt.set_id
      join bas_counts counts on counts.item_id = source.item_id
      where attempt.submitted_at is not null
    ),
    reading_groups as materialized (
      select
        'reading:' || attempt.attempt_id::text as group_attempt_id,
        'reading_independent'::text as source_kind,
        attempt.student_id,
        attempt.logical_item_id as item_id,
        attempt.attempt_id as source_attempt_id,
        attempt.submitted_at as completed_at,
        item.scored_item_count as expected_points,
        attempt.correct_points as saved_correct,
        attempt.total_points as saved_total,
        coalesce(
          attempt.status = 'submitted'
          and item.scored_item_count > 0
          and attempt.total_points = item.scored_item_count,
          false
        ) as attempt_total_matches,
        coalesce(
          attempt.status = 'submitted'
          and attempt.correct_points is not null
          and item.scored_item_count > 0
          and attempt.total_points = item.scored_item_count
          and attempt.correct_points between 0 and attempt.total_points,
          false
        ) as saved_score_valid
      from public.reading_attempts attempt
      join scope on scope.student_id = attempt.student_id
      join public.reading_logical_items item
        on item.logical_item_id = attempt.logical_item_id
      where attempt.status = 'submitted'
        and attempt.submitted_at is not null
    ),
    fullset_scope as materialized (
      select
        full_set.student_id,
        module.module_attempt_id,
        module.module_number,
        module.submitted_at
      from public.reading_full_set_attempts full_set
      join scope on scope.student_id = full_set.student_id
      join public.reading_full_set_module_attempts module
        on module.attempt_id = full_set.attempt_id
       and module.status = 'submitted'
      where full_set.status = 'completed'
    ),
    fullset_question_agg as materialized (
      select
        answer.module_attempt_id,
        answer.occurrence_id,
        answer.logical_item_id,
        answer.question_id,
        count(*)::integer as answer_rows,
        count(*) filter (where answer.is_correct is not null)::integer as graded_rows,
        count(*) filter (where answer.is_correct)::integer as correct_rows,
        count(distinct coalesce(answer.slot_id, ''))::integer as distinct_points,
        count(*) filter (where answer.is_correct is null)::integer as ungraded_rows
      from public.reading_full_set_answers answer
      join fullset_scope on fullset_scope.module_attempt_id = answer.module_attempt_id
      group by
        answer.module_attempt_id,
        answer.occurrence_id,
        answer.logical_item_id,
        answer.question_id
    ),
    fullset_group_agg as materialized (
      select
        question.module_attempt_id,
        question.occurrence_id,
        question.logical_item_id,
        sum(question.answer_rows)::integer as answer_rows,
        sum(question.graded_rows)::integer as graded_rows,
        sum(question.correct_rows)::integer as correct_rows,
        sum(question.distinct_points)::integer as distinct_points,
        sum(question.ungraded_rows)::integer as ungraded_rows
      from fullset_question_agg question
      group by question.module_attempt_id, question.occurrence_id, question.logical_item_id
    ),
    fullset_groups as materialized (
      select
        'full_set:' || answers.module_attempt_id::text || ':' || answers.occurrence_id
          as group_attempt_id,
        'reading_full_set'::text as source_kind,
        fullset_scope.student_id,
        answers.logical_item_id as item_id,
        null::uuid as source_attempt_id,
        fullset_scope.submitted_at as completed_at,
        item.scored_item_count as expected_points,
        answers.correct_rows as saved_correct,
        answers.answer_rows as saved_total,
        coalesce(
          item.scored_item_count > 0
          and answers.answer_rows = item.scored_item_count,
          false
        ) as attempt_total_matches,
        coalesce(
          item.scored_item_count > 0
          and answers.answer_rows = item.scored_item_count
          and answers.distinct_points = answers.answer_rows
          and answers.graded_rows = answers.answer_rows
          and answers.ungraded_rows = 0,
          false
        ) as saved_score_valid
      from fullset_group_agg answers
      join fullset_scope on fullset_scope.module_attempt_id = answers.module_attempt_id
      join public.reading_logical_items item
        on item.logical_item_id = answers.logical_item_id
    ),
    all_groups as materialized (
      select * from bas_groups
      union all
      select * from reading_groups
      union all
      select * from fullset_groups
    ),
    invalid as materialized (
      select * from all_groups
      where not saved_score_valid
        and source_kind in ('bas_formal', 'reading_independent')
    ),
    coverage as materialized (
      select
        grouped.group_attempt_id,
        grouped.answer_rows,
        grouped.identity_rows,
        grouped.distinct_points,
        grouped.graded_rows,
        grouped.correct_rows,
        grouped.ungraded_rows,
        (
          invalid.expected_points > 0
          and grouped.answer_rows = invalid.expected_points
          and grouped.identity_rows = grouped.answer_rows
          and grouped.distinct_points = invalid.expected_points
          and grouped.graded_rows = grouped.answer_rows
          and grouped.ungraded_rows = 0
        ) as answer_complete
      from (
        select
          'bas:' || answer.attempt_id::text as group_attempt_id,
          count(*)::integer as answer_rows,
          count(mapping.logical_question_order)::integer as identity_rows,
          count(distinct mapping.logical_question_order)::integer as distinct_points,
          count(*) filter (where answer.is_correct is not null)::integer as graded_rows,
          count(*) filter (where answer.is_correct)::integer as correct_rows,
          count(*) filter (where answer.is_correct is null)::integer as ungraded_rows
        from public.attempt_answers answer
        join public.attempts parent on parent.attempt_id = answer.attempt_id
        join invalid on invalid.source_kind = 'bas_formal'
          and invalid.source_attempt_id = answer.attempt_id
        left join public.practice_item_sources source
          on source.task_type = 'build_sentence'
         and source.source_set_id = parent.set_id
        left join public.practice_item_question_map mapping
          on mapping.source_id = source.source_id
         and mapping.source_question_id = answer.question_id
        where exists (
          select 1 from invalid where source_kind = 'bas_formal'
        )
        group by answer.attempt_id

        union all

        select
          'reading:' || answer.attempt_id::text as group_attempt_id,
          count(*)::integer as answer_rows,
          count(*)::integer as identity_rows,
          count(distinct answer.question_id || '|' || coalesce(answer.slot_id, ''))::integer
            as distinct_points,
          count(*) filter (where answer.is_correct is not null)::integer as graded_rows,
          count(*) filter (where answer.is_correct)::integer as correct_rows,
          count(*) filter (where answer.is_correct is null)::integer as ungraded_rows
        from public.reading_attempt_answers answer
        join invalid on invalid.source_kind = 'reading_independent'
          and invalid.source_attempt_id = answer.attempt_id
        where exists (
          select 1 from invalid where source_kind = 'reading_independent'
        )
        group by answer.attempt_id
      ) grouped
      join invalid on invalid.group_attempt_id = grouped.group_attempt_id
      where exists (select 1 from invalid)
    ),
    resolved as (
      select
        true as is_complete,
        case
          when saved_total > 0 then round(saved_correct::numeric / saved_total, 6)
          else null
        end as effective_accuracy
      from all_groups
      where saved_score_valid

      union all

      select
        coalesce(invalid.attempt_total_matches or coverage.answer_complete, false),
        case
          when coverage.answer_complete and invalid.expected_points > 0
            then round(coverage.correct_rows::numeric / invalid.expected_points, 6)
          else null
        end
      from invalid
      left join coverage using (group_attempt_id)
      where invalid.source_kind in ('bas_formal', 'reading_independent')

      union all

      select
        coalesce(base.attempt_total_matches, false),
        null::numeric
      from all_groups base
      where base.source_kind = 'reading_full_set'
        and not base.saved_score_valid
    )
    select
      count(*)::integer as total,
      count(*) filter (where is_complete)::integer as complete,
      count(effective_accuracy)::integer as scored
    from resolved`
  );
  assert.equal(number(candidateResolved[0].total), number(resolved[0].total));
  assert.equal(number(candidateResolved[0].complete), number(resolved[0].complete));
  assert.equal(number(candidateResolved[0].scored), number(resolved[0].scored));

  const first = await timed(
    "first_count",
    `select count(*)::integer as total,
      count(effective_accuracy)::integer as scored
     from public.admin_statistics_group_first_attempts`
  );
  const latest = await timed(
    "latest_count",
    `select count(*)::integer as total,
      count(effective_accuracy)::integer as scored
     from public.admin_statistics_group_latest_attempts`
  );
  await timed(
    "rank_bas",
    `select count(*)::integer as count from public.admin_stats_group_activity(
      null, null, array['build_sentence'], null, null, null, null, 1, 10
    )`
  );
  await timed(
    "rank_ctw",
    `select count(*)::integer as count from public.admin_stats_group_activity(
      null, null, array['ctw'], null, null, null, null, 1, 10
    )`
  );
  await timed(
    "rank_rdl",
    `select count(*)::integer as count from public.admin_stats_group_activity(
      null, null, array['rdl'], null, null, null, null, 1, 10
    )`
  );
  await timed(
    "rank_rap",
    `select count(*)::integer as count from public.admin_stats_group_activity(
      null, null, array['rap'], null, null, null, null, 1, 10
    )`
  );
  await timed(
    "question_performance",
    `select count(*)::integer as count from public.admin_stats_question_performance(
      null, array['aaaaaaaa-0000-4000-8000-100000000001'],
      array['build_sentence'], null, null, null, 'first', false
    )`
  );
  await timed(
    "answer_distribution",
    `select count(*)::integer as count from public.admin_stats_answer_distribution(
      null, array['aaaaaaaa-0000-4000-8000-100000000001'],
      array['build_sentence'], null, null, null, 'all', true,
      array['q:09'], 1, 50
    )`
  );
  await timed(
    "full_set_overview",
    `select count(*)::integer as count from public.admin_stats_full_set_overview()`
  );
  await timed(
    "full_set_first_groups",
    `select count(*)::integer as count
     from public.admin_statistics_full_set_first_group_attempts`
  );
  await timed(
    "student_ability",
    `select count(*)::integer as count
     from public.admin_stats_student_ability(
       '20000000-0000-4000-8000-000000000001', 'first'
     )`
  );

  console.log("admin-statistics performance timings (ms):", timings);

  assert.equal(number(resolved[0].total), number(baseCount[0].count));
  assert.ok(number(resolved[0].complete) > 0);
  assert.equal(number(fallback[0].fallback), 11);
  assert.equal(number(fallback[0].unavailable), 2);
  assert.ok(number(first[0].total) > 0);
  assert.equal(number(first[0].total), number(latest[0].total));

  for (const [label, elapsed] of Object.entries(timings)) {
    assert.ok(elapsed < 20000, `${label} exceeded 20s local threshold: ${elapsed}ms`);
  }

  await db.close();
});

test("admin statistics fallback identity and source isolation", async () => {
  const db = new PGlite();
  await db.exec(fixtureSql);
  await db.exec(migration);
  await db.exec(performanceFix);
  await db.exec(finalOptimization);

  await db.exec(`
    insert into public.practice_items (item_id, task_type)
    values ('99999999-0000-4000-8000-000000000001', 'build_sentence');

    insert into public.practice_item_sources
      (source_id, item_id, task_type, source_set_id, source_question_id, is_canonical)
    values (
      '99999999-0000-4000-8000-000000000002',
      '99999999-0000-4000-8000-000000000001',
      'build_sentence', 'edge-no-map', null, true
    );

    insert into public.attempts
      (attempt_id, student_id, set_id, correct_count, total_questions,
       time_spent_seconds, started_at, submitted_at)
    values (
      '99999999-0000-4000-8000-000000000010', '${A}', 'edge-no-map',
      0, 10, 100, '2026-06-01T00:00:00Z', '2026-06-01T00:10:00Z'
    );

    insert into public.attempts
      (attempt_id, student_id, set_id, correct_count, total_questions,
       time_spent_seconds, started_at, submitted_at)
    values (
      '99999999-0000-4000-8000-000000000011', '${A}', 'set-main-1',
      15, 10, 100, '2026-06-02T00:00:00Z', '2026-06-02T00:10:00Z'
    );

    insert into public.attempt_answers
      (attempt_answer_id, attempt_id, question_id, student_id, set_id,
       question_order, submitted_order_text, correct_order_text, is_correct,
       question_time_seconds, grammar_tags_text, answered_at)
    select md5('edge-ba-' || q)::uuid,
      '99999999-0000-4000-8000-000000000011', 'set-main-1-q' || q, '${A}',
      'decoy-answer-set', q, 'x', 'x', q <= 8, 20, 'tag',
      '2026-06-02T00:10:00Z'
    from generate_series(1, 10) q;

    insert into public.reading_logical_items
      (logical_item_id, module, scored_item_count, is_active)
    values ('edge-rdl', 'rdl', 2, true);

    insert into public.reading_questions
      (question_id, logical_item_id, question_order, module, question_type, question_category)
    values
      ('edge-rdl-q1', 'edge-rdl', 1, 'rdl', 'rdl', null),
      ('edge-rdl-q2', 'edge-rdl', 2, 'rdl', 'rdl', null);

    insert into public.reading_attempts
      (attempt_id, student_id, logical_item_id, task_type, status,
       elapsed_seconds, started_at, submitted_at, total_points, correct_points)
    values
      ('99999999-0000-4000-8000-000000000020', '${B}', 'edge-rdl', 'rdl', 'submitted',
       100, '2026-06-03T00:00:00Z', '2026-06-03T00:05:00Z', 0, 1),
      ('99999999-0000-4000-8000-000000000021', '${C}', 'edge-rdl', 'rdl', 'submitted',
       100, '2026-06-04T00:00:00Z', '2026-06-04T00:05:00Z', 0, 1);

    insert into public.reading_attempt_answers
      (attempt_answer_id, attempt_id, logical_item_id, question_id, slot_id,
       answer_kind, student_answer, is_correct, question_time_seconds, created_at)
    values
      (md5('edge-ra-1')::uuid, '99999999-0000-4000-8000-000000000020',
       'edge-rdl', 'edge-rdl-q1', null, 'option', 'A', true, 20,
       '2026-06-03T00:05:00Z'),
      (md5('edge-ra-2')::uuid, '99999999-0000-4000-8000-000000000020',
       'edge-rdl', 'edge-rdl-q2', null, 'option', 'B', false, 20,
       '2026-06-03T00:05:00Z'),
      (md5('edge-ra-3')::uuid, '99999999-0000-4000-8000-000000000021',
       'edge-rdl', 'edge-rdl-q1', null, 'option', 'A', true, 20,
       '2026-06-04T00:05:00Z'),
      (md5('edge-ra-4')::uuid, '99999999-0000-4000-8000-000000000021',
       'edge-wrong-item', 'edge-rdl-q2', null, 'option', 'B', false, 20,
       '2026-06-04T00:05:00Z');
  `);

  const noMap = (
    await rows(
      db,
      `select is_complete, effective_accuracy, score_status
       from public.admin_statistics_group_attempts_resolved
       where group_attempt_id = 'bas:99999999-0000-4000-8000-000000000010'`
    )
  )[0];
  assert.equal(noMap.is_complete, false);
  assert.equal(noMap.effective_accuracy, null);
  assert.equal(noMap.score_status, "incomplete");

  const basFallback = (
    await rows(
      db,
      `select is_complete, effective_accuracy, score_status
       from public.admin_statistics_group_attempts_resolved
       where group_attempt_id = 'bas:99999999-0000-4000-8000-000000000011'`
    )
  )[0];
  assert.equal(basFallback.is_complete, true);
  assert.equal(number(basFallback.effective_accuracy), 0.8);
  assert.equal(basFallback.score_status, "answer_fallback");

  const readingValid = (
    await rows(
      db,
      `select is_complete, effective_accuracy, score_status
       from public.admin_statistics_group_attempts_resolved
       where group_attempt_id = 'reading:99999999-0000-4000-8000-000000000020'`
    )
  )[0];
  assert.equal(readingValid.is_complete, true);
  assert.equal(number(readingValid.effective_accuracy), 0.5);
  assert.equal(readingValid.score_status, "answer_fallback");

  const readingInvalidIdentity = (
    await rows(
      db,
      `select is_complete, effective_accuracy, score_status
       from public.admin_statistics_group_attempts_resolved
       where group_attempt_id = 'reading:99999999-0000-4000-8000-000000000021'`
    )
  )[0];
  assert.equal(readingInvalidIdentity.is_complete, false);
  assert.equal(readingInvalidIdentity.effective_accuracy, null);
  assert.equal(readingInvalidIdentity.score_status, "incomplete");

  const basTypes = await rows(
    db,
    "select distinct practice_type from public.admin_stats_bas_activity()"
  );
  assert.deepEqual(basTypes.map((row) => row.practice_type), ["build_sentence"]);

  const ctwTypes = await rows(
    db,
    "select distinct practice_type from public.admin_stats_reading_activity('ctw')"
  );
  assert.deepEqual(ctwTypes.map((row) => row.practice_type), ["ctw"]);

  const rankedCtw = await rows(
    db,
    `select distinct practice_type
     from public.admin_stats_group_activity(
       null, null, array['ctw'], null, null, null, null, 1, 10
     )`
  );
  assert.deepEqual(rankedCtw.map((row) => row.practice_type), ["ctw"]);

  await db.close();
});
