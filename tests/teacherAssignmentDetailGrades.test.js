const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const { createMockSupabase } = require("./fixtures/mockSupabase.js");

const root = path.resolve(__dirname, "..");
const routePath = path.join(
  root,
  "app/api/teacher/writing/assignments/[assignmentId]/route.ts"
);
const routeCode = ts.transpileModule(fs.readFileSync(routePath, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText;

function assignment(taskType, questionId = `${taskType}-question`) {
  return {
    assignment_id: "a1",
    created_at: "2026-11-10T00:00:00Z",
    deleted_at: null,
    due_at: null,
    group_id: null,
    group_position: null,
    question_id: questionId,
    question_snapshot: {
      question_id: questionId,
      set_id: `${taskType}-set`,
      set_title: `${taskType} title`,
      year_month: "202611"
    },
    question_source: "custom",
    status: "active",
    task_type: taskType,
    teacher_id: "teacher-1",
    updated_at: "2026-11-10T00:00:00Z"
  };
}

function attempt(id, taskType, submittedAt = "2026-11-15T10:00:00Z") {
  return {
    assignment_id: "a1",
    attempt_id: id,
    attempt_kind: "original",
    status: "submitted",
    submitted_at: submittedAt,
    user_id: "s1"
  };
}

function review(attemptId, status, officialScore) {
  return {
    attempt_id: attemptId,
    official_score: officialScore,
    published_at: status === "published" ? "2026-11-20T10:00:00Z" : null,
    status
  };
}

async function loadDetail(input) {
  const tables = {
    profiles: [{ email: "s1@example.com", full_name: null, id: "s1" }],
    writing_assignment_students: [{
      assigned_at: "2026-11-10T00:00:00Z",
      assignment_id: "a1",
      sort_order: 0,
      student_id: "s1"
    }],
    writing_assignments: [input.assignment],
    writing_attempts: input.attempts ?? [],
    writing_reviews: input.reviews ?? []
  };
  const db = createMockSupabase(tables);
  const stubs = {
    "@/lib/assignmentCatalog.server": {
      resolveAssignmentCatalogItemIds: async () => new Map()
    },
    "@/lib/assignmentResults.server": {
      assignmentStudentResult: (map, assignmentId, studentId) =>
        map.get(`${assignmentId}:${studentId}`) ?? {
          available_result: null,
          started: false
        },
      assignmentStudentResultKey: (assignmentId, studentId) =>
        `${assignmentId}:${studentId}`,
      loadAssignmentStudentResults: async (lookup) => {
        const results = new Map();
        input.applyResults?.(results, lookup);
        return results;
      }
    },
    "@/lib/historicalPracticeDisplay": {
      loadWritingAssignmentDisplayNames: async () => new Map()
    },
    "@/lib/teacherClasses.server": {
      loadWritingAssignmentClassRefs: async () => new Map()
    },
    "@/lib/writingAssignmentsGroupTitles.server": {
      loadWritingAssignmentGroupTitles: async () => new Map()
    },
    "@/lib/writingAssignmentsServer": {
      chunkValues: (values) => values.length ? [values] : [],
      prepareWritingAssignmentGroupEditMutation: () => {
        throw new Error("not used");
      },
      requireWritingAssignmentTeacher: async () => ({ supabase: db, teacherId: "teacher-1" }),
      writingAssignmentClassErrorMessage: () => "",
      writingAssignmentJson: (body, init) => Response.json(body, init)
    }
  };
  const loaded = new Module(routePath, module);
  loaded.filename = routePath;
  loaded.paths = Module._nodeModulePaths(root);
  loaded.require = (name) => {
    if (Object.hasOwn(stubs, name)) return stubs[name];
    return require(name.startsWith("@/") ? path.join(root, `${name.slice(2)}.ts`) : name);
  };
  loaded._compile(routeCode, routePath);
  const response = await loaded.exports.GET(
    new Request("https://tps.test/api/teacher/writing/assignments/a1"),
    { params: { assignmentId: "a1" } }
  );
  assert.equal(response.status, 200);
  return (await response.json()).assignment;
}

test("one-to-one WE detail exposes only the published final score", async () => {
  const detail = await loadDetail({
    assignment: assignment("email"),
    attempts: [attempt("e1", "email")],
    reviews: [review("e1", "published", 3)]
  });
  assert.equal(detail.students.length, 1);
  assert.equal(detail.students[0].published_score, 3);
  assert.equal(detail.students[0].grade, null);
  assert.equal(detail.students[0].latest_review_status, "published");
});

test("a submitted WE without a published score stays null for 待评分", async () => {
  const detail = await loadDetail({
    assignment: assignment("academic_discussion"),
    attempts: [attempt("d1", "academic_discussion")],
    reviews: [review("d1", "reviewing", null)]
  });
  assert.equal(detail.students[0].latest_submitted_attempt_id, "d1");
  assert.equal(detail.students[0].published_score, null);
});

test("one-to-one read-only detail returns the same result grading as the batch locator", async () => {
  const detail = await loadDetail({
    assignment: assignment("ctw"),
    applyResults: (results, lookup) => {
      lookup.grades?.set("a1:s1", { correct: 8, total: 10 });
      results.set("a1:s1", {
        available_result: {
          completed_at: "2026-11-18T10:00:00Z",
          id: "reading-attempt-1",
          kind: "reading_attempt"
        },
        started: true
      });
    }
  });
  assert.deepEqual(detail.students[0].grade, { correct: 8, total: 10 });
  assert.equal(detail.students[0].published_score, null);
  assert.equal(detail.students[0].completed, true);
});

test("one-to-one Full Set detail merges the separate Full Set grade sink", async () => {
  const detail = await loadDetail({
    assignment: assignment("full_set"),
    applyResults: (results, lookup) => {
      lookup.fullSetGrades?.set("a1:s1", { correct: 40, total: 50 });
      results.set("a1:s1", {
        available_result: {
          completed_at: "2026-11-18T10:00:00Z",
          id: "full-set-attempt-1",
          kind: "reading_full_set"
        },
        started: true
      });
    }
  });
  assert.deepEqual(detail.students[0].grade, { correct: 40, total: 50 });
  assert.equal(detail.students[0].completed, true);
});

test("one-to-one read-only detail with no valid grading stays null instead of 0%", async () => {
  const detail = await loadDetail({
    assignment: assignment("rdl"),
    applyResults: (results) => {
      results.set("a1:s1", {
        available_result: {
          completed_at: "2026-11-18T10:00:00Z",
          id: "historical-reading-attempt",
          kind: "reading_attempt"
        },
        started: true
      });
    }
  });
  assert.equal(detail.students[0].grade, null);
  assert.equal(detail.students[0].completed, true);
});
