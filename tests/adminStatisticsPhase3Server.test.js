const assert = require("node:assert/strict");
const test = require("node:test");

const {
  loadBasSetDetail,
  loadBasQuestionDetail,
  loadBasErrorAnswers,
  loadBasErrorAnswerStudents
} = require("../lib/adminStatistics/basSet.server.ts");

const range = { kind: "all", from: null, to: null, label: "全部时间" };
const ITEM = "item-1";

const itemRow = {
  item_id: ITEM,
  task_type: "build_sentence",
  display_number: "121",
  display_title: null,
  first_seen_date: "2026-08-26"
};
const sourceRows = [{
  source_id: "source-1",
  item_id: ITEM,
  task_type: "build_sentence",
  source_set_id: "set-1",
  is_canonical: true
}];
const mappingRows = [
  { source_id: "source-1", source_question_id: "q1", logical_question_order: 1 },
  { source_id: "source-1", source_question_id: "q2", logical_question_order: 2 }
];
const questionRows = [
  {
    question_id: "q1",
    set_id: "set-1",
    set_title: "8.26 - 2",
    question_order: 1,
    prompt: "The housing office announced a renovation.",
    sentence_template: "______ ______ temporary ______?",
    options_text: "[\"when\",\"will\",\"they\",\"assign\"]",
    correct_order_text: "[\"when\",\"will\",\"they\",\"assign\"]",
    distractors_text: "[\"assigning\"]",
    final_sentence: "When will they assign temporary rooms?",
    grammar_tags_text: "简单句－疑问句"
  },
  {
    question_id: "q2",
    set_id: "set-1",
    set_title: "8.26 - 2",
    question_order: 2,
    prompt: "Second prompt.",
    sentence_template: "______ ______.",
    options_text: "[\"alpha\",\"beta\"]",
    correct_order_text: "[\"alpha\",\"beta\"]",
    distractors_text: null,
    final_sentence: "Alpha beta.",
    grammar_tags_text: null
  }
];

function tableQuery(table, rows) {
  let filtered = [...rows];
  const builder = {
    select: () => builder,
    eq: (column, value) => {
      filtered = filtered.filter((row) => String(row[column]) === String(value));
      return builder;
    },
    in: (column, values) => {
      const allowed = new Set(values.map(String));
      filtered = filtered.filter((row) => allowed.has(String(row[column])));
      return builder;
    },
    order: (column, options = {}) => {
      const direction = options.ascending === false ? -1 : 1;
      filtered = [...filtered].sort((left, right) =>
        String(left[column]).localeCompare(String(right[column])) * direction
      );
      return builder;
    },
    maybeSingle: () => Promise.resolve({ data: filtered[0] ?? null, error: null }),
    then: (resolve, reject) =>
      Promise.resolve({ data: filtered, error: null }).then(resolve, reject)
  };
  return builder;
}

function createDb(responses) {
  const calls = [];
  return {
    calls,
    db: {
      from(table) {
        const rows = {
          practice_items: [itemRow],
          practice_item_sources: sourceRows,
          practice_item_question_map: mappingRows,
          questions: questionRows
        }[table] ?? [];
        return tableQuery(table, rows);
      },
      async rpc(name, args) {
        calls.push({ name, args });
        const response = responses[name];
        if (response === undefined) {
          return { data: null, error: { code: "PGRST202", message: `missing ${name}` } };
        }
        return typeof response === "function" ? response(args) : response;
      }
    }
  };
}

const baseResponses = {
  admin_stats_group_activity: {
    data: [{
      item_id: ITEM,
      practice_type: "build_sentence",
      group_attempt_count: "8",
      participant_count: "6",
      first_sample_students: "6",
      first_valid_students: "5",
      first_accuracy: "0.6",
      accuracy_rank: "2",
      total_count: "1"
    }],
    error: null
  },
  admin_stats_question_performance: {
    data: [{
      item_id: ITEM,
      practice_type: "build_sentence",
      question_identity: "q:01",
      point_identity: "q:01",
      question_order: 1,
      point_order: 1,
      answer_rows: "5",
      valid_answers: "5",
      correct_answers: "3",
      student_count: "5",
      unanswered_answers: "1",
      ungraded_answers: "0",
      accuracy: "0.6",
      sample_scope: "first"
    }],
    error: null
  },
  admin_stats_bas_set_first_elapsed: {
    data: [{
      first_timed_students: "4",
      first_elapsed_seconds: "500",
      first_average_elapsed_seconds: "125"
    }],
    error: null
  }
};

test("Phase 3 set detail merges only the current logical item", async () => {
  const { calls, db } = createDb(baseResponses);
  const result = await loadBasSetDetail(db, { range, itemId: ITEM });

  assert.equal(result.set.title, "8.26 - 2");
  assert.equal(result.set.displayNumber, "121");
  assert.equal(result.overview.participantCount, 6);
  assert.equal(result.overview.practiceCount, 8);
  assert.equal(result.overview.firstValidStudents, 5);
  assert.equal(result.overview.firstAccuracy, 0.6);
  assert.equal(result.overview.firstAverageElapsedSeconds, 125);
  assert.equal(result.overview.firstTimedStudents, 4);

  assert.equal(result.questions.length, 2);
  const first = result.questions[0];
  assert.equal(first.questionIdentity, "q:01");
  assert.equal(first.prompt, "The housing office announced a renovation.");
  assert.equal(first.correctSentence, "When will they assign temporary rooms?");
  assert.equal(first.validAnswers, 5);
  assert.equal(first.correctAnswers, 3);
  assert.equal(first.wrongAnswers, 2);
  assert.equal(first.missingAnswers, 1);
  assert.equal(first.sampleState, "scored");

  const second = result.questions[1];
  assert.equal(second.questionIdentity, "q:02");
  assert.equal(second.sampleState, "missing-answers");
  assert.equal(second.missingAnswers, 6);
  assert.equal(second.accuracy, null);

  const questionCall = calls.find(
    (call) => call.name === "admin_stats_question_performance"
  );
  assert.deepEqual(questionCall.args.p_item_ids, [ITEM]);
  assert.equal(questionCall.args.p_selection, "first");
  assert.equal(questionCall.args.p_include_specialty, false);
  const elapsedCall = calls.find(
    (call) => call.name === "admin_stats_bas_set_first_elapsed"
  );
  assert.equal(elapsedCall.args.p_item_id, ITEM);
});

test("Phase 3 question detail keeps set and grammar contexts separate", async () => {
  const setDb = createDb(baseResponses);
  const setResult = await loadBasQuestionDetail(setDb.db, {
    range,
    itemId: ITEM,
    questionIdentity: "q:01",
    context: "set"
  });
  assert.equal(setResult.context, "set");
  assert.equal(setResult.category, null);
  assert.equal(setResult.question.options.length, 4);
  assert.deepEqual(setResult.question.distractors, ["assigning"]);
  assert.deepEqual(setResult.question.grammarTags, ["简单句－疑问句"]);
  assert.equal(setResult.stats.context, "set");
  assert.equal(setResult.stats.validAnswers, 5);
  assert.equal(setResult.stats.missingAnswers, 1);
  assert.equal(setResult.stats.rank, null);

  const grammarResponses = {
    ...baseResponses,
    admin_stats_bas_grammar_question_detail: {
      data: [{
        item_id: ITEM,
        question_identity: "q:01",
        question_order: 1,
        prompt: "prompt from rpc",
        valid_answers: "9",
        correct_answers: "4",
        student_count: "7",
        accuracy: "0.444444",
        accuracy_rank: "1",
        answer_rows: "11",
        unanswered_answers: "1",
        ungraded_answers: "1"
      }],
      error: null
    }
  };
  const grammarDb = createDb(grammarResponses);
  const grammarResult = await loadBasQuestionDetail(grammarDb.db, {
    range,
    itemId: ITEM,
    questionIdentity: "q:01",
    context: "grammar",
    category: "简单句－疑问句"
  });
  assert.equal(grammarResult.context, "grammar");
  assert.equal(grammarResult.category, "简单句－疑问句");
  assert.equal(grammarResult.stats.context, "grammar");
  assert.equal(grammarResult.stats.validAnswers, 9);
  assert.equal(grammarResult.stats.correctAnswers, 4);
  assert.equal(grammarResult.stats.studentCount, 7);
  assert.equal(grammarResult.stats.accuracy, 0.444444);
  assert.equal(grammarResult.stats.rank, 1);
  assert.equal(grammarResult.stats.answerRows, 11);
  assert.equal(grammarResult.stats.unansweredAnswers, 1);
  assert.equal(grammarResult.stats.ungradedAnswers, 1);
  assert.equal(grammarResult.stats.missingAnswers, 0);
  assert.equal(grammarResult.stats.minStudents, 5);
});

test("Phase 3 error answers are server-paged with an explicit denominator", async () => {
  const { calls, db } = createDb({
    admin_stats_bas_error_answers: {
      data: [{
        answer_group_key: "wrong alpha",
        raw_answer: "[\"wrong\",\"alpha\"]",
        raw_variant_count: "2",
        answer_count: "3",
        student_count: "2",
        participant_count: "5",
        total_count: "12"
      }],
      error: null
    },
    admin_stats_bas_error_answer_students: {
      data: [{
        student_id: "student-1",
        display_name: "张三",
        account: "s1@example.com",
        submit_count: "2",
        total_count: "2"
      }],
      error: null
    }
  });

  const errors = await loadBasErrorAnswers(db, {
    range,
    itemId: ITEM,
    questionIdentity: "q:01",
    selection: "all",
    page: 1
  });
  assert.equal(errors.total, 12);
  assert.equal(errors.hasMore, true);
  assert.equal(errors.participantCount, 5);
  assert.equal(errors.groups.length, 1);
  assert.equal(errors.groups[0].answerGroupKey, "wrong alpha");
  assert.equal(errors.groups[0].studentCount, 2);

  const errorCall = calls.find(
    (call) => call.name === "admin_stats_bas_error_answers"
  );
  assert.equal(errorCall.args.p_item_id, ITEM);
  assert.equal(errorCall.args.p_question_identity, "q:01");
  assert.equal(errorCall.args.p_selection, "all");
  assert.equal(errorCall.args.p_page_size, 10);

  const students = await loadBasErrorAnswerStudents(db, {
    range,
    itemId: ITEM,
    questionIdentity: "q:01",
    answerGroupKey: "wrong alpha",
    selection: "all",
    page: 1
  });
  assert.equal(students.total, 2);
  assert.equal(students.hasMore, false);
  assert.equal(students.students.length, 1);
  assert.equal(students.students[0].displayName, "张三");
  assert.equal(students.students[0].submitCount, 2);
});

test("Phase 3 RPC failure is an error, not a silent fallback", async () => {
  const { db } = createDb({
    ...baseResponses,
    admin_stats_bas_error_answers: {
      data: null,
      error: { code: "PGRST500", message: "rpc unavailable" }
    }
  });
  await assert.rejects(
    () => loadBasErrorAnswers(db, {
      range,
      itemId: ITEM,
      questionIdentity: "q:01",
      selection: "first",
      page: 1
    }),
    /admin_stats_bas_error_answers/
  );
});

test("Phase 3 navigation helpers preserve range, search, pages and context", async () => {
  const {
    basSetStatisticsHref,
    basQuestionStatisticsHref,
    basStatisticsHomeHref
  } = require("../lib/adminStatistics/routes.ts");
  const customRange = {
    kind: "custom",
    from: "2026-01-01",
    to: "2026-01-31"
  };
  assert.equal(
    basSetStatisticsHref("item id", {
      range: customRange,
      home: { search: "housing", pages: 3 }
    }),
    "/teacher/sets/item%20id/statistics?range=custom&from=2026-01-01&to=2026-01-31&back=home&search=housing&pages=3"
  );
  assert.equal(
    basQuestionStatisticsHref("item id", "q:01", {
      context: "grammar",
      category: "简单句－疑问句",
      range: { kind: "30d" }
    }),
    "/teacher/sets/item%20id/statistics/questions/q%3A01?range=30d&context=grammar&category=%E7%AE%80%E5%8D%95%E5%8F%A5%EF%BC%8D%E7%96%91%E9%97%AE%E5%8F%A5"
  );
  assert.equal(
    basStatisticsHomeHref({ range: { kind: "7d" }, search: "housing", pages: 2 }),
    "/teacher/sets?range=7d&search=housing&pages=2"
  );

  const { parseBasQuestionContext, parseStatisticsPageSize } = require(
    "../lib/adminStatistics/query.ts"
  );
  assert.equal(parseBasQuestionContext("set"), "set");
  assert.equal(parseBasQuestionContext("grammar"), "grammar");
  assert.equal(parseBasQuestionContext(null), null);
  assert.equal(parseBasQuestionContext("guess"), null);
  assert.equal(parseStatisticsPageSize("60", 10, 200), 60);
  assert.equal(parseStatisticsPageSize("500", 10, 200), 200);
  assert.equal(parseStatisticsPageSize("nope", 10, 200), 10);
});
