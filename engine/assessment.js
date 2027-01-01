/**
 * SMART ACADEMY — Assessment engine primitives.
 *
 * SERVER-ONLY MODULE: never import this file into browser code.
 * Answer keys must remain in trusted server execution and must never be
 * returned by public API handlers.
 */

export function normalizeQuestionDraft(question, index = 0) {
  if (!question || typeof question !== "object") throw new TypeError("Question is required.");
  const questionText = String(question.question_text ?? "").trim();
  if (!questionText) throw new Error("Question text is required.");
  if (!Array.isArray(question.options) || question.options.length < 2 || question.options.length > 6) {
    throw new Error("A multiple-choice question must have between 2 and 6 options.");
  }

  const options = question.options.map((option, optionIndex) => {
    const optionText = String(option.option_text ?? option.text ?? "").trim();
    if (!optionText) throw new Error(`Option ${optionIndex + 1} is empty.`);
    return { option_text: optionText, sort_order: optionIndex + 1 };
  });

  const normalized = {
    question_text: questionText,
    question_type: "multiple_choice",
    difficulty: ["easy", "medium", "hard"].includes(question.difficulty) ? question.difficulty : "medium",
    points: Number.isFinite(question.points) && question.points > 0 ? question.points : 1,
    sort_order: Number.isInteger(question.sort_order) ? question.sort_order : index + 1,
    published: false,
    options
  };

  if (question.correct_option_index !== undefined) {
    if (!Number.isInteger(question.correct_option_index) ||
        question.correct_option_index < 0 ||
        question.correct_option_index >= options.length) {
      throw new Error("correct_option_index does not identify an existing option.");
    }
    // Internal server-side draft field. Strip before any public serialization.
    normalized._server_answer_key_index = question.correct_option_index;
  }
  return normalized;
}

export function gradeAnswerSet({ questions, submittedAnswers, answerKeyByQuestionId }) {
  if (!Array.isArray(questions) || !Array.isArray(submittedAnswers)) {
    throw new TypeError("questions and submittedAnswers must be arrays.");
  }
  if (!answerKeyByQuestionId || typeof answerKeyByQuestionId !== "object") {
    throw new TypeError("Trusted answer key map is required.");
  }

  const submitted = new Map();
  for (const answer of submittedAnswers) {
    if (submitted.has(answer.question_id)) throw new Error("Duplicate answer for a question.");
    submitted.set(answer.question_id, answer.selected_option_id);
  }

  let totalPoints = 0;
  let earnedPoints = 0;
  let correctAnswers = 0;
  for (const question of questions) {
    const key = answerKeyByQuestionId[question.id];
    if (!key) throw new Error(`Missing trusted answer key for question ${question.id}.`);
    const selectedOptionId = submitted.get(question.id);
    const validOptionIds = new Set((question.options ?? []).map(option => option.id));
    if (selectedOptionId != null && !validOptionIds.has(selectedOptionId)) {
      throw new Error("Selected option does not belong to its question.");
    }
    totalPoints += Number(question.points ?? 1);
    if (selectedOptionId != null && selectedOptionId === key.correct_option_id) {
      correctAnswers += 1;
      earnedPoints += Number(question.points ?? 1);
    }
  }

  return {
    total_questions: questions.length,
    correct_answers: correctAnswers,
    score: totalPoints === 0 ? 0 : Math.round((earnedPoints / totalPoints) * 10000) / 100,
    // No answer keys or per-question correctness data are returned.
  };
}
