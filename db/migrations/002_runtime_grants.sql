-- Migration: 002_runtime_grants.sql
-- Grants all permissions needed by the runtime role `quiz_app`.
-- Run this AFTER db/schema.sql and db/migrations/001_students_leaderboard.sql on a Neon branch.
-- Does not create/destroy objects; only grants SELECT/INSERT/UPDATE/DELETE/EXECUTE.
--
-- Usage:
-- 1. Deploy to a Neon branch (NOT production data)
-- 2. In Neon SQL editor, run this file
-- 3. Verify grants with: \dp public.*

BEGIN;

-- Grant all permissions needed by the quiz application runtime
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'quiz_app') THEN
    -- companies: SELECT for lobby/session queries, INSERT/UPDATE for admin functions
    GRANT SELECT, INSERT, UPDATE ON public.companies TO quiz_app;

    -- questions: SELECT for all queries, UPDATE for updateQuestion, INSERT for createCompany
    GRANT SELECT, UPDATE, INSERT ON public.questions TO quiz_app;

    -- sessions: SELECT for all queries, INSERT for startSession, UPDATE for hostAction
    GRANT SELECT, INSERT, UPDATE ON public.sessions TO quiz_app;

    -- players: SELECT and UPDATE for ranking, INSERT for joinSession, DELETE for removePlayer
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.players TO quiz_app;

    -- answers: SELECT for getPlay, INSERT for submitAnswer, DELETE for removePlayer
    GRANT SELECT, INSERT, DELETE ON public.answers TO quiz_app;

    -- students: SELECT for status checks, INSERT for new students, DELETE for releaseStudentName
    GRANT SELECT, INSERT, DELETE ON public.students TO quiz_app;

    -- event_settings: SELECT for global leaderboard, UPDATE for releaseGlobalLeaderboard
    GRANT SELECT, UPDATE ON public.event_settings TO quiz_app;

    -- host_accounts: SELECT for admin login validation
    GRANT SELECT ON public.host_accounts TO quiz_app;

    -- Scoring function
    GRANT EXECUTE ON FUNCTION public.submit_quiz_answer(uuid, uuid, integer) TO quiz_app;
  END IF;
END $$;

COMMIT;