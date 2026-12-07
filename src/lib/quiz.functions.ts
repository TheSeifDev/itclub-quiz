import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import type { NeonBatchResult } from "./neon.server";
import { verifyAdminPassword } from "./admin-password.server";
import {
  answerSchema,
  codeSchema,
  companyNameSchema,
  MAX_QUESTIONS,
  nameSchema,
  normalizeNameKey,
} from "./quiz-rules";
import {
  identity,
  requireAdmin,
  isValidAdminSession,
  hashDigest,
  PublicError,
  safe,
  companies,
  sessionView,
  sessionLeaderboardRows,
  globalLeaderboardRows,
  isGlobalLeaderboardReleased,
  playerId,
  neonQuery,
  neonExecute,
} from "./quiz.server";
const codeInput = z.object({ code: codeSchema }).strict();
const MAX_PLAYERS_PER_SESSION = 500;
const unknownHostHash =
  "pbkdf2-sha256$600000$3wigFaLqqSKlQtm+tKm+lw==$D+Lq/rfMzf1gEwgWzGMrubOcY9WvJxEN81QJ7tG9K8g=";
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;
const LOGIN_IP_MAX_FAILURES = 15;
const rateBuckets = new Map<string, number[]>();

function clientIp(): string {
  const cfIp = getRequestHeader("cf-connecting-ip");
  if (cfIp) return cfIp.trim();
  const forwarded = getRequestHeader("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return "unknown";
}

function checkRateLimit(bucketKey: string, limit: number, windowMs: number, message: string) {
  const now = Date.now();
  const recent = (rateBuckets.get(bucketKey) ?? []).filter((t) => now - t < windowMs);
  if (recent.length > 0) rateBuckets.set(bucketKey, recent);
  else rateBuckets.delete(bucketKey);
  if (recent.length >= limit) {
    throw new PublicError(message);
  }
}

function recordRateHit(bucketKey: string, windowMs: number) {
  const now = Date.now();
  if (rateBuckets.size > 2000) rateBuckets.clear();
  const recent = (rateBuckets.get(bucketKey) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  rateBuckets.set(bucketKey, recent);
}

function consumeRateLimit(bucketKey: string, limit: number, windowMs: number, message: string) {
  checkRateLimit(bucketKey, limit, windowMs, message);
  recordRateHit(bucketKey, windowMs);
}
const PUBLIC_CACHE_HEADER = "public, s-maxage=2, stale-while-revalidate=5";

export const getLobby = createServerFn({ method: "GET" }).handler(() =>
  safe(async () => {
    setResponseHeader("Cache-Control", PUBLIC_CACHE_HEADER);
    return { companies: await companies(), session: await sessionView() };
  }),
);
export const getSession = createServerFn({ method: "GET" })
  .inputValidator((d) => codeInput.parse(d))
  .handler(({ data }) =>
    safe(async () => {
      setResponseHeader("Cache-Control", PUBLIC_CACHE_HEADER);
      return sessionView(data.code);
    }),
  );
export const getHost = createServerFn({ method: "GET" }).handler(() =>
  safe(async () => {
    const s = await identity();
    if (!(await isValidAdminSession(s.data))) {
      if (s.data.admin) {
        await s.update({ admin: false, adminEmail: undefined, adminDigest: undefined });
      }
      return { unlocked: false, questions: [] };
    }
    const { rows } = await neonQuery(
      "select id,company_id,text,options,position,correct_index from questions order by company_id,position limit 60",
    );
    return {
      unlocked: true,
      questions: rows.map((q) => ({
        id: String(q["id"]),
        companyId: String(q["company_id"]),
        text: String(q["text"]),
        options: q["options"] as string[],
        position: Number(q["position"]),
        correctIndex: Number(q["correct_index"]),
      })),
    };
  }),
);
export const unlockHost = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        email: z.string().trim().email().max(254),
        password: z.string().min(16).max(256),
      })
      .strict()
      .parse(d),
  )
  .handler(({ data }) =>
    safe(async () => {
      const email = data.email.toLowerCase();
      const ip = clientIp();
      checkRateLimit(
        `login:email:${email}`,
        LOGIN_MAX_FAILURES,
        LOGIN_WINDOW_MS,
        "Too many login attempts. Try again in a few minutes.",
      );
      checkRateLimit(
        `login:ip:${ip}`,
        LOGIN_IP_MAX_FAILURES,
        LOGIN_WINDOW_MS,
        "Too many login attempts. Try again in a few minutes.",
      );
      const { rows } = await neonQuery(
        "select password_hash from public.host_accounts where email=$1 limit 1",
        [email],
      );
      const account = rows[0];
      const passwordHash =
        typeof account?.["password_hash"] === "string" ? account["password_hash"] : unknownHostHash;
      const validPassword = await verifyAdminPassword(data.password, passwordHash);
      if (!account || !validPassword) {
        recordRateHit(`login:email:${email}`, LOGIN_WINDOW_MS);
        recordRateHit(`login:ip:${ip}`, LOGIN_WINDOW_MS);
        throw new PublicError("Incorrect email or password.");
      }
      rateBuckets.delete(`login:email:${email}`);
      const s = await identity();
      await s.update({
        admin: true,
        adminEmail: email,
        adminDigest: await hashDigest(passwordHash),
      });
      return true;
    }),
  );
export const lockHost = createServerFn({ method: "POST" }).handler(() =>
  safe(async () => {
    const s = await identity();
    await s.update({ admin: false, adminEmail: undefined, adminDigest: undefined });
    return true;
  }),
);
export const startSession = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ companyId: z.string().uuid() }).strict().parse(d))
  .handler(({ data }) =>
    safe(async () => {
      await requireAdmin();
      const count = await neonQuery("select count(*) as n from questions where company_id=$1", [
        data.companyId,
      ]);
      const questionCount = Number(count.rows[0]?.["n"]);
      if (questionCount < 1 || questionCount > MAX_QUESTIONS)
        throw new PublicError(`This company needs between 1 and ${MAX_QUESTIONS} questions.`);
      const code = Array.from(
        crypto.getRandomValues(new Uint8Array(6)),
        (n) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32],
      ).join("");
      const { results } = await neonExecute<NeonBatchResult>([
        {
          query:
            "update sessions set status='closed',ends_at=least(coalesce(ends_at,now()),now()) where status='open'",
        },
        {
          query:
            "insert into sessions(company_id,code,status,started_at,ends_at) values($1,$2,'open',now(),now()+interval '15 minutes') returning code",
          params: [data.companyId, code],
        },
      ]);
      return String(results[1]?.rows[0]?.["code"]);
    }),
  );
export const hostAction = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        code: codeSchema,
        action: z.enum(["close", "reveal", "next", "previous", "leaderboard", "winner"]),
      })
      .strict()
      .parse(d),
  )
  .handler(({ data }) =>
    safe(async () => {
      await requireAdmin();
      const view = await sessionView(data.code);
      if (!view) throw new PublicError("Session not found.");
      if (data.action === "close") {
        const { rowCount } = await neonExecute(
          "update sessions set status='closed',ends_at=least(ends_at,now()) where code=$1 and status='open'",
          [data.code],
        );
        if (!rowCount) throw new PublicError("Round is not open.");
      } else if (data.action === "reveal") {
        if (view.status === "open")
          throw new PublicError("Close the round before revealing answers.");
        // The read path treats an expired round as closed while its row can still
        // say "open"; settle that row so the reveal update below can match it.
        await neonExecute(
          "update sessions set status='closed',ends_at=least(ends_at,now()) where code=$1 and status='open' and ends_at<=now()",
          [data.code],
        );
        const { rowCount } = await neonExecute(
          "update sessions set status='revealing',reveal_position=1,show_leaderboard=false where code=$1 and status='closed'",
          [data.code],
        );
        if (!rowCount) throw new PublicError("Close the round before revealing answers.");
      } else {
        if (view.status !== "revealing") throw new PublicError("Reveal the answers first.");
        const totalQuestions = Math.max(1, view.questions.length);
        const statements = {
          next: {
            query:
              "update sessions set reveal_position=least($2,reveal_position+1),show_leaderboard=false where code=$1 and status='revealing'",
            params: [data.code, totalQuestions],
          },
          previous: {
            query:
              "update sessions set reveal_position=greatest(1,reveal_position-1),show_leaderboard=false where code=$1 and status='revealing'",
            params: [data.code],
          },
          leaderboard: {
            query: "update sessions set show_leaderboard=true where code=$1 and status='revealing'",
            params: [data.code],
          },
          winner: {
            query:
              "update sessions set winner_id=(select id from (select id from players where session_id=sessions.id order by score desc,started_at,id limit 10) top_players order by random() limit 1),show_leaderboard=true where code=$1 and status='revealing'",
            params: [data.code],
          },
        };
        const { rowCount } = await neonExecute(
          statements[data.action].query,
          statements[data.action].params,
        );
        if (!rowCount) throw new PublicError("Reveal the answers first.");
      }
      return true;
    }),
  );
export const getStudentStatus = createServerFn({ method: "GET" }).handler(() =>
  safe(async () => {
    const cookie = await identity();
    const sid = cookie.data.studentId;
    if (!sid) return null;
    const { rows } = await neonQuery(
      "select id, display_name from public.students where id=$1 limit 1",
      [sid],
    );
    const row = rows[0];
    if (!row) {
      await cookie.update({ studentId: undefined });
      return null;
    }
    return { id: String(row["id"]), name: String(row["display_name"]) };
  }),
);
export const joinSession = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ code: codeSchema, name: nameSchema.optional() }).strict().parse(d),
  )
  .handler(({ data }) =>
    safe(async () => {
      const cookie = await identity();
      const existing = cookie.data.players?.[data.code];
      if (existing) return existing;
      consumeRateLimit(
        `join:ip:${clientIp()}`,
        300,
        60 * 1000,
        "Too many join attempts. Try again in a moment.",
      );

      let studentId = cookie.data.studentId;
      let displayName: string | undefined;

      if (studentId) {
        const existingStudent = await neonQuery(
          "select id, display_name from public.students where id=$1 limit 1",
          [studentId],
        );
        const row = existingStudent.rows[0];
        if (row) {
          studentId = String(row["id"]);
          displayName = String(row["display_name"]);
        } else {
          studentId = undefined;
        }
      }

      if (!studentId) {
        if (!data.name) throw new PublicError("Enter your name.");
        const nameKey = normalizeNameKey(data.name);
        const insertedStudent = await neonExecute(
          "insert into public.students(display_name, name_key) values($1, $2) on conflict (name_key) do nothing returning id, display_name",
          [data.name, nameKey],
        );
        const st = insertedStudent.rows[0];
        if (!st) throw new PublicError("That name is already taken. Choose another name.");
        studentId = String(st["id"]);
        displayName = String(st["display_name"]);
      }

      const { rows } = await neonExecute(
        "insert into public.players(session_id,student_id,name) select s.id,$2,$3 from sessions s where s.code=$1 and s.status='open' and now()<s.ends_at and (select count(*) from players p where p.session_id=s.id)<$4 on conflict do nothing returning id",
        [data.code, studentId, displayName, MAX_PLAYERS_PER_SESSION],
      );
      const id = rows[0]?.["id"];
      if (!id) throw new PublicError("This round has closed, or you already joined.");
      await cookie.update({
        studentId,
        players: { ...cookie.data.players, [data.code]: String(id) },
      });
      return String(id);
    }),
  );
export const getPlay = createServerFn({ method: "GET" })
  .inputValidator((d) => codeInput.parse(d))
  .handler(({ data }) =>
    safe(async () => {
      const id = await playerId(data.code);
      const view = await sessionView(data.code);
      if (!view) throw new PublicError("Session not found.");
      const { rows } = await neonQuery(
        "select q.id,q.text,q.options,q.position,a.choice from questions q left join answers a on a.question_id=q.id and a.player_id=$2 where q.company_id=$1 order by q.position limit 10",
        [view.companyId, id],
      );
      const player = await neonQuery(
        `with player_times as (
           select p.id, p.session_id, p.name, p.score, p.started_at,
                  coalesce(sum(greatest(0, extract(epoch from (a.answered_at - p.started_at)))), 0) as total_time
           from public.players p
           left join public.answers a on a.player_id = p.id
           where p.session_id = $2
           group by p.id, p.session_id, p.name, p.score, p.started_at
         ),
         ranked as (
           select id, name, score,
                  row_number() over (order by score desc, total_time asc, started_at asc, id asc) as rank
           from player_times
         )
         select name, score, rank from ranked where id = $1`,
        [id, view.id],
      );
      return {
        session: view,
        player: {
          id,
          name: String(player.rows[0]?.["name"]),
          score: Number(player.rows[0]?.["score"]),
          rank: view.leaderboardReleased ? Number(player.rows[0]?.["rank"]) : null,
        },
        questions: rows.map((q) => ({
          id: String(q["id"]),
          text: String(q["text"]),
          options: q["options"] as string[],
          position: Number(q["position"]),
          choice: q["choice"] === null ? null : Number(q["choice"]),
        })),
      };
    }),
  );
export const submitAnswer = createServerFn({ method: "POST" })
  .inputValidator((d) => answerSchema.parse(d))
  .handler(({ data }) =>
    safe(async () => {
      const id = await playerId(data.code);
      consumeRateLimit(
        `submit:player:${id}`,
        20,
        60 * 1000,
        "Too many submissions. Slow down and try again.",
      );
      const { rows } = await neonExecute("select submit_quiz_answer($1,$2,$3) as points", [
        id,
        data.questionId,
        data.choice,
      ]);
      const points = Number(rows[0]?.["points"] ?? 0);
      return { isCorrect: points > 0, points };
    }),
  );
export const updateQuestion = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        text: z
          .string()
          .trim()
          .transform((s) => s.replace(/[\u0000-\u001F\u007F]/g, ""))
          .pipe(z.string().min(1).max(500)),
        options: z
          .array(
            z
              .string()
              .trim()
              .transform((s) => s.replace(/[\u0000-\u001F\u007F]/g, ""))
              .pipe(z.string().min(1).max(200)),
          )
          .min(3)
          .max(4),
        correctIndex: z.number().int().min(0).max(3),
      })
      .strict()
      .parse(d),
  )
  .handler(({ data }) =>
    safe(async () => {
      await requireAdmin();
      const { rowCount } = await neonExecute(
        "update questions set text=$2,options=$3::jsonb,correct_index=$4 where id=$1",
        [data.id, data.text, JSON.stringify(data.options), data.correctIndex],
      );
      if (!rowCount) throw new PublicError("Question not found.");
      return true;
    }),
  );
export const getHostPlayers = createServerFn({ method: "GET" })
  .inputValidator((d) => codeInput.parse(d))
  .handler(({ data }) =>
    safe(async () => {
      await requireAdmin();
      const { rows } = await neonQuery(
        "select p.id,p.student_id,p.name,p.score,(select count(*) from answers a where a.player_id=p.id) as answered from players p join sessions s on s.id=p.session_id where s.code=$1 order by p.score desc,p.started_at,p.id limit 500",
        [data.code],
      );
      return rows.map((r) => ({
        id: String(r["id"]),
        studentId: String(r["student_id"]),
        name: String(r["name"]),
        score: Number(r["score"]),
        answered: Number(r["answered"]),
      }));
    }),
  );
export const removePlayer = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ playerId: z.string().uuid() }).strict().parse(d))
  .handler(({ data }) =>
    safe(async () => {
      await requireAdmin();
      await neonExecute([
        { query: "update sessions set winner_id=null where winner_id=$1", params: [data.playerId] },
        { query: "delete from answers where player_id=$1", params: [data.playerId] },
        { query: "delete from players where id=$1", params: [data.playerId] },
      ]);
      return true;
    }),
  );
export const releaseStudentName = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ studentId: z.string().uuid() }).strict().parse(d))
  .handler(({ data }) =>
    safe(async () => {
      await requireAdmin();
      await neonExecute([
        {
          query:
            "update sessions set winner_id=null where winner_id in (select id from players where student_id=$1)",
          params: [data.studentId],
        },
        {
          query:
            "delete from answers where player_id in (select id from players where student_id=$1)",
          params: [data.studentId],
        },
        { query: "delete from players where student_id=$1", params: [data.studentId] },
        { query: "delete from students where id=$1", params: [data.studentId] },
      ]);
      return true;
    }),
  );
export const getHostSessionLeaderboard = createServerFn({ method: "GET" })
  .inputValidator((d) => codeInput.parse(d))
  .handler(({ data }) =>
    safe(async () => {
      await requireAdmin();
      const { rows } = await neonQuery(
        "select id, winner_id, leaderboard_released from public.sessions where code=$1 limit 1",
        [data.code],
      );
      const s = rows[0];
      if (!s) throw new PublicError("Session not found.");
      const leaders = await sessionLeaderboardRows(
        String(s["id"]),
        s["winner_id"] ? String(s["winner_id"]) : null,
      );
      return {
        leaders,
        leaderboardReleased: Boolean(s["leaderboard_released"]),
      };
    }),
  );
export const getHostGlobalLeaderboard = createServerFn({ method: "GET" }).handler(() =>
  safe(async () => {
    await requireAdmin();
    const [leaders, released] = await Promise.all([
      globalLeaderboardRows(),
      isGlobalLeaderboardReleased(),
    ]);
    return { leaders, globalLeaderboardReleased: released };
  }),
);
export const releaseSessionLeaderboard = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema, released: z.boolean() }).strict().parse(d))
  .handler(({ data }) =>
    safe(async () => {
      await requireAdmin();
      const { rowCount } = await neonExecute(
        "update public.sessions set leaderboard_released=$2, show_leaderboard=$2 where code=$1",
        [data.code, data.released],
      );
      if (!rowCount) throw new PublicError("Session not found.");
      return true;
    }),
  );
export const releaseGlobalLeaderboard = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ released: z.boolean() }).strict().parse(d))
  .handler(({ data }) =>
    safe(async () => {
      await requireAdmin();
      await neonExecute(
        "update public.event_settings set global_leaderboard_released=$1 where id=1",
        [data.released],
      );
      return true;
    }),
  );
export const renameCompany = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ companyId: z.string().uuid(), name: companyNameSchema }).strict().parse(d),
  )
  .handler(({ data }) =>
    safe(async () => {
      await requireAdmin();
      const { rowCount } = await neonExecute("update public.companies set name=$2 where id=$1", [
        data.companyId,
        data.name,
      ]);
      if (!rowCount) throw new PublicError("Company not found.");
      return true;
    }),
  );
export const createCompany = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ name: companyNameSchema }).strict().parse(d))
  .handler(({ data }) =>
    safe(async () => {
      await requireAdmin();
      const { rows } = await neonExecute(
        "insert into public.companies(name) values($1) returning id",
        [data.name],
      );
      const companyId = rows[0]?.["id"] ? String(rows[0]["id"]) : null;
      if (!companyId) throw new PublicError("Could not create company.");
      const inserts = Array.from({ length: MAX_QUESTIONS }, (_, idx) => ({
        query:
          "insert into public.questions(company_id,text,options,correct_index,position) values($1,$2,$3::jsonb,0,$4)",
        params: [
          companyId,
          `${data.name} — Question ${idx + 1}`,
          JSON.stringify(["Option A", "Option B", "Option C", "Option D"]),
          idx + 1,
        ],
      }));
      await neonExecute<NeonBatchResult>(inserts);
      return companyId;
    }),
  );
