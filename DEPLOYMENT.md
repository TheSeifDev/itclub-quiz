# i Fikra Quiz Night

This is a TanStack Start application, not Next.js. Neon is accessed from server-only code using the Neon serverless client, not Drizzle. The connected preview already has the schema and the i Fikra question set. Nothing has been published.

## Structure
- `src/routes/`: event screen `/`, host `/admin`, name entry `/join/$code`, quiz `/play/$code`, rankings `/leaderboard/$code`.
- `src/lib/quiz.functions.ts`: validated server calls.
- `src/lib/quiz.server.ts`: encrypted host/player sessions and database reads.
- `src/lib/neon.server.ts`: connector-only Neon transport.
- `src/lib/quiz-rules.ts`: types and event rules.
- `db/schema.sql`: initial schema/migration and atomic scoring routine.
- `questions.json`: the event companies (i Fikra with ten MCQs, Fließend with three, Take Offer with ten three-option MCQs).
- `scripts/seed.ts`: event data importer that replaces all existing companies.

## Event setup
1. `questions.json` defines the event companies: i Fikra (ten MCQs), Fließend (three MCQs) and Take Offer (ten three-option MCQs). The importer deletes every existing company, question, session, player and answer before loading the file, so only run it when a full reset is intended. Do not import while a session is running.
2. Set `DATABASE_URL` to a Neon connection string for this quiz database. Use a dedicated least-privilege role in Neon.
3. Create the host account table in Neon:
   ```sql
   CREATE TABLE public.host_accounts (
     email text PRIMARY KEY CHECK (email = lower(email)),
     password_hash text NOT NULL
   );
   ```
   Generate a password hash with `node scripts/hash-admin-password.mjs` using a password of at least 16 characters, then insert the lower-case email and hash into `public.host_accounts`. The app has no public signup; manage host accounts directly in Neon. Ensure the runtime database role can `SELECT` this table. Use a random 64-character `SESSION_SECRET` in Lovable Secrets; keep it server-side and never prefix it with `VITE_`.
4. If initializing another database, run `db/schema.sql` once in Neon's SQL editor. With runtime secrets available in a local shell, run `npx tsx scripts/seed.ts questions.json`. This script is tooling, not Worker runtime code.
5. Open `/admin`, enter your password, select a company, and start. Project `/event` on the big screen. Students scan the event QR to enter their name and join the game; they do not need to visit `/`. Close early if needed; expiry automatically makes the round closed and rejects new answers. Reveal, step through answers, show Top 10, and draw the random winner.

## Scoring and security
Correct answers award 1000 minus one point per ten elapsed seconds since player join, capped at a 99-point penalty; wrong answers award zero. Ties sort by join time, then player ID. Database locks and unique constraints protect single submissions. Answer keys are never in open-round payloads. Server encrypted cookies authorize players; the localStorage ID is not trusted. A refresh in the same browser preserves progress. Clearing cookies requires rejoining with a different name.

The admin password is stored as a salted PBKDF2-SHA256 hash. The app does not provide durable, distributed login rate limiting; configure edge/WAF rate limits for admin unlock attempts before exposing the app publicly.

## Lovable hosting (supported here)
Publish using the editor's Publish button, then connect `game.itclub.one` in Project Settings → Domains. Add exactly the DNS records that setup shows at the domain's DNS provider. Do not guess an IP or verification TXT value. SSL is managed after verification. Test QR links on real phones using the published origin.

## Vercel alternative
Vercel deployment is not configured or verified in this project. This template targets Lovable's Worker runtime. An external deployment requires exporting the source, adapting the TanStack Start server adapter to Vercel using its current official guide, and setting the server-side environment variables securely. Do not select the Next.js preset. Keep all dependencies bundled and preserve server/client boundaries. If deploying a compatible exported adapter, add `game.itclub.one` in Vercel project Settings → Domains, and use the DNS instructions Vercel supplies. A separate Next.js/Drizzle rewrite is outside this implementation.

## Validation
Run `bunx vitest run --maxWorkers=2`. Before an event, test name uniqueness, refresh recovery, every answer in each round, deadline closure, reveal, final rankings and winner selection on the published origin.
