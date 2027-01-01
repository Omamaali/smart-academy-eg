/**
 * SMART ACADEMY — Curriculum ingestion primitives.
 * This module normalizes source-derived curriculum structures only.
 * It does not invent official curriculum facts.
 */

export function normalizeText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

export function normalizeCurriculumItem(item, kind = "lesson") {
  if (!item || typeof item !== "object") {
    throw new TypeError("Curriculum item must be an object.");
  }

  const title = normalizeText(item.title_ar ?? item.title);
  if (!title) throw new Error("Curriculum item title is required.");

  const sortOrder = Number(item.sort_order ?? item.sortOrder ?? 0);
  if (!Number.isInteger(sortOrder) || sortOrder < 0) {
    throw new Error("sort_order must be a non-negative integer.");
  }

  return {
    kind,
    code: normalizeText(item.code) || null,
    title_ar: title,
    description_ar: normalizeText(item.description_ar ?? item.description) || null,
    sort_order: sortOrder,
    source_url: normalizeText(item.source_url ?? item.sourceUrl) || null,
    source_label: normalizeText(item.source_label ?? item.sourceLabel) || null,
    verification_status: item.verification_status === "official_verified"
      ? "official_verified"
      : "needs_review"
  };
}

export function buildCurriculumBatch({ gradeCode, trackCode = null, subjectCode, units }) {
  if (!normalizeText(gradeCode) || !normalizeText(subjectCode)) {
    throw new Error("gradeCode and subjectCode are required.");
  }
  if (!Array.isArray(units)) throw new TypeError("units must be an array.");

  return {
    grade_code: normalizeText(gradeCode),
    track_code: normalizeText(trackCode) || null,
    subject_code: normalizeText(subjectCode),
    units: units.map((unit, unitIndex) => ({
      ...normalizeCurriculumItem({ ...unit, sort_order: unit.sort_order ?? unitIndex + 1 }, "unit"),
      lessons: (unit.lessons ?? []).map((lesson, lessonIndex) =>
        normalizeCurriculumItem({
          ...lesson,
          sort_order: lesson.sort_order ?? lessonIndex + 1
        }, "lesson")
      )
    }))
  };
}
