/**
 * SMART ACADEMY — Engine orchestrator foundation.
 * Adapters for AI generation and Supabase persistence are injected.
 * No secrets, credentials, or direct database access belong in this module.
 */

import { buildCurriculumBatch } from "./curriculum.js";
import { createLessonDraft } from "./content.js";
import { validateLessonDraft } from "./quality.js";

export class AcademyOrchestrator {
  constructor({ contentGenerator, repository }) {
    if (typeof contentGenerator !== "function") {
      throw new TypeError("contentGenerator adapter is required.");
    }
    if (!repository || typeof repository.saveLessonDraft !== "function") {
      throw new TypeError("repository.saveLessonDraft adapter is required.");
    }
    this.contentGenerator = contentGenerator;
    this.repository = repository;
  }

  normalizeCurriculum(sourceBatch) {
    return buildCurriculumBatch(sourceBatch);
  }

  async generateLesson(lessonSpec, context = {}) {
    const generated = await createLessonDraft({
      lesson: lessonSpec,
      generator: this.contentGenerator,
      context
    });
    const quality = validateLessonDraft(generated.lesson);
    const record = {
      ...generated,
      quality,
      status: quality.passed ? "draft_ready_for_review" : "draft_needs_revision"
    };

    if (quality.passed) {
      await this.repository.saveLessonDraft(record.lesson);
    }
    return record;
  }

  async runLessonBatch(lessons, context = {}) {
    if (!Array.isArray(lessons)) throw new TypeError("lessons must be an array.");
    const results = [];
    for (const lesson of lessons) {
      try {
        results.push({ ok: true, result: await this.generateLesson(lesson, context) });
      } catch (error) {
        results.push({
          ok: false,
          lesson: lesson?.title_ar ?? null,
          error: error instanceof Error ? error.message : "unknown_error"
        });
      }
    }
    return {
      total: lessons.length,
      succeeded: results.filter(item => item.ok).length,
      failed: results.filter(item => !item.ok).length,
      results
    };
  }
}
