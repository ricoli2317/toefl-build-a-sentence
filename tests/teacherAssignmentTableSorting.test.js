const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  ASSIGNMENT_OVERVIEW_LATEST_PRACTICE_SORT_KEY,
  ASSIGNMENT_OVERVIEW_PROGRESS_SORT_KEY,
  ASSIGNMENT_OVERVIEW_STUDENT_SORT_KEY,
  sortAssignmentOverviewRows
} = require("../lib/assignmentOverview.ts");
const {
  nextTableSortState,
  sortTableRows,
  sortableRatio
} = require("../lib/tableSorting.ts");
const {
  sortWritingAssignmentStudentRows,
  writingAssignmentStudentRowStatus,
  writingAssignmentStudentStatusSortRank
} = require("../lib/writingAssignments.ts");

const projectRoot = path.resolve(__dirname, "..");
const source = (relativePath) =>
  fs.readFileSync(path.join(projectRoot, relativePath), "utf8");

const ALL_ITEM_TYPES = [
  "build_sentence",
  "ctw",
  "rdl",
  "rap",
  "full_set",
  "email",
  "academic_discussion",
  "bas_category",
  "rap_category"
];

function ids(rows) {
  return rows.map((row) => row.assignment.assignment_id);
}

function studentRow(id, originalIndex, options = {}) {
  return {
    assignment: {
      assignment_id: id,
      due_at: options.dueAt ?? null,
      task_type: options.taskType ?? "ctw"
    },
    originalIndex,
    progress: {
      assigned_at: "2026-09-01T00:00:00.000Z",
      completed: options.completed ?? false,
      first_submitted_at: null,
      grade: options.grade ?? null,
      has_attempt: options.hasAttempt ?? false,
      latest_review_status: options.reviewStatus ?? null,
      latest_submitted_attempt_id: options.submittedAttemptId ?? null,
      published_score: options.publishedScore ?? null,
      status: options.status ?? "pending",
      student_email: "student@example.com",
      student_id: "s1",
      student_name: "Student"
    }
  };
}

function overviewRow(id, name, options = {}) {
  const cells = ALL_ITEM_TYPES.map((taskType) => {
    const scoreKind = taskType === "email" || taskType === "academic_discussion";
    return {
      taskType,
      assignedCount: options.cellAssigned ?? 1,
      completedCount: options.cellCompleted ?? 0,
      accuracyPercent: scoreKind ? null : options.accuracy ?? null,
      averageScore: scoreKind ? options.score ?? null : null
    };
  });
  return {
    studentId: id,
    studentName: name,
    latestPracticeAt: options.latestPracticeAt ?? null,
    assignedCount: options.assignedCount ?? 1,
    completedCount: options.completedCount ?? 0,
    completionPercent: options.completionPercent ?? 0,
    cells
  };
}

const overviewColumns = ALL_ITEM_TYPES.map((taskType) => ({
  taskType,
  label: taskType,
  gradeKind: taskType === "email" || taskType === "academic_discussion"
    ? "score"
    : "accuracy"
}));

test("sort state starts ascending per column and toggles only the active column", () => {
  assert.deepEqual(nextTableSortState(null, "item"), {
    direction: "asc",
    key: "item"
  });
  assert.deepEqual(nextTableSortState({ direction: "asc", key: "item" }, "item"), {
    direction: "desc",
    key: "item"
  });
  assert.deepEqual(nextTableSortState({ direction: "desc", key: "item" }, "due"), {
    direction: "asc",
    key: "due"
  });
});

test("sortTableRows is stable and never mutates the source array", () => {
  const rows = [
    { id: "a", value: 1 },
    { id: "b", value: 1 },
    { id: "c", value: 0 }
  ];
  const sorted = sortTableRows(
    rows,
    { direction: "asc", key: "value" },
    (row) => [row.value]
  );
  assert.deepEqual(sorted.map((row) => row.id), ["c", "a", "b"]);
  assert.deepEqual(rows.map((row) => row.id), ["a", "b", "c"]);
});

test("student detail item, due, status and grade columns sort correctly", () => {
  const rows = [
    studentRow("a", 2, { dueAt: null, status: "overdue" }),
    studentRow("b", 0, { dueAt: "2026-11-20T10:00:00.000Z", status: "pending" }),
    studentRow("c", 1, { dueAt: "2026-11-18T10:00:00.000Z", hasAttempt: true }),
    studentRow("d", 3, { dueAt: "not-a-date", grade: { correct: 0, total: 10 } })
  ];

  assert.deepEqual(
    ids(sortWritingAssignmentStudentRows(rows, { direction: "asc", key: "item" })),
    ["b", "c", "a", "d"],
    "题目 sorts by the original 第 N 篇 number, not the title"
  );
  assert.deepEqual(
    ids(sortWritingAssignmentStudentRows(rows, { direction: "desc", key: "item" })),
    ["d", "a", "c", "b"]
  );

  assert.deepEqual(
    ids(sortWritingAssignmentStudentRows(rows, { direction: "asc", key: "due" })),
    ["c", "b", "a", "d"],
    "deadline sorts by real timestamp; missing/invalid values stay last"
  );
  assert.deepEqual(
    ids(sortWritingAssignmentStudentRows(rows, { direction: "desc", key: "due" })),
    ["b", "c", "a", "d"]
  );

  const statusRows = [
    studentRow("overdue", 0, { status: "overdue" }),
    studentRow("pending", 1, { status: "pending" }),
    studentRow("in-progress", 2, { hasAttempt: true }),
    studentRow("submitted", 3, {
      status: "late_completed",
      submittedAttemptId: "attempt-submitted",
      taskType: "email"
    }),
    studentRow("completed", 4, {
      status: "late_completed",
      submittedAttemptId: "attempt-completed",
      reviewStatus: "published",
      taskType: "email"
    })
  ];
  assert.deepEqual(
    ids(sortWritingAssignmentStudentRows(statusRows, { direction: "asc", key: "status" })),
    ["overdue", "pending", "in-progress", "submitted", "completed"]
  );
  assert.deepEqual(
    ids(sortWritingAssignmentStudentRows(statusRows, { direction: "desc", key: "status" })),
    ["completed", "submitted", "in-progress", "pending", "overdue"]
  );
  assert.deepEqual(
    statusRows.map((row) => writingAssignmentStudentStatusSortRank(row.progress)),
    [0, 1, 2, 3, 4]
  );
  assert.deepEqual(
    statusRows.map((row) => writingAssignmentStudentRowStatus(row.progress)),
    ["overdue", "pending", "in_progress", "submitted", "completed"]
  );

  const gradeRows = [
    studentRow("ctw-zero", 0, { grade: { correct: 0, total: 10 } }),
    studentRow("we-zero", 1, { publishedScore: 0, taskType: "email" }),
    studentRow("ctw-half", 2, { grade: { correct: 5, total: 10 } }),
    studentRow("missing", 3),
    studentRow("pending", 4, {
      submittedAttemptId: "attempt-pending",
      taskType: "email"
    })
  ];
  assert.deepEqual(
    ids(sortWritingAssignmentStudentRows(gradeRows, { direction: "asc", key: "grade" })),
    ["ctw-zero", "we-zero", "ctw-half", "missing", "pending"],
    "0% and 0/5 are valid; missing and pending stay last"
  );
  assert.deepEqual(
    ids(sortWritingAssignmentStudentRows(gradeRows, { direction: "desc", key: "grade" })),
    ["ctw-half", "ctw-zero", "we-zero", "missing", "pending"]
  );
});

test("overview student names use pinyin order and latest practice uses real timestamps", () => {
  const rows = [
    overviewRow("zhang", "张三", { latestPracticeAt: null }),
    overviewRow("li", "李四", { latestPracticeAt: "2026-11-20T10:00:00.000Z" }),
    overviewRow("wang", "王五", { latestPracticeAt: "2026-11-18T10:00:00.000Z" }),
    overviewRow("chen", "陈七", { latestPracticeAt: "not-a-date" }),
    overviewRow("zhao", "赵六", { latestPracticeAt: "2026-11-22T10:00:00.000Z" })
  ];
  assert.deepEqual(
    sortAssignmentOverviewRows(
      { columns: overviewColumns, rows },
      { direction: "asc", key: ASSIGNMENT_OVERVIEW_STUDENT_SORT_KEY }
    ).map((row) => row.studentName),
    ["陈七", "李四", "王五", "张三", "赵六"]
  );
  assert.deepEqual(
    sortAssignmentOverviewRows(
      { columns: overviewColumns, rows },
      { direction: "desc", key: ASSIGNMENT_OVERVIEW_STUDENT_SORT_KEY }
    ).map((row) => row.studentName),
    ["赵六", "张三", "王五", "李四", "陈七"]
  );
  assert.deepEqual(
    sortAssignmentOverviewRows(
      { columns: overviewColumns, rows },
      { direction: "asc", key: ASSIGNMENT_OVERVIEW_LATEST_PRACTICE_SORT_KEY }
    ).map((row) => row.studentId),
    ["wang", "li", "zhao", "zhang", "chen"],
    "missing and invalid practice time stay last in original order"
  );
  assert.deepEqual(
    sortAssignmentOverviewRows(
      { columns: overviewColumns, rows },
      { direction: "desc", key: ASSIGNMENT_OVERVIEW_LATEST_PRACTICE_SORT_KEY }
    ).map((row) => row.studentId),
    ["zhao", "li", "wang", "zhang", "chen"]
  );
});

test("overview progress uses the exact completed ratio, not the rounded percent", () => {
  const rows = [
    overviewRow("one-of-three", "One", {
      assignedCount: 3,
      completedCount: 1,
      completionPercent: 33
    }),
    overviewRow("thirty-three", "Thirty Three", {
      assignedCount: 100,
      completedCount: 33,
      completionPercent: 33
    }),
    overviewRow("zero", "Zero", {
      assignedCount: 10,
      completedCount: 0,
      completionPercent: 0
    }),
    overviewRow("none", "No Items", {
      assignedCount: 0,
      completedCount: 0,
      completionPercent: 0
    })
  ];
  assert.equal(sortableRatio(1, 3), 1 / 3);
  assert.equal(sortableRatio(33, 100), 0.33);
  assert.equal(sortableRatio(0, 10), 0);
  assert.equal(sortableRatio(0, 0), null);
  assert.deepEqual(
    sortAssignmentOverviewRows(
      { columns: overviewColumns, rows },
      { direction: "asc", key: ASSIGNMENT_OVERVIEW_PROGRESS_SORT_KEY }
    ).map((row) => row.studentId),
    ["zero", "thirty-three", "one-of-three", "none"]
  );
  assert.deepEqual(
    sortAssignmentOverviewRows(
      { columns: overviewColumns, rows },
      { direction: "desc", key: ASSIGNMENT_OVERVIEW_PROGRESS_SORT_KEY }
    ).map((row) => row.studentId),
    ["one-of-three", "thirty-three", "zero", "none"]
  );
});

test("every dynamic type column sorts accuracy or score, then completion, with no-grade rows last", () => {
  const rows = [
    overviewRow("secondary-low", "Secondary Low", {
      accuracy: 80,
      score: 4,
      cellAssigned: 2,
      cellCompleted: 1
    }),
    overviewRow("secondary-high", "Secondary High", {
      accuracy: 80,
      score: 4,
      cellAssigned: 2,
      cellCompleted: 2
    }),
    overviewRow("zero", "Zero", {
      accuracy: 0,
      score: 0,
      cellAssigned: 1,
      cellCompleted: 1
    }),
    overviewRow("missing", "Missing", {
      accuracy: null,
      score: null,
      cellAssigned: 1,
      cellCompleted: 0
    })
  ];

  for (const column of overviewColumns) {
    assert.deepEqual(
      sortAssignmentOverviewRows(
        { columns: overviewColumns, rows },
        { direction: "asc", key: column.taskType }
      ).map((row) => row.studentId),
      ["zero", "secondary-low", "secondary-high", "missing"],
      `${column.taskType} ascending uses primary then completion`
    );
    assert.deepEqual(
      sortAssignmentOverviewRows(
        { columns: overviewColumns, rows },
        { direction: "desc", key: column.taskType }
      ).map((row) => row.studentId),
      ["secondary-high", "secondary-low", "zero", "missing"],
      `${column.taskType} descending keeps missing last`
    );
  }
});

test("the overview summary row stays outside sorting and the two student tables sort independently", () => {
  const overviewTable = source("components/teacher/TeacherAssignmentOverviewTable.tsx");
  const detailBody = source("components/teacher/TeacherWritingAssignmentDetailBody.tsx");
  const header = source("components/teacher/SortableTableHeader.tsx");
  const summaryIndex = overviewTable.indexOf("{overview.summary ?");
  const sortedRowsIndex = overviewTable.indexOf("{rows.map");
  assert.ok(sortedRowsIndex >= 0, "overview renders sorted rows");
  assert.ok(summaryIndex > sortedRowsIndex, "全班汇总 is rendered after every sorted row");
  assert.match(
    detailBody,
    /function StudentAssignmentCompletionCard[\s\S]*?useState<TableSortState>\(null\)/,
    "each student card owns its own sort state"
  );
  assert.match(detailBody, /sortWritingAssignmentStudentRows\(indexedRows, sort\)/);
  assert.match(overviewTable, /sortAssignmentOverviewRows\(overview, sort\)/);
  assert.match(overviewTable, /<SortableTableHeader/);
  assert.match(detailBody, /<SortableTableHeader/);
  assert.match(header, /aria-sort=/);
  assert.match(header, /ArrowUpDown/);
  assert.match(header, /size=\{13\}/);
  for (const [label, file] of [
    ["detail body", detailBody],
    ["overview table", overviewTable],
    ["sort header", header]
  ]) {
    assert.doesNotMatch(file, /fetch\(|teacherApiFetch|cache\.invalidate|publishCacheInvalidation/, label);
  }
});
