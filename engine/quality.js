/**
 * SMART ACADEMY — Deterministic quality checks.
 * These checks do not certify academic correctness or official alignment.
 */

const norm = value => String(value ?? "").toLocaleLowerCase("ar").replace(/[\s\p{P}\p{S}]+/gu, " ").trim();

export function validateLessonDraft(draft) {
  const issues = [];
  if (!draft || typeof draft !== "object") {
    return { passed: false, issues: ["invalid_draft"] };
  }
  if (!norm(draft.title_ar)) issues.push("missing_title");
  if (draft.published !== false) issues.push("draft_must_not_be_published");
  if (!Array.isArray(draft.blocks) || draft.blocks.length < 3) {
    issues.push("insufficient_lesson_blocks");
  }

  const seen = new Set();
  for (const [index, block] of (draft.blocks ?? []).entries()) {
    const key = norm(block.title_ar || block.body_ar);
    if (!key) issues.push(`empty_block_${index + 1}`);
    else if (seen.has(key)) issues.push(`possible_duplicate_block_${index + 1}`);
    seen.add(key);
    if (block.published !== false) issues.push(`block_${index + 1}_must_remain_draft`);
  }

  return {
    passed: issues.length === 0,
    issues,
    academic_accuracy: "not_verified",
    official_curriculum_alignment: "not_verified"
  };
}
