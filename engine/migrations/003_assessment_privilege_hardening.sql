-- SMART ACADEMY — Assessment privilege hardening
-- Review before applying in Supabase SQL Editor.
-- This migration is scoped to academy and preserves existing rows.

BEGIN;

-- Browser clients must submit answers only through the SECURITY DEFINER RPC.
REVOKE INSERT, UPDATE, DELETE
ON TABLE academy.quiz_attempts
FROM anon, authenticated;

-- Results and sessions are server-managed only.
REVOKE INSERT, UPDATE, DELETE
ON TABLE academy.quiz_results
FROM anon, authenticated;

REVOKE ALL
ON TABLE academy.quiz_sessions
FROM anon, authenticated;

-- Ensure an answer key can only reference an option belonging to its own question.
CREATE UNIQUE INDEX IF NOT EXISTS question_options_question_id_id_uidx
    ON academy.question_options (question_id, id);

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM academy.answer_keys k
        JOIN academy.question_options o
          ON o.id = k.correct_option_id
        WHERE k.correct_option_id IS NOT NULL
          AND o.question_id <> k.question_id
    ) THEN
        RAISE EXCEPTION
          'Cannot add answer-key integrity constraint: mismatched question/option rows exist';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'answer_keys_question_option_fkey'
          AND conrelid = 'academy.answer_keys'::regclass
    ) THEN
        ALTER TABLE academy.answer_keys
            ADD CONSTRAINT answer_keys_question_option_fkey
            FOREIGN KEY (question_id, correct_option_id)
            REFERENCES academy.question_options (question_id, id)
            NOT VALID;
    END IF;
END $$;

ALTER TABLE academy.answer_keys
    VALIDATE CONSTRAINT answer_keys_question_option_fkey;

COMMIT;

-- Existing SELECT policy on quiz_attempts is intentionally retained.
-- Do not grant direct browser access to answer_keys.
-- RPC functions from migration 002 remain the only supported write path.
