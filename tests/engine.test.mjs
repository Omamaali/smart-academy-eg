import test from "node:test";
import assert from "node:assert/strict";
import { buildCurriculumBatch } from "../engine/curriculum.js";
import { normalizeLessonDraft } from "../engine/content.js";
import { validateLessonDraft } from "../engine/quality.js";
import { normalizeQuestionDraft, gradeAnswerSet } from "../engine/assessment.js";

test("curriculum batches preserve source and default ordering", () => {
  const batch = buildCurriculumBatch({
    gradeCode: "bac_2",
    subjectCode: "physics",
    units: [{ title_ar: "الميكانيكا", lessons: [{ title_ar: "الحركة" }] }]
  });
  assert.equal(batch.units[0].sort_order, 1);
  assert.equal(batch.units[0].lessons[0].sort_order, 1);
  assert.equal(batch.units[0].verification_status, "needs_review");
});

test("lesson drafts remain unpublished and use allowed block types", () => {
  const draft = normalizeLessonDraft({
    title_ar: "درس تجريبي",
    blocks: [
      { block_type: "explanation", body_ar: "مقدمة وشرح" },
      { block_type: "example", body_ar: "مثال محلول" },
      { block_type: "activity", body_ar: "نشاط" }
    ]
  });
  assert.equal(draft.published, false);
  assert.ok(draft.blocks.every(block => block.published === false));
  assert.equal(validateLessonDraft(draft).passed, true);
});

test("lesson draft rejects unsupported block types", () => {
  assert.throws(() => normalizeLessonDraft({
    title_ar: "درس",
    blocks: [{ block_type: "challenge", body_ar: "تحدي" }]
  }), /Unsupported lesson block type/);
});

test("question draft validates options and stays unpublished", () => {
  const question = normalizeQuestionDraft({
    question_text: "ما وحدة قياس السرعة؟",
    options: [{ text: "متر/ثانية" }, { text: "كجم" }],
    correct_option_index: 0
  });
  assert.equal(question.published, false);
  assert.equal(question._server_answer_key_index, 0);
});

test("grading rejects an option belonging to another question", () => {
  assert.throws(() => gradeAnswerSet({
    questions: [{ id: 1, points: 1, options: [{ id: 10 }] }],
    submittedAnswers: [{ question_id: 1, selected_option_id: 99 }],
    answerKeyByQuestionId: { 1: { correct_option_id: 10 } }
  }), /does not belong/);
});

test("grading computes score without exposing answer keys", () => {
  const result = gradeAnswerSet({
    questions: [
      { id: 1, points: 1, options: [{ id: 10 }, { id: 11 }] },
      { id: 2, points: 2, options: [{ id: 20 }, { id: 21 }] }
    ],
    submittedAnswers: [
      { question_id: 1, selected_option_id: 10 },
      { question_id: 2, selected_option_id: 20 }
    ],
    answerKeyByQuestionId: {
      1: { correct_option_id: 10 },
      2: { correct_option_id: 21 }
    }
  });
  assert.equal(result.total_questions, 2);
  assert.equal(result.correct_answers, 1);
  assert.equal(result.score, 33.33);
  assert.equal("answerKeyByQuestionId" in result, false);
});

import { validateSessionTransition, validateSessionSubmission } from "../engine/sessions.js";

test("session lifecycle only moves forward", () => {
  assert.equal(validateSessionTransition("in_progress", "submitted"), true);
  assert.throws(() => validateSessionTransition("graded", "in_progress"), /Invalid session transition/);
});

test("session submission checks ownership and option-question membership", () => {
  const session = { user_id: "student-1", lesson_id: 58, status: "in_progress" };
  const questions = [{ id: 4, options: [{ id: 40 }, { id: 41 }] }];
  assert.deepEqual(
    validateSessionSubmission({
      session, studentUserId: "student-1", lessonId: 58,
      answers: [{ question_id: 4, selected_option_id: 41 }], questions
    }),
    { accepted_answers: 1, unanswered_questions: 0 }
  );
  assert.throws(() => validateSessionSubmission({
    session, studentUserId: "student-2", lessonId: 58, answers: [], questions
  }), /ownership/);
});
