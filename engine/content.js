/**
 * SMART ACADEMY — Lesson draft content pipeline.
 * Generated content is always draft content until a human approves it.
 */

const ALLOWED_BLOCK_TYPES = new Set([
  "explanation", "example", "image", "video", "activity", "summary"
]);

const text = value => String(value ?? "").trim();

export function normalizeLessonDraft(input) {
  if (!input || typeof input !== "object") throw new TypeError("Lesson draft is required.");
  const title = text(input.title_ar);
  if (!title) throw new Error("Lesson title is required.");
  if (!Array.isArray(input.blocks) || input.blocks.length === 0) {
    throw new Error("A lesson draft must contain at least one block.");
  }

  const blocks = input.blocks.map((block, index) => {
    const blockType = text(block.block_type);
    if (!ALLOWED_BLOCK_TYPES.has(blockType)) {
      throw new Error(`Unsupported lesson block type: ${blockType}`);
    }
    const body = text(block.body_ar);
    const mediaUrl = text(block.media_url);
    if (!body && !mediaUrl) throw new Error(`Block ${index + 1} is empty.`);
    return {
      block_type: blockType,
      title_ar: text(block.title_ar) || null,
      body_ar: body || null,
      media_url: mediaUrl || null,
      sort_order: Number.isInteger(block.sort_order) ? block.sort_order : index + 1,
      published: false
    };
  });

  return {
    title_ar: title,
    content_ar: text(input.content_ar) || null,
    lesson_type: text(input.lesson_type) || "standard",
    published: false,
    blocks
  };
}

export function createLessonDraft({ lesson, generator, context = {} }) {
  if (typeof generator !== "function") {
    throw new TypeError("A content generator adapter is required.");
  }
  return Promise.resolve(generator({ lesson, context }))
    .then(normalizeLessonDraft)
    .then(draft => ({
      status: "draft",
      requires_human_review: true,
      lesson: draft
    }));
}
