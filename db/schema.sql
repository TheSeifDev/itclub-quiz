CREATE TABLE IF NOT EXISTS companies (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS questions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id), text text NOT NULL, options jsonb NOT NULL CHECK (jsonb_array_length(options) BETWEEN 3 AND 4), correct_index integer NOT NULL CHECK(correct_index BETWEEN 0 AND 3), position integer NOT NULL CHECK(position BETWEEN 1 AND 10), UNIQUE(company_id,position));
CREATE TABLE IF NOT EXISTS sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id), code text NOT NULL UNIQUE, status text NOT NULL CHECK(status IN ('waiting','open','closed','revealing')), started_at timestamptz, ends_at timestamptz, reveal_position integer NOT NULL DEFAULT 1, show_leaderboard boolean NOT NULL DEFAULT false, winner_id uuid);
CREATE TABLE IF NOT EXISTS players (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL REFERENCES sessions(id), name text NOT NULL CHECK(length(name) BETWEEN 1 AND 40), score integer NOT NULL DEFAULT 0, started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz, UNIQUE(session_id,name));
CREATE UNIQUE INDEX IF NOT EXISTS players_name_case_unique ON players(session_id,lower(name));
CREATE TABLE IF NOT EXISTS answers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), player_id uuid NOT NULL REFERENCES players(id), question_id uuid NOT NULL REFERENCES questions(id), choice integer NOT NULL CHECK(choice BETWEEN 0 AND 3), is_correct boolean NOT NULL, answered_at timestamptz NOT NULL DEFAULT now(), UNIQUE(player_id,question_id));
CREATE INDEX IF NOT EXISTS players_ranking ON players(session_id,score DESC,started_at,id);
CREATE OR REPLACE FUNCTION submit_quiz_answer(p_player uuid,p_question uuid,p_choice integer) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE p players%ROWTYPE; s sessions%ROWTYPE; q questions%ROWTYPE; points integer;
BEGIN
 SELECT * INTO p FROM players WHERE id=p_player FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Player not found'; END IF;
 SELECT * INTO s FROM sessions WHERE id=p.session_id FOR SHARE;
 IF s.status <> 'open' OR clock_timestamp() >= s.ends_at THEN RAISE EXCEPTION 'Session has ended'; END IF;
 SELECT * INTO q FROM questions WHERE id=p_question AND company_id=s.company_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invalid question'; END IF;
 IF p_choice NOT BETWEEN 0 AND 3 THEN RAISE EXCEPTION 'Invalid choice'; END IF;
 points := CASE WHEN p_choice=q.correct_index THEN 1000-LEAST(99,GREATEST(0,FLOOR(EXTRACT(EPOCH FROM (clock_timestamp()-p.started_at))/10)::integer)) ELSE 0 END;
 INSERT INTO answers(player_id,question_id,choice,is_correct) VALUES(p.id,q.id,p_choice,p_choice=q.correct_index);
 UPDATE players SET score=score+points, finished_at=CASE WHEN (SELECT count(*) FROM answers WHERE player_id=p.id)=(SELECT count(*) FROM questions WHERE company_id=s.company_id) THEN clock_timestamp() ELSE NULL END WHERE id=p.id;
 RETURN points;
END $$;
