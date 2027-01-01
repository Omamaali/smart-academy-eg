/**
 * SMART ACADEMY — Assessment session lifecycle rules.
 * Persistence must be implemented by a trusted server adapter/RPC.
 */
const STATUSES = new Set(["in_progress", "submitted", "graded"]);

export function validateSessionTransition(currentStatus, nextStatus) {
  if (!STATUSES.has(currentStatus) || !STATUSES.has(nextStatus)) {
    throw new Error("Unknown assessment session status.");
  }
  const allowed = {
    in_progress: new Set(["submitted"]),
    submitted: new Set(["graded"]),
    graded: new Set()
  };
  if (!allowed[currentStatus].has(nextStatus)) {
    throw new Error(`Invalid session transition: ${currentStatus} -> ${nextStatus}`);
  }
  return true;
}

export function validateSessionSubmission({ session, studentUserId, lessonId, answers, questions }) {
  if (!session || session.status !== "in_progress") {
    throw new Error("Only an in-progress session can be submitted.");
  }
  if (session.user_id !== studentUserId || session.lesson_id !== lessonId) {
    throw new Error("Session ownership or lesson mismatch.");
  }
  if (!Array.isArray(answers) || !Array.isArray(questions)) {
    throw new TypeError("answers and questions must be arrays.");
  }
  const questionIds = new Set(questions.map(question => question.id));
  const seen = new Set();
  for (const answer of answers) {
    if (!questionIds.has(answer.question_id)) throw new Error("Answer question is outside this session.");
    if (seen.has(answer.question_id)) throw new Error("Duplicate answer for a question.");
    seen.add(answer.question_id);
    const question = questions.find(item => item.id === answer.question_id);
    const optionIds = new Set((question.options ?? []).map(option => option.id));
    if (answer.selected_option_id != null && !optionIds.has(answer.selected_option_id)) {
      throw new Error("Selected option does not belong to its question.");
    }
  }
  return { accepted_answers: answers.length, unanswered_questions: questions.length - seen.size };
}
