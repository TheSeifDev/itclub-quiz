import { useSession, setResponseHeader } from "@tanstack/react-start/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { neonQuery, neonExecute, neonUserError } from "./neon.server";
import type { Company, Question, SessionView, Ranking } from "./quiz-rules";
export async function identity() {
  const password = process.env["SESSION_SECRET"];
  if (!password) throw new Error("Session security is not configured.");
  setResponseHeader("Cache-Control", "no-store");
  return useSession<{ admin?: boolean; players?: Record<string, string> }>({
    password,
    name: "itclub-session",
    maxAge: 86400,
    cookie: { httpOnly: true, secure: true, sameSite: "lax", path: "/" },
  });
}
export async function requireAdmin() {
  const s = await identity();
  if (!s.data.admin) throw new Error("Host access required.");
  return s;
}
export function matches(input: string, expected: string) {
  return timingSafeEqual(
    createHash("sha256").update(input).digest(),
    createHash("sha256").update(expected).digest(),
  );
}
export async function safe<T>(
  fn: () => Promise<T>,
): Promise<{ value: T; error: null } | { value: null; error: string }> {
  try {
    return { value: await fn(), error: null };
  } catch (e) {
    console.error(e);
    if ((e as { kind?: string }).kind) return { value: null, error: neonUserError(e).message };
    return { value: null, error: e instanceof Error ? e.message : "Request failed." };
  }
}
export async function companies(): Promise<Company[]> {
  const { rows } = await neonQuery(
    "select c.id,c.name,count(q.id) as question_count from companies c left join questions q on q.company_id=c.id group by c.id order by c.name limit 6",
  );
  return rows.map((r) => ({
    id: String(r["id"]),
    name: String(r["name"]),
    questionCount: Number(r["question_count"]),
  }));
}
export async function sessionView(code?: string): Promise<SessionView | null> {
  const { rows } = await neonQuery(
    `select s.*, c.name as company_name,to_json(s.ends_at) as ends_at_iso,(select count(*) from players p where p.session_id=s.id) as player_count from sessions s join companies c on c.id=s.company_id ${code ? "where s.code=$1" : ""} order by s.started_at desc nulls last,s.id desc limit 1`,
    code ? [code] : [],
  );
  const r = rows[0];
  if (!r) return null;
  const status =
    r["status"] === "open" && new Date(String(r["ends_at_iso"])).getTime() <= Date.now()
      ? "closed"
      : String(r["status"]);
  const id = String(r["id"]);
  const result = await neonQuery(
    "select id,name,score,finished_at is not null as finished from players where session_id=$1 order by score desc,started_at,id limit 10",
    [id],
  );
  const leaders: Ranking[] = result.rows.map((p) => ({
    id: String(p["id"]),
    name: String(p["name"]),
    score: Number(p["score"]),
    finished: Boolean(p["finished"]),
  }));
  let questions: Question[] = [];
  if (status === "revealing") {
    const qs = await neonQuery(
      "select id,text,options,position,correct_index from questions where company_id=$1 order by position limit 10",
      [r["company_id"]],
    );
    questions = qs.rows.map((q) => ({
      id: String(q["id"]),
      text: String(q["text"]),
      options: q["options"] as string[],
      position: Number(q["position"]),
      correctIndex: Number(q["correct_index"]),
    }));
  }
  return {
    id,
    code: String(r["code"]),
    companyId: String(r["company_id"]),
    companyName: String(r["company_name"]),
    status,
    endsAt: r["ends_at_iso"] ? String(r["ends_at_iso"]) : null,
    playerCount: Number(r["player_count"]),
    leaders,
    questions,
    revealPosition: Number(r["reveal_position"]),
    showLeaderboard: Boolean(r["show_leaderboard"]),
    winnerId: r["winner_id"] ? String(r["winner_id"]) : null,
    serverNow: Date.now(),
  };
}
export async function playerId(code: string) {
  const session = await identity();
  const id = session.data.players?.[code];
  if (!id) throw new Error("Join this round first.");
  return id;
}
export { neonQuery, neonExecute };
