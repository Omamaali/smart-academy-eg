-- SMART ACADEMY — Secure quiz RPCs
-- Review this migration before applying it in Supabase SQL Editor.
-- It changes only objects in schema academy.
-- It does not expose answer_keys and does not grant direct table writes.

BEGIN;

CREATE OR REPLACE FUNCTION academy.start_quiz_session(p_lesson_id bigint)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, academy, auth
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_session_id uuid;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM academy.lessons l
        WHERE l.id = p_lesson_id
          AND l.published = true
    ) THEN
        RAISE EXCEPTION 'Lesson is not available' USING ERRCODE = '22023';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM academy.quiz_questions q
        WHERE q.lesson_id = p_lesson_id
          AND q.published = true
    ) THEN
        RAISE EXCEPTION 'No published questions for this lesson' USING ERRCODE = '22023';
    END IF;

    INSERT INTO academy.quiz_sessions (user_id, lesson_id)
    VALUES (v_user_id, p_lesson_id)
    RETURNING id INTO v_session_id;

    RETURN v_session_id;
END;
$$;

CREATE OR REPLACE FUNCTION academy.save_quiz_answer(
    p_session_id uuid,
    p_question_id bigint,
    p_selected_option_id bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, academy, auth
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_lesson_id bigint;
    v_status text;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
    END IF;

    SELECT s.lesson_id, s.status
      INTO v_lesson_id, v_status
    FROM academy.quiz_sessions s
    WHERE s.id = p_session_id
      AND s.user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Quiz session not found' USING ERRCODE = '22023';
    END IF;
    IF v_status <> 'in_progress' THEN
        RAISE EXCEPTION 'Quiz session is already closed' USING ERRCODE = '22023';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM academy.quiz_questions q
        JOIN academy.question_options o ON o.question_id = q.id
        WHERE q.id = p_question_id
          AND q.lesson_id = v_lesson_id
          AND q.published = true
          AND o.id = p_selected_option_id
    ) THEN
        RAISE EXCEPTION 'Option does not belong to a published question in this lesson'
            USING ERRCODE = '22023';
    END IF;

    DELETE FROM academy.quiz_attempts
    WHERE session_id = p_session_id
      AND question_id = p_question_id
      AND user_id = v_user_id;

    INSERT INTO academy.quiz_attempts (
        user_id, question_id, selected_option_id, session_id
    ) VALUES (
        v_user_id, p_question_id, p_selected_option_id, p_session_id
    );
END;
$$;

CREATE OR REPLACE FUNCTION academy.submit_quiz_session(p_session_id uuid)
RETURNS TABLE (
    result_id bigint,
    total_questions integer,
    correct_answers integer,
    score numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, academy, auth
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_lesson_id bigint;
    v_status text;
    v_total integer;
    v_correct integer;
    v_score numeric;
    v_result_id bigint;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
    END IF;

    SELECT s.lesson_id, s.status
      INTO v_lesson_id, v_status
    FROM academy.quiz_sessions s
    WHERE s.id = p_session_id
      AND s.user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Quiz session not found' USING ERRCODE = '22023';
    END IF;

    IF v_status = 'graded' THEN
        RETURN QUERY
        SELECT r.id, r.total_questions, r.correct_answers, r.score
        FROM academy.quiz_results r
        WHERE r.session_id = p_session_id
          AND r.user_id = v_user_id;
        RETURN;
    END IF;

    IF v_status <> 'in_progress' THEN
        RAISE EXCEPTION 'Quiz session cannot be submitted' USING ERRCODE = '22023';
    END IF;

    SELECT count(*)::integer
      INTO v_total
    FROM academy.quiz_questions q
    WHERE q.lesson_id = v_lesson_id
      AND q.published = true;

    IF v_total = 0 THEN
        RAISE EXCEPTION 'No published questions in this lesson' USING ERRCODE = '22023';
    END IF;

    IF (
        SELECT count(*)
        FROM academy.quiz_questions q
        LEFT JOIN academy.answer_keys k ON k.question_id = q.id
        WHERE q.lesson_id = v_lesson_id
          AND q.published = true
          AND k.correct_option_id IS NULL
    ) > 0 THEN
        RAISE EXCEPTION 'Assessment answer keys are incomplete' USING ERRCODE = '22023';
    END IF;

    SELECT
        count(*) FILTER (WHERE a.selected_option_id = k.correct_option_id)::integer,
        CASE
          WHEN sum(q.points) > 0
          THEN round(
            100.0 * sum(
              CASE WHEN a.selected_option_id = k.correct_option_id
                   THEN q.points ELSE 0 END
            ) / sum(q.points), 2
          )
          ELSE 0
        END
    INTO v_correct, v_score
    FROM academy.quiz_questions q
    JOIN academy.answer_keys k ON k.question_id = q.id
    LEFT JOIN academy.quiz_attempts a
      ON a.question_id = q.id
     AND a.session_id = p_session_id
     AND a.user_id = v_user_id
    WHERE q.lesson_id = v_lesson_id
      AND q.published = true;

    INSERT INTO academy.quiz_results (
        user_id, lesson_id, total_questions, correct_answers, score, session_id
    ) VALUES (
        v_user_id, v_lesson_id, v_total, coalesce(v_correct, 0), coalesce(v_score, 0), p_session_id
    )
    RETURNING id INTO v_result_id;

    UPDATE academy.quiz_sessions
    SET status = 'graded',
        submitted_at = now(),
        graded_at = now()
    WHERE id = p_session_id
      AND user_id = v_user_id;

    RETURN QUERY
    SELECT v_result_id, v_total, coalesce(v_correct, 0), coalesce(v_score, 0);
END;
$$;

REVOKE ALL ON FUNCTION academy.start_quiz_session(bigint) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION academy.save_quiz_answer(uuid, bigint, bigint) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION academy.submit_quiz_session(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION academy.start_quiz_session(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION academy.save_quiz_answer(uuid, bigint, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION academy.submit_quiz_session(uuid) TO authenticated;

COMMIT;

-- Notes:
-- 1) Execute only after reviewing existing policies and migration 001.
-- 2) Keep answer_keys inaccessible to anon/authenticated.
-- 3) Keep direct browser INSERT/UPDATE/DELETE on quiz_results and quiz_sessions revoked.
-- 4) This RPC set grades all published questions; unanswered questions count as incorrect.
-- 5) Multiple attempts are supported because each start creates a new quiz_sessions row.
