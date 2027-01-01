-- SMART ACADEMY — Quiz sessions migration
-- REVIEW BEFORE APPLYING. This file is NOT executed automatically.
-- Scope is restricted to the academy schema and preserves existing records.

BEGIN;

CREATE TABLE IF NOT EXISTS academy.quiz_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    lesson_id bigint NOT NULL REFERENCES academy.lessons(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'in_progress'
        CHECK (status IN ('in_progress', 'submitted', 'graded')),
    started_at timestamptz NOT NULL DEFAULT now(),
    submitted_at timestamptz NULL,
    graded_at timestamptz NULL,
    CONSTRAINT quiz_sessions_status_timestamps_check CHECK (
        (status = 'in_progress' AND submitted_at IS NULL AND graded_at IS NULL)
        OR (status = 'submitted' AND submitted_at IS NOT NULL AND graded_at IS NULL)
        OR (status = 'graded' AND submitted_at IS NOT NULL AND graded_at IS NOT NULL)
    )
);

-- Nullable links preserve all existing historical quiz rows.
ALTER TABLE academy.quiz_attempts
    ADD COLUMN IF NOT EXISTS session_id uuid NULL;

ALTER TABLE academy.quiz_results
    ADD COLUMN IF NOT EXISTS session_id uuid NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'quiz_attempts_session_id_fkey'
          AND conrelid = 'academy.quiz_attempts'::regclass
    ) THEN
        ALTER TABLE academy.quiz_attempts
            ADD CONSTRAINT quiz_attempts_session_id_fkey
            FOREIGN KEY (session_id)
            REFERENCES academy.quiz_sessions(id)
            ON DELETE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'quiz_results_session_id_fkey'
          AND conrelid = 'academy.quiz_results'::regclass
    ) THEN
        ALTER TABLE academy.quiz_results
            ADD CONSTRAINT quiz_results_session_id_fkey
            FOREIGN KEY (session_id)
            REFERENCES academy.quiz_sessions(id)
            ON DELETE CASCADE;
    END IF;
END $$;

-- One answer per question in a given session; NULL legacy session IDs remain unaffected.
CREATE UNIQUE INDEX IF NOT EXISTS quiz_attempts_session_question_uidx
    ON academy.quiz_attempts (session_id, question_id)
    WHERE session_id IS NOT NULL;

-- Exactly one final result per session.
CREATE UNIQUE INDEX IF NOT EXISTS quiz_results_session_uidx
    ON academy.quiz_results (session_id)
    WHERE session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS quiz_sessions_user_lesson_started_idx
    ON academy.quiz_sessions (user_id, lesson_id, started_at DESC);

CREATE INDEX IF NOT EXISTS quiz_attempts_session_id_idx
    ON academy.quiz_attempts (session_id)
    WHERE session_id IS NOT NULL;

ALTER TABLE academy.quiz_sessions ENABLE ROW LEVEL SECURITY;

-- Sessions and grading data are server-managed only.
REVOKE ALL ON TABLE academy.quiz_sessions FROM anon, authenticated;
GRANT ALL ON TABLE academy.quiz_sessions TO service_role;

COMMIT;

-- IMPORTANT:
-- This migration creates storage and constraints only.
-- It does NOT implement secure RPCs for start, answer, submit, or grade.
-- Do not grant browser INSERT/UPDATE access to quiz_sessions, quiz_attempts,
-- quiz_results, or answer_keys. Implement server-side authorization and
-- transactional RPCs before enabling student assessments.
