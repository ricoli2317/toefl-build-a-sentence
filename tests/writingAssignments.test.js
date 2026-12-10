const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  CUSTOM_EMAIL_CLOSING_INSTRUCTION,
  buildCustomEmailTaskInstruction,
  buildCustomWritingQuestionSnapshot,
  calculateWritingAssignmentStudentStatus,
  earliestWritingAssignmentSubmission,
  getWritingAssignmentReviewAction,
  isLaterWritingAssignmentSubmission,
  isWritingQuestionSnapshot,
  normalizeAssignmentText,
  parseEmailRequirements,
  sortWritingAssignmentStudentGradeRows,
  suggestAcademicDiscussionAvatarType,
  writingAssignmentStudentGradeDisplay,
  writingAssignmentStudentGradeLabel,
  writingAssignmentStudentGradeSortValue,
  writingAssignmentTitle,
  writingAssignmentWithdrawBlockedMessage
} = require("../lib/writingAssignments.ts");
const {
  createStudentSearchMetadata,
  studentSearchRank
} = require("../lib/studentSearch.ts");

const projectRoot = path.resolve(__dirname, "..");

test("custom Email snapshot fills only the fixed renderer fields", () => {
  const question = buildCustomWritingQuestionSnapshot({
    taskType: "email",
    id: "assignment-1",
    now: new Date("2026-08-16T00:00:00Z"),
    fields: {
      title: "  Library Account Help  ",
      scenario: "You need to ask the\nlibrary for help.",
      requirements: "• Explain the problem.\n• Describe what you tried.\n• Request a solution.",
      recipient: "  Library   Services ",
      subject: "Library   account problem"
    }
  });
  assert.equal(question.set_title, "Library Account Help");
  assert.equal(question.scenario, "You need to ask the library for help.");
  assert.equal(
    question.task_instruction,
    "Write an email to Library Services. In your email, do the following:"
  );
  assert.equal(question.closing_instruction, CUSTOM_EMAIL_CLOSING_INSTRUCTION);
  assert.equal(question.question_id, "custom:assignment-1");
  assert.equal(question.recipient, "Library Services");
  assert.equal(question.subject, "Library account problem");
  assert.deepEqual(
    [question.requirement_1, question.requirement_2, question.requirement_3],
    ["Explain the problem.", "Describe what you tried.", "Request a solution."]
  );
  assert.equal(isWritingQuestionSnapshot("email", question), true);
});

test("custom Academic Discussion snapshot matches the existing renderer structure", () => {
  const question = buildCustomWritingQuestionSnapshot({
    taskType: "academic_discussion",
    id: "assignment-2",
    fields: {
      title: "  High School   Course Selection ",
      professor_name: "Dr. Lee",
      professor_prompt: "Should universities\nrequire internships?",
      student_1_name: "Mia",
      student_1_response: "Yes, because they build\npractical skills.",
      student_2_name: "Noah",
      student_2_response: "No, students\tneed flexibility."
    }
  });
  assert.equal(question.set_title, "High School Course Selection");
  assert.equal(question.professor_name, "Dr. Lee");
  assert.equal(question.professor_prompt, "Should universities require internships?");
  assert.equal(question.student_1_response, "Yes, because they build practical skills.");
  assert.equal(question.student_2_response, "No, students need flexibility.");
  assert.equal(question.student_2_name, "Noah");
  assert.equal(isWritingQuestionSnapshot("academic_discussion", question), true);
  assert.equal(isWritingQuestionSnapshot("email", question), false);
});

test("custom question required fields are validated", () => {
  assert.throws(
    () => buildCustomWritingQuestionSnapshot({ taskType: "email", fields: {} }),
    /标题/
  );
});

test("assignment text normalization removes visual line breaks, tabs, and repeated spaces", () => {
  assert.equal(
    normalizeAssignmentText("  Hello\r\nworld\n\nthis\t  is   text  "),
    "Hello world this is text"
  );
});

test("assignment normalization repairs Unicode and high-confidence PDF ligature artifacts", () => {
  assert.equal(normalizeAssignmentText(" beneﬁ\u00a0cial\u200b  ﬂow\tﬃ test "), "beneficial flow ffi test");
  assert.equal(
    normalizeAssignmentText("benefi cial fi nancial fi nances effi cient"),
    "beneficial financial finances efficient"
  );
  assert.equal(
    normalizeAssignmentText("A normal financial plan benefits many students."),
    "A normal financial plan benefits many students."
  );
  assert.equal(normalizeAssignmentText("wifi connection remains separate"), "wifi connection remains separate");
});

test("assignment detail 正确率 uses stored counts and keeps 0% as a valid grade", () => {
  const cases = [
    ["build_sentence", { correct: 7, total: 10 }, "70%"],
    ["ctw", { correct: 8, total: 10 }, "80%"],
    ["rdl", { correct: 1, total: 2 }, "50%"],
    ["rap", { correct: 3, total: 5 }, "60%"],
    ["full_set", { correct: 30, total: 50 }, "60%"],
    ["full_set", { correct: 0, total: 50 }, "0%"],
    ["build_sentence", { correct: 10, total: 10 }, "100%"],
    ["ctw", { correct: 0, total: 10 }, "0%"]
  ];
  for (const [taskType, grade, expected] of cases) {
    assert.equal(
      writingAssignmentStudentGradeLabel(
        writingAssignmentStudentGradeDisplay({ taskType, grade })
      ),
      expected
    );
  }
  assert.equal(
    writingAssignmentStudentGradeLabel(
      writingAssignmentStudentGradeDisplay({ taskType: "ctw", grade: null })
    ),
    "—",
    "historical rows without valid grading never default to 0%"
  );
  assert.equal(
    writingAssignmentStudentGradeLabel(
      writingAssignmentStudentGradeDisplay({ taskType: "ctw", grade: { correct: 0, total: 0 } })
    ),
    "—"
  );
  assert.equal(
    writingAssignmentStudentGradeLabel(
      writingAssignmentStudentGradeDisplay({ taskType: "ctw", grade: { correct: null, total: 10 } })
    ),
    "—",
    "a missing correct count is never coerced into 0%"
  );
});

test("assignment detail WE / AD shows only the published final score and 待评分 otherwise", () => {
  const email = (publishedScore, submitted) => writingAssignmentStudentGradeLabel(
    writingAssignmentStudentGradeDisplay({
      publishedScore,
      submitted,
      taskType: "email"
    })
  );
  assert.equal(email(3, true), "3/5");
  assert.equal(email(0, true), "0/5");
  assert.equal(email(5, true), "5/5");
  assert.equal(email(null, true), "待评分");
  assert.equal(email(null, false), "—");
  assert.equal(email(6, true), "待评分", "an invalid score is not published grading");
  assert.equal(
    writingAssignmentStudentGradeLabel(
      writingAssignmentStudentGradeDisplay({
        publishedScore: 4,
        submitted: true,
        taskType: "academic_discussion"
      })
    ),
    "4/5"
  );
});

test("assignment grade sorting compares mixed types by ratio and keeps missing rows last", () => {
  const rows = [
    gradeRow("a", "ctw", { correct: 5, total: 10 }, null),
    gradeRow("b", "email", null, 3),
    gradeRow("c", "rdl", null, null),
    gradeRow("d", "rap", { correct: 9, total: 10 }, null),
    gradeRow("e", "build_sentence", null, null)
  ];
  assert.deepEqual(ids(sortWritingAssignmentStudentGradeRows(rows, "asc")), ["a", "b", "d", "c", "e"]);
  assert.deepEqual(ids(sortWritingAssignmentStudentGradeRows(rows, "desc")), ["d", "b", "a", "c", "e"]);
  // Equal graded values keep the original Assignment order.
  const ties = [
    gradeRow("first", "ctw", { correct: 8, total: 10 }, null),
    gradeRow("second", "full_set", { correct: 40, total: 50 }, null)
  ];
  assert.deepEqual(ids(sortWritingAssignmentStudentGradeRows(ties, "desc")), ["first", "second"]);
  // Same displayed integer percent, but the exact ratio decides the order.
  const roundedTie = [
    gradeRow("two-of-three", "ctw", { correct: 2, total: 3 }, null),
    gradeRow("sixty-seven", "rdl", { correct: 67, total: 100 }, null)
  ];
  assert.deepEqual(
    ids(sortWritingAssignmentStudentGradeRows(roundedTie, "asc")),
    ["two-of-three", "sixty-seven"]
  );
  assert.equal(
    writingAssignmentStudentGradeSortValue(
      writingAssignmentStudentGradeDisplay({ publishedScore: 3, submitted: true, taskType: "email" })
    ),
    0.6
  );
});

function gradeRow(id, taskType, grade, publishedScore) {
  return {
    assignment: { assignment_id: id, task_type: taskType },
    progress: {
      grade,
      latest_submitted_attempt_id: publishedScore === null ? null : `attempt-${id}`,
      published_score: publishedScore
    }
  };
}

function ids(rows) {
  return rows.map((row) => row.assignment.assignment_id);
}

test("custom Academic Discussion stores selected avatar types and preserves manual choice", () => {
  const question = buildCustomWritingQuestionSnapshot({
    taskType: "academic_discussion",
    id: "avatar-selection",
    fields: {
      title: "Campus spaces",
      professor_name: "Emily",
      professor_prompt: "Which spaces should the university improve?",
      student_1_name: "John",
      student_1_response: "The library needs more quiet rooms.",
      student_2_name: "Sarah",
      student_2_response: "Outdoor study areas would help.",
      professor_avatar_type: "male_professor",
      student_1_avatar_type: "male_student",
      student_2_avatar_type: "female_student"
    }
  });
  assert.equal(question.professor_avatar_type, "male_professor");
  assert.equal(question.student_1_avatar_type, "male_student");
  assert.equal(question.student_2_avatar_type, "female_student");
  assert.equal(isWritingQuestionSnapshot("academic_discussion", question), true);

  const switched = buildCustomWritingQuestionSnapshot({
    taskType: "academic_discussion",
    id: "avatar-selection-switched",
    fields: {
      title: "Campus spaces",
      professor_name: "Michael",
      professor_prompt: "Which spaces should the university improve?",
      student_1_name: "John",
      student_1_response: "The library needs more quiet rooms.",
      student_2_name: "Sarah",
      student_2_response: "Outdoor study areas would help.",
      professor_avatar_type: "female_professor",
      student_1_avatar_type: "female_student",
      student_2_avatar_type: "male_student"
    }
  });
  assert.deepEqual(
    [switched.professor_avatar_type, switched.student_1_avatar_type, switched.student_2_avatar_type],
    ["female_professor", "female_student", "male_student"]
  );
});

test("common-name avatar suggestions allow explicit fallback for an unknown name", () => {
  assert.equal(suggestAcademicDiscussionAvatarType("Michael", "professor"), "male_professor");
  assert.equal(suggestAcademicDiscussionAvatarType("Dr. Emily Carter", "professor"), "female_professor");
  assert.equal(suggestAcademicDiscussionAvatarType("John", "student"), "male_student");
  assert.equal(suggestAcademicDiscussionAvatarType("Sarah", "student"), "female_student");
  assert.equal(
    suggestAcademicDiscussionAvatarType("Xylophone", "student", "female_student"),
    "female_student"
  );
});

test("custom Academic Discussion form uses clickable avatar choices and restores snapshot values", () => {
  const source = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentForm.tsx"),
    "utf8"
  );
  assert.match(source, /CustomAvatarPicker/);
  assert.match(source, /aria-pressed=\{active\}/);
  assert.match(source, /manuallySelectedAvatars/);
  assert.match(source, /professor_avatar_type: isProfessorAvatarType\(question\.professor_avatar_type\)/);
  assert.match(source, /student_1_avatar_type: isStudentAvatarType\(question\.student_1_avatar_type\)/);
  assert.match(source, /student_2_avatar_type: isStudentAvatarType\(question\.student_2_avatar_type\)/);
});

test("plain Email requirement lines parse into exactly three structured fields", () => {
  assert.deepEqual(
    parseEmailRequirements("First requirement.\nSecond requirement.\nThird requirement."),
    ["First requirement.", "Second requirement.", "Third requirement."]
  );
});

test("bullet Email requirements remove markers and merge visual line wraps", () => {
  assert.deepEqual(
    parseEmailRequirements(
      "• First requirement with a visual\nline wrap.\n• Second requirement.\n• Third requirement."
    ),
    [
      "First requirement with a visual line wrap.",
      "Second requirement.",
      "Third requirement."
    ]
  );
});

test("numbered Email requirements remove dot and parenthesis markers", () => {
  assert.deepEqual(
    parseEmailRequirements("1. First requirement.\n2) Second requirement.\n3. Third requirement."),
    ["First requirement.", "Second requirement.", "Third requirement."]
  );
});

test("Email requirements reject fewer or more than three items", () => {
  assert.throws(() => parseEmailRequirements("First.\nSecond."), /请输入 3 个邮件要点/);
  assert.throws(
    () => parseEmailRequirements("1. First.\n2. Second.\n3. Third.\n4. Fourth."),
    /请输入 3 个邮件要点/
  );
});

test("custom Email instruction uses normalized recipient and the correct closing template", () => {
  assert.equal(
    buildCustomEmailTaskInstruction("  Maria  "),
    "Write an email to Maria. In your email, do the following:"
  );
  assert.equal(
    CUSTOM_EMAIL_CLOSING_INSTRUCTION,
    "Write as much as you can and in complete sentences."
  );
});

test("custom assignment title comes only from snapshot set_title", () => {
  const question = buildCustomWritingQuestionSnapshot({
    taskType: "email",
    id: "title-test",
    fields: {
      title: "Business Trip Recommendations",
      scenario: "A much longer scenario that must never become the title.",
      requirements: "First.\nSecond.\nThird.",
      recipient: "Maria",
      subject: "Trip"
    }
  });
  assert.equal(question.set_title, "Business Trip Recommendations");
  assert.equal(writingAssignmentTitle(question), "Business Trip Recommendations");
  const listSource = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentList.tsx"),
    "utf8"
  );
  const detailSource = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentDetailView.tsx"),
    "utf8"
  );
  assert.match(listSource, /writingAssignmentTitle\(assignment\.question_snapshot\)/);
  assert.match(detailSource, /writingAssignmentTitle\(assignment\.question_snapshot\)/);
});

test("teacher assignment pages resolve bank titles through the shared logical display resolver", () => {
  const detailRoute = fs.readFileSync(
    path.join(projectRoot, "app/api/teacher/writing/assignments/[assignmentId]/route.ts"),
    "utf8"
  );
  const batchRoute = fs.readFileSync(
    path.join(projectRoot, "app/api/teacher/writing/assignments/batches/[batchId]/route.ts"),
    "utf8"
  );
  const listRoute = fs.readFileSync(
    path.join(projectRoot, "app/api/teacher/writing/assignments/route.ts"),
    "utf8"
  );
  const detailUi = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentDetailView.tsx"),
    "utf8"
  );
  const batchUi = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentCollectionDetailView.tsx"),
    "utf8"
  );
  const bodyUi = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentDetailBody.tsx"),
    "utf8"
  );
  assert.match(listRoute, /display_name: displayNames\.get\(assignment\.assignment_id\) \?\? snapshotTitle/);
  assert.match(listRoute, /loadWritingAssignmentDisplayNames/);
  assert.doesNotMatch(listRoute, /loadHistoricalPracticeDisplayResolver/);
  assert.match(detailRoute, /loadWritingAssignmentDisplayNames/);
  assert.match(detailRoute, /display_name:[\s\S]{0,80}displayNames\.get\(String\(assignment\.assignment_id\)\)/);
  assert.match(batchRoute, /loadWritingAssignmentDisplayNames/);
  assert.match(batchRoute, /display_name:[\s\S]{0,120}displayNames\.get\(assignment\.assignment_id\)/);
  // The shared detail body carries the per-question row title exactly once;
  // the collection wrapper only uses the question title for its fallback
  // heading, and 题目进度 no longer exists.
  assert.equal(
    (bodyUi.match(/assignment\.display_name \|\| writingAssignmentTitle\(assignment\.question_snapshot\)/g) ?? []).length,
    1
  );
  assert.match(batchUi, /collection\.assignments\[0\]\.display_name \|\| writingAssignmentTitle\(collection\.assignments\[0\]\.question_snapshot\)/);
  assert.doesNotMatch(batchUi, /题目进度/);
  assert.match(detailUi, /assignment\.display_name \|\| writingAssignmentTitle\(assignment\.question_snapshot\)/);
});

test("custom Email form exposes one three-requirement textarea and normalizes on blur", () => {
  const source = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentForm.tsx"),
    "utf8"
  );
  assert.match(source, /\["requirements", "三个要点"\]/);
  assert.doesNotMatch(source, /\["requirement_1", "Requirement 1"\]/);
  assert.match(source, /每个要点一行/);
  assert.match(source, /normalizeEmailRequirementsInput/);
  assert.match(source, /onBlur=\{\(\) => onBlur\(field\)\}/);
});

test("assignment status is dynamic and uses the earliest submitted retake", () => {
  const dueAt = "2026-08-20T12:00:00.000Z";
  const firstSubmittedAt = earliestWritingAssignmentSubmission([
    "2026-08-21T09:00:00.000Z",
    "2026-08-19T09:00:00.000Z",
    null
  ]);
  assert.equal(firstSubmittedAt, "2026-08-19T09:00:00.000Z");
  assert.equal(calculateWritingAssignmentStudentStatus({ dueAt, firstSubmittedAt }), "completed");
  assert.equal(calculateWritingAssignmentStudentStatus({ dueAt, firstSubmittedAt: "2026-08-21T09:00:00.000Z" }), "late_completed");
  assert.equal(calculateWritingAssignmentStudentStatus({ dueAt, firstSubmittedAt: null, now: new Date("2026-08-21T00:00:00Z") }), "overdue");
  assert.equal(calculateWritingAssignmentStudentStatus({ dueAt: null, firstSubmittedAt: null }), "pending");
});

test("assignment review action selects the latest submitted attempt state", () => {
  assert.equal(getWritingAssignmentReviewAction({
    latestSubmittedAttemptId: null,
    latestReviewStatus: null
  }), null);
  assert.deepEqual(getWritingAssignmentReviewAction({
    latestSubmittedAttemptId: "attempt-2",
    latestReviewStatus: null
  }), { attemptId: "attempt-2", label: "批改" });
  assert.deepEqual(getWritingAssignmentReviewAction({
    latestSubmittedAttemptId: "attempt-2",
    latestReviewStatus: "reviewing"
  }), { attemptId: "attempt-2", label: "继续批改" });
  assert.deepEqual(getWritingAssignmentReviewAction({
    latestSubmittedAttemptId: "attempt-2",
    latestReviewStatus: "published"
  }), { attemptId: "attempt-2", label: "查看批改" });
});

test("latest review target uses submitted time then attempt ID without changing earliest completion", () => {
  const older = { attempt_id: "attempt-1", submitted_at: "2026-08-19T09:00:00.000Z" };
  const newer = { attempt_id: "attempt-2", submitted_at: "2026-08-21T09:00:00.000Z" };
  const sameTimeHigherId = { attempt_id: "attempt-3", submitted_at: newer.submitted_at };
  assert.equal(isLaterWritingAssignmentSubmission(newer, older), true);
  assert.equal(isLaterWritingAssignmentSubmission(older, newer), false);
  assert.equal(isLaterWritingAssignmentSubmission(sameTimeHigherId, newer), true);
  assert.equal(
    earliestWritingAssignmentSubmission([newer.submitted_at, older.submitted_at]),
    older.submitted_at
  );
});

test("withdraw is available only before any student attempt exists", () => {
  assert.equal(writingAssignmentWithdrawBlockedMessage({
    hasAttempts: false,
    submittedCount: 0
  }), null);
  assert.equal(writingAssignmentWithdrawBlockedMessage({
    hasAttempts: true,
    submittedCount: 0
  }), "已有学生开始作答，不能撤回");
  assert.equal(writingAssignmentWithdrawBlockedMessage({
    hasAttempts: true,
    submittedCount: 1
  }), "已有学生提交，不能撤回");
});

test("assignment student search reuses Chinese and pinyin matching", () => {
  const metadata = createStudentSearchMetadata("王小明");
  assert.equal(Number.isFinite(studentSearchRank(metadata, "王小明", "王小明")), true);
  assert.equal(Number.isFinite(studentSearchRank(metadata, "王小明", "wang")), true);
  assert.equal(Number.isFinite(studentSearchRank(metadata, "王小明", "wxm")), true);
});

test("assignment SQL is copyable and links the existing writing attempts atomically", () => {
  const sql = fs.readFileSync(path.join(projectRoot, "supabase/writing_assignments.sql"), "utf8");
  assert.match(sql, /create table if not exists public\.writing_assignments/);
  assert.match(sql, /create table if not exists public\.writing_assignment_students/);
  assert.match(sql, /primary key \(assignment_id, student_id\)/);
  assert.match(sql, /writing_attempts[\s\S]*add column if not exists assignment_id uuid null/);
  assert.match(sql, /create or replace function public\.create_writing_assignment/);
  assert.match(sql, /security definer/);
  assert.match(sql, /alter table public\.writing_assignments enable row level security/);
  assert.match(sql, /constraint writing_assignments_question_source_value_check/);
  assert.match(sql, /constraint writing_assignments_question_source_check check/);
  assert.equal(
    (sql.match(/constraint writing_assignments_question_source_check check/g) ?? []).length,
    1
  );
});

test("assignment lifecycle SQL is rerunnable, transactional, and never deletes assignments", () => {
  const sql = fs.readFileSync(path.join(projectRoot, "supabase/writing_assignments.sql"), "utf8");
  assert.match(sql, /add column if not exists status text not null default 'active'/);
  assert.match(sql, /add column if not exists deleted_at timestamptz null/);
  assert.match(sql, /writing_assignments_status_check[\s\S]*status in \('active', 'withdrawn'\)/);
  assert.match(sql, /where conname = 'writing_assignments_status_check'[\s\S]*conrelid = 'public\.writing_assignments'::regclass/);
  assert.match(sql, /create or replace function public\.update_withdrawn_writing_assignment/);
  assert.match(sql, /QUESTION_LOCKED_AFTER_SUBMISSION/);
  assert.match(sql, /STUDENT_HAS_ATTEMPT/);
  assert.match(sql, /create or replace function public\.enforce_active_writing_assignment_attempt/);
  assert.match(sql, /writing_attempts_require_active_assignment/);
  assert.match(sql, /for key share/);
  assert.match(sql, /assignment\.status = 'active'[\s\S]*assignment\.deleted_at is null/);
  assert.match(sql, /revoke delete on public\.writing_assignments from authenticated/);
  assert.match(sql, /where attempt\.assignment_id = p_assignment_id[\s\S]*attempt\.user_id = assignment_student\.student_id/);
  assert.doesNotMatch(sql, /delete\s+from\s+public\.writing_assignments\s/i);
});

test("withdraw RPC locks the assignment and rejects draft or submitted attempts", () => {
  const sql = fs.readFileSync(path.join(projectRoot, "supabase/writing_assignments.sql"), "utf8");
  const withdrawFunction = sql.match(
    /create or replace function public\.withdraw_writing_assignment[\s\S]*?\n\$\$;/
  )?.[0] ?? "";
  assert.match(withdrawFunction, /for update/);
  const attemptCheck = withdrawFunction.match(
    /if exists \([\s\S]*?from public\.writing_attempts[\s\S]*?\) then/
  )?.[0] ?? "";
  assert.match(attemptCheck, /where assignment_id = p_assignment_id/);
  assert.match(withdrawFunction, /ASSIGNMENT_HAS_ATTEMPT/);
  assert.doesNotMatch(attemptCheck, /status\s*=/);
  assert.match(sql, /grant execute on function public\.withdraw_writing_assignment\(uuid, uuid\) to service_role/);
});

test("assignment attempt trigger locks rows without student UPDATE RLS hiding them", () => {
  const sql = fs.readFileSync(
    path.join(projectRoot, "supabase/writing_assignments.sql"),
    "utf8"
  );
  const triggerFunction = sql.match(
    /create or replace function public\.enforce_active_writing_assignment_attempt\(\)[\s\S]*?(?=drop trigger if exists writing_attempts_require_active_assignment)/
  )?.[0] ?? "";
  assert.match(triggerFunction, /language plpgsql\s+security definer\s+set search_path = public/);
  assert.match(triggerFunction, /for key share/);
  assert.match(triggerFunction, /assignment\.status = 'active'/);
  assert.match(triggerFunction, /assignment\.deleted_at is null/);
  assert.match(triggerFunction, /assignment\.task_type = new\.task_type/);
  assert.match(triggerFunction, /assignment\.question_snapshot ->> 'question_id' = new\.question_id/);
  assert.match(triggerFunction, /assignment_student\.student_id = new\.user_id/);
  assert.match(triggerFunction, /revoke all on function public\.enforce_active_writing_assignment_attempt\(\) from authenticated/);
});

test("teacher assignment lifecycle API soft deletes and enforces withdrawn editing", () => {
  const route = fs.readFileSync(
    path.join(projectRoot, "app/api/teacher/writing/assignments/[assignmentId]/route.ts"),
    "utf8"
  );
  assert.match(route, /action === "withdraw"/);
  assert.match(route, /\.rpc\(\s*"withdraw_writing_assignment"/);
  assert.match(route, /ASSIGNMENT_HAS_ATTEMPT/);
  assert.match(route, /已有学生开始作答，该作业不能撤回/);
  assert.match(route, /action === "reactivate"/);
  assert.match(route, /action === "soft_delete"/);
  assert.match(route, /deleted_at: new Date\(\)\.toISOString\(\)/);
  assert.match(route, /assignment\.status !== "withdrawn"/);
  // A withdrawn edit re-enters the full wizard: the legacy group-less row is
  // prepared exactly like a group and adopted by the shared RPC, while the
  // frozen-question / attempt protections stay in place.
  assert.match(route, /prepareWritingAssignmentGroupEditMutation/);
  assert.match(route, /update_withdrawn_writing_assignment_group/);
  assert.match(route, /p_legacy_assignment_id: params\.assignmentId/);
  assert.match(route, /QUESTION_LOCKED_AFTER_SUBMISSION/);
  assert.match(route, /\.eq\("status", "submitted"\)/);
  assert.doesNotMatch(route, /\.from\("writing_assignments"\)\s*\.delete\(/);

  const listRoute = fs.readFileSync(
    path.join(projectRoot, "app/api/teacher/writing/assignments/route.ts"),
    "utf8"
  );
  assert.match(listRoute, /\.is\("deleted_at", null\)/);
});

test("assignment list and detail hide withdrawal as soon as any attempt exists", () => {
  const listRoute = fs.readFileSync(
    path.join(projectRoot, "app/api/teacher/writing/assignments/route.ts"),
    "utf8"
  );
  const list = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentList.tsx"),
    "utf8"
  );
  const detail = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentDetailView.tsx"),
    "utf8"
  );
  assert.match(listRoute, /assignmentsWithAttempts\.add\(attempt\.assignment_id\)/);
  // Writing items keep the historical attempt set; read-only items (BAS /
  // Reading) derive has_attempts from their own located practice results.
  assert.match(listRoute, /let hasAttempts = assignmentsWithAttempts\.has/);
  assert.match(listRoute, /has_attempts: hasAttempts/);
  assert.match(listRoute, /if \(result\.started\) hasAttempts = true/);
  // The list reads the same rule through the shared action matrix; the detail
  // view keeps its inline active + no-attempts gate.
  assert.match(list, /teacherWritingAssignmentCardActions\(\{\s*\n\s*status: assignment\.status,\s*\n\s*hasAttempts: assignment\.has_attempts/);
  assert.match(detail, /assignment\.status === "active"[\s\S]{0,120}!assignment\.has_attempts/);
  const assignmentLib = fs.readFileSync(
    path.join(projectRoot, "lib/writingAssignments.ts"),
    "utf8"
  );
  assert.match(assignmentLib, /canWithdraw: !input\.hasAttempts/);
  for (const source of [list, detail]) {
    assert.doesNotMatch(source, /withdrawBlockedMessage|不能撤回<\/span>/);
  }
});

test("assignment student rows link latest submissions to the existing review workspace", () => {
  const route = fs.readFileSync(
    path.join(projectRoot, "app/api/teacher/writing/assignments/[assignmentId]/route.ts"),
    "utf8"
  );
  const body = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentDetailBody.tsx"),
    "utf8"
  );
  const workspace = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingReviewWorkspace.tsx"),
    "utf8"
  );
  assert.match(route, /latestSubmissionByStudent/);
  assert.match(route, /isLaterWritingAssignmentSubmission/);
  // The detail reads the same published review summary as the batch route, so
  // its 正确率 / 得分 score can never come from an AI or unpublished draft.
  assert.match(route, /loadWritingReviewSummaries/);
  assert.match(route, /latest_submitted_attempt_id:/);
  assert.match(route, /latest_review_status:/);
  assert.match(route, /published_score:/);
  // Every detail page renders its row action through the one shared body and
  // the one shared item action helper (WE / AD = 批改, everything else = 查看).
  assert.match(body, /teacherAssignmentItemAction/);
  assert.match(body, /href=\{action\.href\}/);
  assert.match(body, /text-sm font-semibold text-student-primary/);
  const reviewAction = body.match(
    /function StudentWritingReviewAction[\s\S]*?(?=\nfunction formatDate)/
  )?.[0] ?? "";
  assert.doesNotMatch(reviewAction, /teacher-button-primary|teacher-button-secondary/);
  const itemActions = fs.readFileSync(
    path.join(projectRoot, "lib/teacherAssignmentItems.ts"),
    "utf8"
  );
  assert.match(itemActions, /teacherWritingReviewWorkspaceHref\/\*|teacherWritingReviewWorkspaceHref\(/);
  assert.match(itemActions, /label: "查看"/);
  assert.match(workspace, /cache\.invalidate\(TEACHER_WRITING_ASSIGNMENTS_CACHE_PREFIX\)/);
});

test("only single-student assignment cards expose the latest review action", () => {
  const route = fs.readFileSync(
    path.join(projectRoot, "app/api/teacher/writing/assignments/route.ts"),
    "utf8"
  );
  const list = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentList.tsx"),
    "utf8"
  );
  assert.match(route, /students\.size === 1/);
  assert.match(route, /single_student_latest_submitted_attempt_id:/);
  assert.match(route, /single_student_latest_review_status:/);
  assert.match(list, /assignment\.assigned_count === 1/);
  assert.match(list, /getWritingAssignmentReviewAction/);
  assert.match(list, /teacherWritingReviewWorkspaceHref\([\s\S]*"\/teacher\/writing\/assignments"/);
  assert.match(list, /reviewAction \? \([\s\S]*className="teacher-button-secondary"/);
  assert.match(list, /aria-label="查看作业详情" className="teacher-button-secondary px-3"/);
});

test("assignment question preview is content-height while detail review actions stay textual", () => {
  const preview = fs.readFileSync(
    path.join(projectRoot, "components/teacher/WritingAssignmentQuestionPreview.tsx"),
    "utf8"
  );
  const globals = fs.readFileSync(path.join(projectRoot, "app/globals.css"), "utf8");
  const body = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentDetailBody.tsx"),
    "utf8"
  );
  assert.match(preview, /writing-assignment-question-preview/);
  assert.match(
    globals,
    /\.writing-assignment-question-preview \.writing-prompt-panel \{\s*height: auto;\s*min-height: 0;\s*overflow: visible;/
  );
  assert.match(
    globals,
    /\.writing-assignment-question-preview \.writing-prompt-panel > \.flex-1 \{\s*flex: none;\s*overflow: visible;/
  );
  const reviewAction = body.match(
    /function StudentWritingReviewAction[\s\S]*?(?=\nfunction formatDate)/
  )?.[0] ?? "";
  assert.match(reviewAction, /text-sm font-semibold text-student-primary/);
  assert.doesNotMatch(reviewAction, /teacher-button-secondary/);
});

test("withdrawn assignment UI reuses the form and exposes lifecycle actions", () => {
  const form = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentForm.tsx"),
    "utf8"
  );
  const list = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentList.tsx"),
    "utf8"
  );
  const detail = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentDetailView.tsx"),
    "utf8"
  );
  const editWrapper = fs.readFileSync(
    path.join(projectRoot, "components/teacher/TeacherWritingAssignmentEditForm.tsx"),
    "utf8"
  );
  const assignmentDomain = fs.readFileSync(
    path.join(projectRoot, "lib/writingAssignments.ts"),
    "utf8"
  );
  assert.match(form, /initialAssignment\?: WritingAssignmentDetail/);
  assert.match(form, /initialCollection\?: WritingAssignmentCollectionDetail/);
  assert.match(form, /initialAssignments: WritingAssignmentDetail\[\]/);
  // 撤回 already guarantees no attempt, so the seeded wizard keeps the full
  // placement power instead of freezing the questions.
  assert.match(form, /保存并重新布置/);
  assert.match(form, /buildWizardSeed/);
  assert.match(editWrapper, /TeacherWritingAssignmentForm initialAssignment=/);
  // The list card and the detail header render the one shared group status
  // badge instead of a local progress mapping.
  assert.match(list, /AssignmentStatusBadge/);
  assert.match(detail, /TeacherWritingAssignmentDetailBody/);
  assert.match(
    fs.readFileSync(
      path.join(projectRoot, "components/teacher/TeacherWritingAssignmentDetailBody.tsx"),
      "utf8"
    ),
    /AssignmentStatusBadge/
  );
  for (const source of [list, detail]) {
    assert.match(source, /编辑作业/);
    assert.match(source, /重新布置/);
    assert.match(source, /删除作业/);
    assert.match(source, /撤回后，学生将不能再通过该作业开始或继续未提交的练习/);
    assert.match(source, /学生已有提交和批改记录不会被删除/);
  }
  assert.match(assignmentDomain, /\? "进行中"/);
  assert.match(assignmentDomain, /\? "已撤回"/);
});

test("deleted or withdrawn assignment snapshots remain readable by review pipelines", () => {
  for (const relativePath of [
    "lib/writingReviewSource.ts",
    "lib/writingServer.ts",
    "app/api/teacher/writing/reviews/route.ts",
    "app/api/writing/reviews/route.ts"
  ]) {
    const source = fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
    assert.match(source, /question_snapshot/);
    assert.doesNotMatch(source, /writing_assignments[\s\S]{0,400}\.is\("deleted_at", null\)/);
    assert.doesNotMatch(source, /writing_assignments[\s\S]{0,400}\.eq\("status", "active"\)/);
  }
});

test("withdrawn assignments block draft loading and saving but not submitted history", () => {
  const route = fs.readFileSync(
    path.join(projectRoot, "app/api/writing/attempts/[attemptId]/route.ts"),
    "utf8"
  );
  assert.match(route, /attemptResult\.data\.status === "draft" && attemptResult\.data\.assignment_id/);
  assert.match(route, /\.eq\("status", "active"\)/);
  assert.match(route, /\.is\("deleted_at", null\)/);
  assert.match(route, /这项作业已撤回，不能继续作答/);
  assert.match(route, /if \(attempt\.status === "submitted"\)[\s\S]*if \(attempt\.assignment_id\)/);
});

test("question search scans raw sources, deduplicates logical items, then pages stable results", () => {
  const source = fs.readFileSync(path.join(projectRoot, "app/api/teacher/writing/assignments/questions/route.ts"), "utf8");
  assert.match(source, /WRITING_TASK_CONFIG\[taskType\]\.questionTable/);
  assert.match(source, /practice_item_sources/);
  assert.match(source, /matchedLogicalWritingItemIds/);
  assert.match(source, /buildLogicalWritingQuestionSearchResults/);
  assert.match(source, /allResults\.slice\(from, from \+ pageSize\)/);
  assert.match(source, /source\.is_canonical/);
  assert.match(source, /export const dynamic = "force-dynamic"/);
  const server = fs.readFileSync(path.join(projectRoot, "lib/writingAssignmentsServer.ts"), "utf8");
  assert.match(server, /"Cache-Control": "no-store"/);
});

test("assignment attempts load their immutable snapshot in the existing review pipeline", () => {
  const source = fs.readFileSync(path.join(projectRoot, "lib/writingReviewSource.ts"), "utf8");
  const fields = source.match(/const WRITING_REVIEW_ATTEMPT_FIELDS =\s*"([^"]+)"/)[1].split(",");
  for (const field of ["attempt_id", "assignment_id", "user_id", "attempt_kind", "original_attempt_id", "correction_source_snapshot", "draft_version"]) {
    assert.ok(fields.includes(field), `review source must load ${field}`);
  }
  assert.match(source, /from\("writing_assignments"\)/);
  assert.match(source, /question_snapshot/);
  const workspace = fs.readFileSync(path.join(projectRoot, "lib/writingReviewWorkspaceServer.ts"), "utf8");
  assert.match(workspace, /attempt\.assignment_id/);
});
