# IT Club Quiz Night

This is a TanStack Start application, not Next.js. Neon is accessed using the Lovable connector gateway, not Drizzle. The connected preview already has the schema and 60 sample questions. Nothing has been published.

## Structure
- `src/routes/`: event screen `/`, host `/admin`, name entry `/join/$code`, quiz `/play/$code`, rankings `/leaderboard/$code`.
- `src/lib/quiz.functions.ts`: validated server calls.
- `src/lib/quiz.server.ts`: encrypted host/player sessions and database reads.
- `src/lib/neon.server.ts`: connector-only Neon transport.
- `src/lib/quiz-rules.ts`: types and event rules.
- `db/schema.sql`: initial schema/migration and atomic scoring routine.
- `questions.json`: six example companies with ten questions each.
- `scripts/seed.ts`: one-time, idempotent question import.

## Event setup
1. Replace the sample company/question sets with the final event content. The importer preserves existing questions; use new company names, or arrange a reviewed data update before the event. Do not import while a session is running.
2. Link Neon in Lovable connectors. Keep its connection role restricted to this quiz database; the linked owner role currently has broad permissions. For production, provision a dedicated least-privilege role in Neon and reconnect it.
3. Set `ADMIN_PASSWORD` and an independent 64-character `SESSION_SECRET` securely. Connector linking supplies `NEON_API_KEY`; Lovable manages `LOVABLE_API_KEY`. Never prefix any with `VITE_`.
4. If initializing another database, run `db/schema.sql` once in Neon's SQL editor. With runtime secrets available in a local shell, run `bun scripts/seed.ts questions.json` once. This script is tooling, not Worker runtime code.
5. Open `/admin`, enter your password, select a company, and start. Project `/` on the big screen. Students join via QR/name. Close early if needed; expiry automatically makes the round closed and rejects new answers. Reveal, step through answers, show Top 10, and draw the random winner.

## Scoring and security
Correct answers award 1000 minus one point per ten elapsed seconds since player join, capped at a 99-point penalty; wrong answers award zero. Ties sort by join time, then player ID. Database locks and unique constraints protect single submissions. Answer keys are never in open-round payloads. Server encrypted cookies authorize players; the localStorage ID is not trusted. A refresh in the same browser preserves progress. Clearing cookies requires rejoining with a different name.

## Lovable hosting (supported here)
Publish using the editor's Publish button, then connect `game.itclub.one` in Project Settings → Domains. Add exactly the DNS records that setup shows at the domain's DNS provider. Do not guess an IP or verification TXT value. SSL is managed after verification. Test QR links on real phones using the published origin.

## Vercel alternative
Vercel deployment is not configured or verified in this project. This template targets Lovable's Worker runtime. An external deployment requires exporting the source, adapting the TanStack Start server adapter to Vercel using its current official guide, and making the linked gateway secrets available securely. Do not select the Next.js preset. Keep all dependencies bundled and preserve server/client boundaries. If deploying a compatible exported adapter, add `game.itclub.one` in Vercel project Settings → Domains, and use the DNS instructions Vercel supplies. A separate Next.js/Drizzle rewrite is outside this implementation.

## Validation
Run `bunx vitest run --maxWorkers=2`. Before an event, test name uniqueness, refresh recovery, all ten answers, deadline closure, reveal, final rankings and winner selection on the published origin.
