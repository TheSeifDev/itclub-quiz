# IT Club Quiz Night: project brief for AI agents

Read this file fully before touching anything. Then VERIFY it against the real code (see "First task") and correct any wrong statement in this file.

## What this is
A Kahoot-style MCQ web app for IT CLUB university events (the main club site is dev.itclub.one; this app lives on game.itclub.one). Built first on Lovable, now maintained locally. The owner is Seif.Dev (Arabic/English speaker; chat may be in Egyptian Arabic, but code, comments, commits and this file stay in English).

## Event flow (the product rules)
- ~6 companies give talks. Each company has 10 MCQs (seeded in the DB). ~300 students expected.
- Per company: 10-minute talk -> admin opens a session for that company -> big screen shows QR + join code -> students scan, enter a NAME ONLY (no signup) -> they answer the 10 questions at their OWN pace within a fixed 15-minute window (not synchronized like Kahoot) -> session closes at ends_at -> admin presses Reveal and the speaker walks through the correct answers -> leaderboard -> speaker picks prize winners from the Top 10.
- Scoring: correct = ~1000 points minus a small time penalty. Computed on the server only.
- Session state machine (strict, enforced in SQL with `WHERE status = ...` and rowCount checks): waiting -> open -> closed -> revealing. Host actions: close, reveal, previous, next, leaderboard, winner.

## Stack
- TanStack Start (React, Vite, server functions via createServerFn) + Nitro, TypeScript, Tailwind, shadcn/ui (Radix), zod, @tanstack/react-query, qrcode.react.
- Database: Neon Postgres via `@neondatabase/serverless` (src/lib/neon.server.ts). The Lovable gateway was removed; do not reintroduce it.
- Deployment: **Lovable's Worker runtime** (per DEPLOYMENT.md). Vercel is NOT configured. The Nitro preset cloudflare-module in comments is a historical note.
- Planned GSAP animations (gsap + @gsap/react) for the leaderboard reveal.
- Windows dev machine (C:\projects\game). If PowerShell blocks scripts, use `npm.cmd` and `.\node_modules\.bin\tsc.cmd`.

## Public server functions (21 total, not 13):
- **Lobby/Session queries (public):** getLobby, getSession
- **Admin functions (private, require auth):** getHost, unlockHost, lockHost, startSession, hostAction, getStudentStatus, updateQuestion, getHostPlayers, removePlayer, releaseStudentName
- **Player functions:** joinSession, getPlay, submitAnswer
- **Leaderboard functions:** getHostSessionLeaderboard, getHostGlobalLeaderboard, releaseSessionLeaderboard, releaseGlobalLeaderboard
- **Company functions:** renameCompany, createCompany

Note: `getEvent`, `getPlayState`, `getHostState`, `lockConsole`, `createSession`, `kickPlayer`, `adminLogin` do NOT exist. The actual names are: `unlockHost`, `startSession`, `removePlayer`, `lockHost`.

## Important files
- src/lib/quiz.functions.ts: all public server functions
- src/lib/quiz.server.ts: server-only helpers (admin/player session handling, safe() error wrapper, sessionView)
- src/lib/quiz-rules.ts: zod schemas (nameSchema, answerSchema...) and shared types. All schemas are `.strict()`.
- src/lib/neon.server.ts: DB access (neonQuery / neonExecute / neonUserError), Postgres error mapping.
- src/lib/admin-password.server.ts: PBKDF2-SHA256 admin password hashing; admin accounts live in `host_accounts`.
- src/start.ts: request-integrity + CSRF middleware (64 KB limit, content-type checks)
- src/server.ts: security headers including CSP with `frame-ancestors 'none'`
- db/schema.sql: initial tables (companies, questions, sessions, players, answers). Run db/migrations/001_students_leaderboard.sql to add students table, event_settings, and GRANTs for quiz_app role.
- scripts/security-check.ts: security verification tests
- Routes: /, /event, /join/$code, /play/$code, /leaderboard/$code, /admin, /admin_/leaderboard-preview

## Security invariants (NEVER weaken, even if it makes a task easier)
1. `correct_index` and correct-answer text are never sent to players before the Reveal phase. Not in JSON, SSR HTML, dehydrated query cache or errors. (⚠️ VIOLATION FOUND in sessionView when status='revealing')
2. Grading, timing and scoring happen only on the server (in SQL). Never trust client time, client score or client-sent playerId.
3. Every admin server function checks admin auth INSIDE the function. Hiding UI is not security.
4. Player identity lives in the encrypted httpOnly Secure SameSite=Lax cookie `itclub-session` (iron-sealed), never in localStorage. (⚠️ VIOLATION FOUND in join.$code.tsx storing playerId in localStorage)
5. One answer per player per question (UNIQUE(player_id, question_id)); answers rejected after ends_at or when status != open. Names unique per session (case-insensitive, NFKC-normalized, bidi/invisible chars stripped).
6. All SQL is parameterized. No string interpolation in queries. All server functions use strict zod validation.
7. Rate limits must be shared-WiFi friendly: students share one IP. No per-IP limit on submitAnswer (per-player only); joinSession per-IP limit is high (300/min). Strict per-email and per-IP limits only on admin login.
8. Never log, print or commit secrets. DO NOT read, open or print `.env`. Never put secrets in client code or VITE_ variables.
9. Errors shown to users are generic (neonUserError / PublicError). No stack traces, SQL or env names.
10. The `createServerFn().inputValidator()` deprecation warning is known and harmless. Do not rename it to .validator().

## Database access
Deployed app uses a least-privilege Postgres role `quiz_app` (SELECT/INSERT/UPDATE on needed tables, EXECUTE on submit_quiz_answer). `neondb_owner` is for local migrations/seeding only. New table, column or function needs migration in db/ AND matching GRANTs for quiz_app.

## Environments
- Production: game.itclub.one (do not run write tests or load tests against it).
- Staging: separate subdomain bound to disposable Neon branch.
- Local: .env (not readable by you), see .env.example for variable names.

## Known open work (CHECK `git log` and the code to see what is already done; update this list)
1. Per-question validation: tapping an option submits immediately, options lock, the chosen option turns green/red (server returns only { isCorrect, points }, NEVER reveals the correct option on a wrong answer), auto-advance, no Next button. [In progress - UI shows feedback, but auto-advance pending]
2. Leaderboard hidden until the host releases it (hidden server-side, not by CSS); host big-screen GSAP reveal from rank 10 down to 1, with distinct special designs and animations for ranks 1, 2, 3 (gold/silver/bronze); `leaderboard_released` flag; admin-only preview route with fake data. [DONE - server-side hiding via sessionView]
3. Per-company leaderboard + a GLOBAL leaderboard (sum across companies). Needs a `students` table (event-wide unique name, studentId in the cookie, one-tap rejoin for other companies, admin "release name" tool). [DONE - students table exists in migration 001_students_leaderboard.sql]
4. Bugs from the last QA report: bad codes on /join/$code and /leaderboard/$code return 500 (should 404); malformed JSON returns 500 (should 400); leaderboard polling cache does not work on serverless (use `Cache-Control: public, s-maxage=2, stale-while-revalidate=5` on the PUBLIC non-personalized getSession only, never on cookie-dependent responses); frame-ancestors should be 'none'; "1 players" pluralization; make sure bidi chars are stripped before storage.
   - 404 for invalid codes: RUNNING (security-check.ts tests this)
   - 400 for malformed JSON: RUNNING (security-check.ts tests this)
   - Cache-Control headers: DONE (getSession uses PUBLIC_CACHE_HEADER)
   - frame-ancestors 'none': DONE (in src/server.ts)
   - "1 players" pluralization: DONE (correctly handled in shared.tsx)
   - Bidi chars stripped: DONE (nameSchema in quiz-rules.ts strips bidi control chars)
5. Not yet verified live (need an admin login on STAGING): the 20-parallel-answers race, parallel same-name joins, invalid state transitions, cross-session cookie, real load test with answer writes (300 players), reveal flow, Arabic names/RTL, admin login on the deployed platform.
6. Later, optional: remove 'unsafe-inline' from the CSP with nonces.

## Brand / UI
Dark navy background, cyan #22C5E8 and green #7ED321 accents (from the IT CLUB logo), rounded cards, big projector-readable text, mobile-first for players, Arabic + English names must render correctly (RTL-safe).

## How to work on this repo
- Work on a git branch per task. Small, focused commits. Never commit .env or secrets.
- BEFORE editing: state your plan in a few lines and list the files you will touch. Wait for approval for anything in the security invariants, db/, or auth.
- Make the smallest change that solves the task. Do not refactor, rename or "clean up" unrelated code. Do not add dependencies without asking.
- After every change run: tsc --noEmit, the unit tests, and the production build. Report real results. If you could not run something, say so; never claim it passed.
- Any change touching answers, scoring, sessions, auth, cookies, rate limits or the schema must come with a test (unit test or a check in scripts/security-check.ts).
- If you are unsure about something in this repo, read the code or ask. Do not guess or invent file names, APIs or library behavior; check the installed package versions.
- Finish every task with: what changed, files touched, test results, and anything risky I should review.

## First task for a new agent (do this now, change NOTHING yet)
1. Read this file, package.json, vite config, src/lib/*.ts, src/start.ts, src/server.ts, db/schema.sql, the routes and `git log --oneline -30`.
2. Produce a report: (a) anything in this file that is wrong or outdated, (b) which items of "Known open work" are already done, (c) the real deployment platform, (d) which security invariants are NOT actually enforced by the code, with file and line.
3. Then update this file with the corrections and wait for instructions.