import { useSession, setResponseHeader } from "@tanstack/react-start/server";
import { neonQuery, neonExecute, neonUserError, getRuntimeEnv } from "./neon.server";
import type { Company, Question, SessionView, Ranking } from "./quiz-rules";
export class PublicError extends Error {}

export async function hashDigest(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes.slice(0, 8)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function identity() {
  const secret = getRuntimeEnv("SESSION_SECRET");
  if (!secret || secret.length < 64)
    throw new Error("SESSION_SECRET must be a random value of at least 64 characters.");
  setResponseHeader("Cache-Control", "no-store");
  return useSession<{
    admin?: boolean;
    adminEmail?: string | undefined;
    adminDigest?: string | undefined;
    players?: Record<string, string>;
  }>({
    password: secret,
    name: "itclub-session",
    maxAge: 86400,
    cookie: { httpOnly: true, secure: true, sameSite: "lax", path: "/" },
  });
}

export async function isValidAdminSession(
  data: { admin?: boolean; adminEmail?: string | undefined; adminDigest?: string | undefined },
): Promise<boolean> {
  if (!data.admin || !data.adminEmail || !data.adminDigest) return false;
  const { rows } = await neonQuery(
    "select password_hash from public.host_accounts where email=$1 limit 1",
    [data.adminEmail],
  );
  const hash = rows[0]?.["password_hash"];
  if (typeof hash !== "string") return false;
  return (await hashDigest(hash)) === data.adminDigest;
}

export async function requireAdmin() {
  const s = await identity();
  if (!(await isValidAdminSession(s.data))) {
    if (s.data.admin) {
      await s.update({ admin: false, adminEmail: undefined, adminDigest: undefined });
    }
    throw new PublicError("Host access required.");
  }
  return s;
}

export async function safe<T>(
  fn: () => Promise<T>,
): Promise<{ value: T; error: null } | { value: null; error: string }> {
  try {
    return { value: await fn(), error: null };
  } catch (e) {
    console.error(e);
    if ((e as { kind?: string }).kind) return { value: null, error: neonUserError(e).message };
    if (e instanceof PublicError) return { value: null, error: e.message };
    return { value: null, error: "Request failed." };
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
const SESSION_WITH_CODE_SQL =
  "select s.*, c.name as company_name,to_json(s.ends_at) as ends_at_iso,(select count(*) from players p where p.session_id=s.id) as player_count from sessions s join companies c on c.id=s.company_id where s.code=$1 order by s.started_at desc nulls last,s.id desc limit 1";
const LATEST_SESSION_SQL =
  "select s.*, c.name as company_name,to_json(s.ends_at) as ends_at_iso,(select count(*) from players p where p.session_id=s.id) as player_count from sessions s join companies c on c.id=s.company_id order by s.started_at desc nulls last,s.id desc limit 1";

export async function sessionView(code?: string): Promise<SessionView | null> {
  const { rows } = await neonQuery(
    code ? SESSION_WITH_CODE_SQL : LATEST_SESSION_SQL,
    code ? [code] : [],
  );
  const r = rows[0];
  if (!r) return null;
  const status =
    r["status"] === "open" && new Date(String(r["ends_at_iso"])).getTime() <= Date.now()
      ? "closed"
      : String(r["status"]);
  const id = String(r["id"]);
  const winnerId = r["winner_id"] ? String(r["winner_id"]) : null;
  const result = await neonQuery(
    "select id,name,score,finished_at is not null as finished from players where session_id=$1 order by score desc,started_at,id limit 10",
    [id],
  );
  const leaders: Ranking[] = result.rows.map((p, index) => ({
    rank: index + 1,
    name: String(p["name"]),
    score: Number(p["score"]),
    finished: Boolean(p["finished"]),
    ...(winnerId && String(p["id"]) === winnerId ? { isWinner: true } : {}),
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
    serverNow: Date.now(),
  };
}
export async function playerId(code: string) {
  const session = await identity();
  const id = session.data.players?.[code];
  if (!id) throw new PublicError("Join this round first.");
  return id;
}
export { neonQuery, neonExecute };
