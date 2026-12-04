-- Migration: 001_students_leaderboard.sql
-- Adds global student identity, leaderboard_released flags, performance indexes,
-- backfills students from existing players, and grants least-privilege permissions to quiz_app.

BEGIN;

-- 1. Global students table (unique student name across the entire event)
CREATE TABLE IF NOT EXISTS public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 24),
  name_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Add student_id to players
ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS student_id uuid REFERENCES public.students(id);

-- 3. Backfill students safely from existing players (resolving case/whitespace duplicates)
WITH normalized AS (
  SELECT
    p.id AS player_id,
    left(trim(p.name), 24) AS clean_name,
    lower(trim(p.name)) AS name_key,
    p.started_at
  FROM public.players p
  WHERE trim(p.name) <> ''
),
first_names AS (
  SELECT DISTINCT ON (name_key)
    name_key,
    clean_name
  FROM normalized
  ORDER BY name_key, started_at ASC, player_id ASC
)
INSERT INTO public.students (display_name, name_key)
SELECT clean_name, name_key
FROM first_names
ON CONFLICT (name_key) DO NOTHING;

UPDATE public.players p
SET student_id = s.id
FROM public.students s
WHERE p.student_id IS NULL
  AND s.name_key = lower(trim(p.name));

-- Enforce NOT NULL and one player row per (session, student)
ALTER TABLE public.players
  ALTER COLUMN student_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS players_session_student_unique
  ON public.players (session_id, student_id);

-- 4. Leaderboard release flags (per-session + global)
ALTER TABLE public.sessions
  ADD COLUMN IF NOT EXISTS leaderboard_released boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.event_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  global_leaderboard_released boolean NOT NULL DEFAULT false
);

INSERT INTO public.event_settings (id, global_leaderboard_released)
VALUES (1, false)
ON CONFLICT (id) DO NOTHING;

-- 5. Query indexes for fast leaderboard aggregation
CREATE INDEX IF NOT EXISTS answers_player_id_idx
  ON public.answers (player_id);

CREATE INDEX IF NOT EXISTS players_student_id_idx
  ON public.players (student_id);

-- 6. Least-privilege GRANTs for runtime role quiz_app (no DDL)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'quiz_app') THEN
    GRANT USAGE ON SCHEMA public TO quiz_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.students TO quiz_app;
    GRANT SELECT, UPDATE (global_leaderboard_released) ON public.event_settings TO quiz_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.players TO quiz_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.sessions TO quiz_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.answers TO quiz_app;
  END IF;
END $$;

COMMIT;
