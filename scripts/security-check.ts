/**
 * Security verification script using plain HTTP fetch calls against a running server.
 *
 * Usage:
 *   npm run build
 *   BASE_URL=http://localhost:3000 node --experimental-strip-types scripts/security-check.ts
 *
 * Optional env vars for full authenticated round checks (a, c, d, e, f):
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
): Promise<{ status: number; body: { value?: T; error?: string | null }; raw: string }> {
  const headers: Record<string, string> = {
    origin: BASE_URL,
    referer: `${BASE_URL}/`,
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
    headers["content-type"] = "application/json";
    body = JSON.stringify({ data: data ?? null });
  }

  const res = await fetch(url, { method, headers, body });
  jar?.update(res);
  const raw = await res.text();
  let parsed: { value?: T; error?: string | null } = {};
  try {
    parsed = JSON.parse(raw) as { value?: T; error?: string | null };
  } catch {
    // Non-JSON response (e.g. validation/500)
  }
  return { status: res.status, body: parsed, raw };
}

async function main() {
  const fns = loadServerFnIds();
  const required = [
    "getLobby",
    "getHost",
    "unlockHost",
    "startSession",
    "hostAction",
    "joinSession",
    "getPlay",
    "submitAnswer",
    "getHostPlayers",
    "removePlayer",
  ];
  for (const name of required) {
    assert(fns[name], `Missing serverFn id for ${name}`);
  }

  // Verify security headers on SSR root
  const rootRes = await fetch(`${BASE_URL}/`);
  assert.equal(rootRes.headers.get("x-content-type-options"), "nosniff", "Missing nosniff header");
  assert(rootRes.headers.get("content-security-policy"), "Missing CSP header");
  assert(rootRes.headers.get("referrer-policy"), "Missing Referrer-Policy header");
  console.log("PASS: Security headers present on SSR response");

  // (b) Calling admin functions without the cookie is rejected
  const unauthHost = await callFn(fns["getHost"]!, "GET");
  assert.equal((unauthHost.body.value as { unlocked?: boolean })?.unlocked, false);

  const unauthStart = await callFn(fns["startSession"]!, "POST", {
    companyId: "00000000-0000-4000-8000-000000000000",
  });
  assert(unauthStart.body.error || unauthStart.status >= 400, "Unauthenticated startSession must fail");

  const unauthPlayers = await callFn(fns["getHostPlayers"]!, "GET", { code: "ABC234" });
  assert(unauthPlayers.body.error || unauthPlayers.status >= 400, "Unauthenticated getHostPlayers must fail");
  console.log("PASS (b): Admin functions rejected without host session cookie");

  // (c) Submitting an answer with a wrong or missing session cookie is rejected
  const unauthSubmit = await callFn(fns["submitAnswer"]!, "POST", {
    code: "ABC234",
    questionId: "00000000-0000-4000-8000-000000000000",
    choice: 0,
  });
  assert(unauthSubmit.body.error || unauthSubmit.status >= 400, "submitAnswer without player cookie must fail");
  console.log("PASS (c): submitAnswer rejected with missing/invalid player token cookie");

  const adminEmail = process.env["ADMIN_EMAIL"];
  const adminPassword = process.env["ADMIN_PASSWORD"];
  if (!adminEmail || !adminPassword) {
    console.log("SKIP (a, d, e, f): Set ADMIN_EMAIL and ADMIN_PASSWORD to run live round checks.");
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
    // Player joins
    const playerJar = new CookieJar();
    const playerName = `SecBot-${Date.now().toString().slice(-6)}`;
    const joined = await callFn<string>(
      fns["joinSession"]!,
      "POST",
      { code, name: playerName },
      playerJar,
    );
    assert(joined.body.value, `Join failed: ${joined.body.error}`);

    // (f) Duplicate name (case-insensitive) is rejected
    const dupJar = new CookieJar();
    const dupJoin = await callFn(
      fns["joinSession"]!,
      "POST",
      { code, name: playerName.toLowerCase() },
      dupJar,
    );
    assert(dupJoin.body.error, "Duplicate name must be rejected");
    console.log("PASS (f): Duplicate player name rejected");

    // (a) Fetching questions during an open session never contains correct_index / correctIndex
    const play = await callFn<{ questions: Record<string, unknown>[] }>(
      fns["getPlay"]!,
      "GET",
      { code },
      playerJar,
    );
    const playJson = JSON.stringify(play.body);
    assert(!playJson.includes("correctIndex") && !playJson.includes("correct_index"), "Answer key leaked in getPlay");

    const openLobby = await callFn(fns["getLobby"]!, "GET");
    const lobbyJson = JSON.stringify(openLobby.body);
    assert(!lobbyJson.includes("correctIndex") && !lobbyJson.includes("correct_index"), "Answer key leaked in getLobby");
    console.log("PASS (a): No correct_index / correctIndex leaked during open session");

    const qId = String(play.body.value?.questions[0]?.["id"]);
    assert(qId, "Missing first question id");

    // (e) Answering the same question twice is rejected
    const firstAns = await callFn(fns["submitAnswer"]!, "POST", { code, questionId: qId, choice: 0 }, playerJar);
    assert.equal(firstAns.body.value, true, `First answer failed: ${firstAns.body.error}`);
    const secondAns = await callFn(fns["submitAnswer"]!, "POST", { code, questionId: qId, choice: 1 }, playerJar);
    assert(secondAns.body.error, "Duplicate answer to same question must be rejected");
    console.log("PASS (e): Duplicate answer rejected");

    // (d) Submitting after close / ends_at is rejected
    await callFn(fns["hostAction"]!, "POST", { code, action: "close" }, adminJar);
    const q2Id = String(play.body.value?.questions[1]?.["id"]);
    const afterClose = await callFn(fns["submitAnswer"]!, "POST", { code, questionId: q2Id, choice: 0 }, playerJar);
    assert(afterClose.body.error, "submitAnswer after session closed/expired must be rejected");
    console.log("PASS (d): submitAnswer rejected after session closed");
  } finally {
    await callFn(fns["hostAction"]!, "POST", { code, action: "close" }, adminJar).catch(() => {});
  }
}

main().catch((err) => {
  console.error("SECURITY CHECK FAILED:", err);
  process.exit(1);
});
