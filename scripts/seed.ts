// Replaces the event database with the companies in questions.json:
// run with: npx tsx scripts/seed.ts questions.json
//
// This deletes every existing company, question, session, player, answer and
// student, then loads the imported companies. Host accounts and event settings
// are kept. Do not run while a round is live.
import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";
import { z } from "zod";

const schema = z
  .array(
    z.object({
      name: z.string().min(1).max(80),
      questions: z
        .array(
          z.object({
            text: z.string().min(1).max(1000),
            options: z.array(z.string().min(1).max(300)).min(3).max(4),
            correct_index: z.number().int().min(0).max(3),
          }),
        )
        .min(1)
        .max(10),
    }),
  )
  .min(1);

const file = process.argv[2] ?? "questions.json";
const companies = schema.parse(JSON.parse(await readFile(file, "utf8")));
const url = process.env["DATABASE_URL"];
if (!url) throw new Error("Set DATABASE_URL");

const sql = neon(url);

const queries: { query: string; params: unknown[] }[] = [
  // Wipe prior event data in foreign-key order.
  { query: "delete from answers", params: [] },
  { query: "delete from players", params: [] },
  { query: "delete from sessions", params: [] },
  { query: "delete from questions", params: [] },
  { query: "delete from companies", params: [] },
  { query: "delete from students", params: [] },
  { query: "update event_settings set global_leaderboard_released=false where id=1", params: [] },
  // Load the imported companies and their questions.
  ...companies.map((c) => ({
    query: "insert into companies(name) values($1)",
    params: [c.name],
  })),
  ...companies.flatMap((c) =>
    c.questions.map((q, i) => ({
      query:
        "insert into questions(company_id,text,options,correct_index,position) select id,$2,$3::jsonb,$4,$5 from companies where name=$1",
      params: [c.name, q.text, JSON.stringify(q.options), q.correct_index, i + 1],
    })),
  ),
];

await sql.transaction((txn) => queries.map((s) => txn.query(s.query, s.params)));

console.log(
  `Database replaced: removed all previous companies/sessions and loaded ${companies.length} company (${companies.map((c) => c.name).join(", ")}).`,
);
