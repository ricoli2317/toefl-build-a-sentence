const assert = require("node:assert/strict");
const test = require("node:test");

const {
  loadBasGrammarOverview,
  loadBasGrammarCategory
} = require("../lib/adminStatistics/basGrammar.server.ts");

const range = { kind: "all", from: null, to: null, label: "全部时间" };

const categoryRow = {
  category: "A",
  valid_answers: "10",
  correct_answers: "5",
  student_count: "5",
  item_count: "1",
  question_count: "2",
  sampled_item_count: "1",
  sampled_question_count: "2",
  accuracy: "0.5",
  accuracy_rank: "1"
};

const specialtyRows = [{
  specialty_kind: "bas_grammar",
  practice_count: "2",
  session_practice_count: "1",
  legacy_practice_count: "1",
  total_elapsed_seconds: "90"
}];

test("Phase 2 grammar server prefers the read-only RPC when available", async () => {
  const calls = [];
  const db = {
    rpc: async (name) => {
      calls.push(name);
      if (name === "admin_stats_bas_grammar_categories") {
        return { data: [categoryRow], error: null };
      }
      if (name === "admin_stats_specialty_summary") {
        return { data: specialtyRows, error: null };
      }
      return { data: null, error: { code: "PGRST202", message: "unexpected" } };
    }
  };

  const result = await loadBasGrammarOverview(db, range);
  assert.deepEqual(calls.sort(), [
    "admin_stats_bas_grammar_categories",
    "admin_stats_specialty_summary"
  ]);
  assert.equal(result.minStudents, 5);
  assert.equal(result.categories.length, 1);
  assert.equal(result.categories[0].studentCount, 5);
  assert.equal(result.categories[0].rank, 1);
  assert.equal(result.categories[0].validAnswers, 10);
  assert.equal(result.categories[0].accuracy, 0.5);
  assert.equal(result.specialty.practiceCount, 2);
  assert.equal(result.specialty.elapsedSeconds, 90);
});

test("Phase 2 grammar category server maps RPC rows from the RPC", async () => {
  const calls = [];
  const itemRows = [{
    item_id: "i1",
    display_number: "001",
    display_title: null,
    first_seen_date: "2026-01-01",
    is_active: true
  }];
  const sourceRows = [{
    source_id: "s1",
    item_id: "i1",
    source_set_id: "set1",
    is_canonical: true
  }];
  const setRows = [{ set_id: "set1", set_title: "1.1" }];

  function tableQuery(rows) {
    const builder = {
      select: () => builder,
      eq: () => builder,
      range: (from) => Promise.resolve({
        data: from === 0 ? rows : [],
        error: null
      })
    };
    return builder;
  }

  const db = {
    from: (table) => {
      if (table === "practice_items") return tableQuery(itemRows);
      if (table === "practice_item_sources") return tableQuery(sourceRows);
      if (table === "question_sets") return tableQuery(setRows);
      return tableQuery([]);
    },
    rpc: async (name) => {
      calls.push(name);
      if (name === "admin_stats_bas_grammar_categories") {
        return { data: [categoryRow], error: null };
      }
      if (name === "admin_stats_bas_grammar_questions") {
        return {
          data: [{
            item_id: "i1",
            question_identity: "q:01",
            question_order: 1,
            prompt: "Example prompt",
            valid_answers: "10",
            correct_answers: "5",
            student_count: "5",
            accuracy: "0.5",
            accuracy_rank: "1",
            total_count: "1"
          }],
          error: null
        };
      }
      return { data: null, error: { code: "PGRST202", message: "unexpected" } };
    }
  };

  const result = await loadBasGrammarCategory(db, {
    range,
    category: "A",
    page: 1
  });
  assert.deepEqual(calls.sort(), [
    "admin_stats_bas_grammar_categories",
    "admin_stats_bas_grammar_questions"
  ]);
  assert.equal(result.minStudents, 5);
  assert.equal(result.category.studentCount, 5);
  assert.equal(result.total, 1);
  assert.equal(result.hasMore, false);
  assert.equal(result.questions.length, 1);
  assert.equal(result.questions[0].title, "1.1");
  assert.equal(result.questions[0].displayNumber, "001");
  assert.equal(result.questions[0].studentCount, 5);
  assert.equal(result.questions[0].prompt, "Example prompt");
});

test("Phase 2 grammar RPC failure is an error, not a silent fallback", async () => {
  const db = {
    rpc: async (name) => {
      if (name === "admin_stats_specialty_summary") {
        return { data: specialtyRows, error: null };
      }
      return { data: null, error: { code: "PGRST500", message: "rpc unavailable" } };
    }
  };

  await assert.rejects(
    () => loadBasGrammarOverview(db, range),
    /admin_stats_bas_grammar_categories/
  );
});
