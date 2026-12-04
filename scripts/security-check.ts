/**
 * Security verification script using plain HTTP fetch calls against a running server.
 *
 * Usage:
 *   npm run build
 *   BASE_URL=http://localhost:3000 node --experimental-strip-types scripts/security-check.ts
 *
 * Optional env vars for full authenticated round checks:
 *   ADMIN_EMAIL=admin@itclub.com ADMIN_PASSWORD=...
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const BASE_URL = (process.env["BASE_URL"] || "http://localhost:3000").replace(/\/$/, "");

function loadServerFnIds(): Record<string, string> {
  const serverDir = join(process.cwd(), ".output", "server");
  const resolverFile = readdirSync(serverDir).find((f) =>
    f.includes("tanstack-start-server-fn-resolver"),
  );
  if (!resolverFile) {
    throw new Error("Resolver manifest not found in .output/server. Run `npm run build` first.");
  }
  const src = readFileSync(join(serverDir, resolverFile), "utf8");
  const ids: Record<string, string> = {};
  const regex = /"([0-9a-f]{64})":\s*\{\s*functionName:\s*"([a-zA-Z0-9_]+)_createServerFn_handler"/g;
  for (const match of src.matchAll(regex)) {
    const [, id, fnName] = match;
    if (id && fnName) ids[fnName] = id;
  }
  return ids;
}

class CookieJar {
  private cookies = new Map<string, string>();

  update(res: Response) {
    const setCookies =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : ([res.headers.get("set-cookie")].filter(Boolean) as string[]);
    for (const raw of setCookies) {
      const pair = raw.split(";")[0];
      const eq = pair?.indexOf("=");
      if (pair && eq && eq > 0) {
        const name = pair.slice(0, eq).trim();
        const val = pair.slice(eq + 1).trim();
        if (val) this.cookies.set(name, val);
        else this.cookies.delete(name);
      }
    }
  }

  header(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }
}

async function callFn<T = unknown>(
  fnId: string,
  method: "GET" | "POST",
  data?: unknown,
  jar?: CookieJar,
  extraHeaders?: Record<string, string>,
): Promise<{ status: number; body: { value?: T; error?: string | null }; raw: string }> {
  const headers: Record<string, string> = {
    origin: BASE_URL,
    referer: `${BASE_URL}/`,
    ...extraHeaders,
  };
  if (jar) {
    const cookie = jar.header();
    if (cookie) headers["cookie"] = cookie;
  }

  let url = `${BASE_URL}/_serverFn/${fnId}`;
  let body: string | undefined;
  if (method === "GET") {
    if (data !== undefined) {
      url += `?payload=${encodeURIComponent(JSON.stringify({ data }))}`;
    }
  } else {
    headers["content-type"] = extraHeaders?.["content-type"] ?? "application/json";
    body = JSON.stringify({ data: data ?? null });
  }

  const res = await fetch(url, { method, headers, body });
  jar?.update(res);
  const raw = await res.text();
  let parsed: { value?: T; error?: string | null } = {};
  try {
    parsed = JSON.parse(raw) as { value?: T; error?: string | null };
  } catch {
    // Non-JSON response
  }
  return { status: res.status, body: parsed, raw };
}

async function assertCleanSsrHtml(path: string) {
  const res = await fetch(`${BASE_URL}${path}`);
  const html = await res.text();
  assert(!html.includes("correctIndex") && !html.includes("correct_index"), `Answer key leaked in SSR HTML at ${path}`);
  assert(!html.includes("DATABASE_URL") && !html.includes("SESSION_SECRET"), `Env name leaked in SSR HTML at ${path}`);
}

async function main() {
  const fns = loadServerFnIds();
  for (const name of [
    "getLobby",
    "getSession",
    "getHost",
    "unlockHost",
    "startSession",
    "hostAction",
    "getStudentStatus",
    "joinSession",
    "getPlay",
    "submitAnswer",
    "updateQuestion",
    "getHostPlayers",
    "removePlayer",
    "releaseStudentName",
    "getHostSessionLeaderboard",
    "getHostGlobalLeaderboard",
    "releaseSessionLeaderboard",
    "releaseGlobalLeaderboard",
  ]) {
    assert(fns[name], `Missing serverFn id for ${name}`);
  }

  // 1. Security headers + SSR view-source check on / and /event
  const rootRes = await fetch(`${BASE_URL}/`);
  assert.equal(rootRes.headers.get("x-content-type-options"), "nosniff", "Missing nosniff header");
  assert(rootRes.headers.get("content-security-policy"), "Missing CSP header");
  assert(rootRes.headers.get("referrer-policy"), "Missing Referrer-Policy header");
  await assertCleanSsrHtml("/");
  await assertCleanSsrHtml("/event");
  console.log("PASS: Security headers present & SSR HTML clean on / and /event");

  // 2. Forged Origin header on mutating POST call rejected by CSRF middleware
  const forgedOrigin = await callFn(
    fns["joinSession"]!,
    "POST",
    { code: "ABC234", name: "EvilUser" },
    undefined,
    { origin: "https://evil.example", referer: "https://evil.example/" },
  );
  assert(forgedOrigin.status >= 400 || forgedOrigin.body.error, "Forged Origin must be rejected");
  console.log(`PASS: Forged Origin rejected (status ${forgedOrigin.status})`);

  // 3. Unexpected Content-Type on mutating POST rejected
  const badContentType = await callFn(
    fns["joinSession"]!,
    "POST",
    { code: "ABC234", name: "TextPlainUser" },
    undefined,
    { "content-type": "text/plain" },
  );
  assert.equal(badContentType.status, 415, `Expected 415 for text/plain, got ${badContentType.status}`);
  console.log("PASS: Unexpected Content-Type rejected (415)");

  // 4. Oversized payload (>64 KB) rejected
  const bigRes = await fetch(`${BASE_URL}/_serverFn/${fns["joinSession"]!}`, {
    method: "POST",
    headers: {
      origin: BASE_URL,
      referer: `${BASE_URL}/`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ data: { code: "ABC234", name: "A".repeat(70 * 1024) } }),
  });
  assert(bigRes.status === 413 || bigRes.status >= 400, `Oversized payload must be rejected, got ${bigRes.status}`);
  console.log(`PASS: Oversized payload rejected (status ${bigRes.status})`);

  // 5. Admin calls without cookie rejected
  const unauthHost = await callFn(fns["getHost"]!, "GET");
  assert.equal((unauthHost.body.value as { unlocked?: boolean })?.unlocked, false);
  for (const [fnName, payload] of [
    ["startSession", { companyId: "00000000-0000-4000-8000-000000000000" }],
    ["hostAction", { code: "ABC234", action: "close" }],
    ["removePlayer", { playerId: "00000000-0000-4000-8000-000000000000" }],
    ["releaseStudentName", { studentId: "00000000-0000-4000-8000-000000000000" }],
    ["releaseSessionLeaderboard", { code: "ABC234", released: true }],
    ["releaseGlobalLeaderboard", { released: true }],
  ] as const) {
    const res = await callFn(fns[fnName]!, "POST", payload);
    assert(res.body.error || res.status >= 400, `Unauthenticated ${fnName} must fail`);
  }
  const unauthPlayers = await callFn(fns["getHostPlayers"]!, "GET", { code: "ABC234" });
  assert(unauthPlayers.body.error || unauthPlayers.status >= 400, "Unauthenticated getHostPlayers must fail");
  const unauthSessionLb = await callFn(fns["getHostSessionLeaderboard"]!, "GET", { code: "ABC234" });
  assert(unauthSessionLb.body.error || unauthSessionLb.status >= 400, "Unauthenticated getHostSessionLeaderboard must fail");
  const unauthGlobalLb = await callFn(fns["getHostGlobalLeaderboard"]!, "GET");
  assert(unauthGlobalLb.body.error || unauthGlobalLb.status >= 400, "Unauthenticated getHostGlobalLeaderboard must fail");
  console.log("PASS: All admin functions (including leaderboard endpoints) rejected without host cookie");

  // 6. submitAnswer with missing/invalid cookie rejected
  const unauthSubmit = await callFn(fns["submitAnswer"]!, "POST", {
    code: "ABC234",
    questionId: "00000000-0000-4000-8000-000000000000",
    choice: 0,
  });
  assert(unauthSubmit.body.error || unauthSubmit.status >= 400, "submitAnswer without cookie must fail");
  console.log("PASS: submitAnswer rejected without player session cookie");

  const adminEmail = process.env["ADMIN_EMAIL"];
  const adminPassword = process.env["ADMIN_PASSWORD"];
  if (!adminEmail || !adminPassword) {
    console.log("SKIP (live round attacks): Set ADMIN_EMAIL and ADMIN_PASSWORD to run live DB/race checks.");
    return;
  }

  const adminJar = new CookieJar();
  const login = await callFn(
    fns["unlockHost"]!,
    "POST",
    { email: adminEmail, password: adminPassword },
    adminJar,
  );
  assert.equal(login.body.value, true, `Admin login failed: ${login.body.error ?? login.raw}`);

  const lobby = await callFn<{ companies: { id: string; questionCount: number }[] }>(
    fns["getLobby"]!,
    "GET",
  );
  const company = lobby.body.value?.companies.find((c) => c.questionCount === 10);
  assert(company, "No company with 10 questions found");

  const started = await callFn<string>(fns["startSession"]!, "POST", { companyId: company.id }, adminJar);
  const code = started.body.value;
  assert(code && /^[A-Z0-9]{6}$/.test(code), "Failed to start test session");

  try {
    // View-source / SSR HTML check on open round pages
    await assertCleanSsrHtml(`/join/${code}`);
    await assertCleanSsrHtml(`/leaderboard/${code}`);
    console.log("PASS: SSR HTML clean on /join and /leaderboard during open round");

    // Invalid state transitions while open
    const badReveal = await callFn(fns["hostAction"]!, "POST", { code, action: "reveal" }, adminJar);
    assert(badReveal.body.error, "Reveal while session is open must be rejected");
    const badNext = await callFn(fns["hostAction"]!, "POST", { code, action: "next" }, adminJar);
    assert(badNext.body.error, "Next while session is open must be rejected");
    console.log("PASS: Invalid state transitions rejected");

    // Multiple players sharing one NAT IP (>10 in a burst) can join without hitting a tight IP cap
    for (let i = 1; i <= 12; i++) {
      const natJar = new CookieJar();
      const natJoin = await callFn<string>(
        fns["joinSession"]!,
        "POST",
        { code, name: `NatUser${i}-${Date.now().toString().slice(-4)}` },
        natJar,
      );
      assert(natJoin.body.value, `Shared-IP join #${i} should succeed: ${natJoin.body.error}`);
    }
    console.log("PASS: Shared-IP burst joins (12 players) allowed under 300/min cap");

    // Player joins
    const playerJar = new CookieJar();
    const playerName = `SecBot-${Date.now().toString().slice(-6)}`;
    const joined = await callFn<string>(fns["joinSession"]!, "POST", { code, name: playerName }, playerJar);
    assert(joined.body.value, `Join failed: ${joined.body.error}`);

    // Duplicate name (case-insensitive) rejected across the event (even without cookie)
    const dupJar = new CookieJar();
    const dupJoin = await callFn(
      fns["joinSession"]!,
      "POST",
      { code, name: playerName.toLowerCase() },
      dupJar,
    );
    assert(dupJoin.body.error, "Duplicate name must be rejected");
    console.log("PASS: Duplicate player name rejected");

    // Public endpoints must return empty leaders/globalLeaders before host releases them
    const preReleaseSession = await callFn<{ leaders: unknown[]; globalLeaders: unknown[]; leaderboardReleased: boolean }>(
      fns["getSession"]!,
      "GET",
      { code },
    );
    assert.equal(preReleaseSession.body.value?.leaderboardReleased, false);
    assert.equal(preReleaseSession.body.value?.leaders.length, 0, "Public getSession leaked leaders before release");
    console.log("PASS: Public getSession hides rankings before release");

    // Token from this session cannot act on another session code
    const otherCode = code === "ZZZZZ9" ? "ZZZZZ8" : "ZZZZZ9";
    const crossSessionPlay = await callFn(fns["getPlay"]!, "GET", { code: otherCode }, playerJar);
    assert(crossSessionPlay.body.error, "Cross-session getPlay must fail");
    const crossSessionSubmit = await callFn(
      fns["submitAnswer"]!,
      "POST",
      { code: otherCode, questionId: "00000000-0000-4000-8000-000000000000", choice: 0 },
      playerJar,
    );
    assert(crossSessionSubmit.body.error, "Cross-session submitAnswer must fail");
    console.log("PASS: Cross-session token rejected");

    // Fetching questions during open session never contains correct_index
    const play = await callFn<{ questions: Record<string, unknown>[] }>(
      fns["getPlay"]!,
      "GET",
      { code },
      playerJar,
    );
    const playJson = JSON.stringify(play.body);
    assert(!playJson.includes("correctIndex") && !playJson.includes("correct_index"), "Answer key leaked in getPlay");
    const qId = String(play.body.value?.questions[0]?.["id"]);
    assert(qId, "Missing first question id");
    console.log("PASS: No correct_index leaked in getPlay");

    // 20 parallel duplicate answers for the same question -> exactly 1 succeeds, returning only { isCorrect, points }!
    const parallel = await Promise.all(
      Array.from({ length: 20 }, () =>
        callFn<{ isCorrect: boolean; points: number }>(
          fns["submitAnswer"]!,
          "POST",
          { code, questionId: qId, choice: 0 },
          playerJar,
        ),
      ),
    );
    const winningReplies = parallel.filter((r) => r.body.value && typeof r.body.value.isCorrect === "boolean");
    assert.equal(winningReplies.length, 1, `Expected exactly 1 success out of 20 parallel submits, got ${winningReplies.length}`);
    const ansKeys = Object.keys(winningReplies[0]!.body.value!).sort();
    assert.deepEqual(ansKeys, ["isCorrect", "points"], `Unexpected keys in submitAnswer: ${ansKeys.join(",")}`);
    console.log("PASS: 20 parallel duplicate answers -> 1 scored, returns only { isCorrect, points }");

    // Start second session with another company -> same student cookie joins with one tap (no name)
    const companies = lobby.body.value?.companies.filter((c) => c.questionCount === 10) ?? [];
    if (companies.length >= 2) {
      const secondCompany = companies.find((c) => c.id !== company.id)!;
      const secondStart = await callFn<string>(fns["startSession"]!, "POST", { companyId: secondCompany.id }, adminJar);
      const code2 = secondStart.body.value!;
      const statusCheck = await callFn<{ id: string; name: string } | null>(fns["getStudentStatus"]!, "GET", undefined, playerJar);
      assert.equal(statusCheck.body.value?.name, playerName, "getStudentStatus should recognize returning student");
      const oneTapJoin = await callFn<string>(fns["joinSession"]!, "POST", { code: code2 }, playerJar);
      assert(oneTapJoin.body.value, `One-tap rejoin failed: ${oneTapJoin.body.error}`);
      await callFn(fns["hostAction"]!, "POST", { code: code2, action: "close" }, adminJar);
      console.log("PASS: Returning student cookie reuses student across sessions with one tap");
    }

    // Close round -> submitAnswer rejected
    await callFn(fns["hostAction"]!, "POST", { code, action: "close" }, adminJar);
    const q2Id = String(play.body.value?.questions[1]?.["id"]);
    const afterClose = await callFn(fns["submitAnswer"]!, "POST", { code, questionId: q2Id, choice: 0 }, playerJar);
    assert(afterClose.body.error, "submitAnswer after close must be rejected");
    console.log("PASS: submitAnswer rejected after session closed");
  } finally {
    await callFn(fns["hostAction"]!, "POST", { code, action: "close" }, adminJar).catch(() => { });
  }
}

main().catch((err) => {
  console.error("SECURITY CHECK FAILED:", err);
  process.exit(1);
});
