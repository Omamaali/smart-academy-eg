import test from "node:test";
import assert from "node:assert/strict";
import { normalizeQuestionDraft, gradeAnswerSet } from "./assessment.js";

test("normalizes a multiple-choice question as unpublished draft", () => {
  const question = normalizeQuestionDraft({
    question_text: "ما وحدة قياس السرعة؟",
    options: [{ text: "متر/ثانية" }, { text: "كيلوجرام" }],
    correct_option_index: 0
  });
  assert.equal(question.published, false);
  assert.equal(question.options.length, 2);
  assert.equal(question._server_answer_key_index, 0);
});

test("rejects a question with fewer than two options", () => {
  assert.throws(() => normalizeQuestionDraft({
    question_text: "سؤال",
    options: [{ text: "اختيار واحد" }]
  }), /between 2 and 6/);
});

test("grades valid answers without returning answer keys", () => {
  const result = gradeAnswerSet({
    questions: [
      { id: 10, points: 2, options: [{ id: 101 }, { id: 102 }] },
      { id: 11, points: 1, options: [{ id: 201 }, { id: 202 }] }
    ],
    submittedAnswers: [
      { question_id: 10, selected_option_id: 101 },
      { question_id: 11, selected_option_id: 202 }
    ],
    answerKeyByQuestionId: {
      10: { correct_option_id: 101 },
      11: { correct_option_id: 201 }
    }
  });
  assert.deepEqual(result, {
    total_questions: 2,
    correct_answers: 1,
    score: 66.67
  });
  assert.equal("answerKeyByQuestionId" in result, false);
});

test("rejects duplicate answers for one question", () => {
  assert.throws(() => gradeAnswerSet({
    questions: [{ id: 10, options: [{ id: 1 }, { id: 2 }] }],
    submittedAnswers: [
      { question_id: 10, selected_option_id: 1 },
      { question_id: 10, selected_option_id: 2 }
    ],
    answerKeyByQuestionId: { 10: { correct_option_id: 1 } }
  }), /Duplicate answer/);
});

test("rejects an option that belongs to another question", () => {
  assert.throws(() => gradeAnswerSet({
    questions: [{ id: 10, options: [{ id: 1 }, { id: 2 }] }],
    submittedAnswers: [{ question_id: 10, selected_option_id: 999 }],
    answerKeyByQuestionId: { 10: { correct_option_id: 1 } }
  }), /does not belong/);
});
