import { neon } from "@neondatabase/serverless";

export type Statement = { query: string; params?: unknown[] };
export type NeonResult = {
  rows: Record<string, unknown>[];
  fields: { name: string; dataTypeID: number }[];
  rowCount: number | null;
  command: string;
};
export type NeonBatchResult = { results: NeonResult[] };

type NeonErrorKind =
  | "stale_connection"
  | "endpoint_blocked"
  | "maybe_committed"
  | "too_large"
  | "rate_limited"
  | "unavailable"
  | "duplicate"
  | "input"
  | "statement"
  | "rejected";
type NeonError = Error & { status: number; code?: string | undefined; kind: NeonErrorKind };

const makeSql = (url: string) => neon(url, { fullResults: true });
let _sql: ReturnType<typeof makeSql> | null = null;

export function getRuntimeEnv(name: string): string | undefined {
  const fromProcess = process.env[name];
  if (fromProcess) return fromProcess;
  const fromGlobal = (globalThis as { __env__?: Record<string, unknown> }).__env__?.[name];
  return typeof fromGlobal === "string" && fromGlobal.length > 0 ? fromGlobal : undefined;
}

function db() {
  if (_sql) return _sql;
  const url = getRuntimeEnv("DATABASE_URL");
  if (!url) throw new Error("Missing DATABASE_URL");
  _sql = makeSql(url);
  return _sql;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function toNeonError(err: any, write: boolean): NeonError {
  const code: string | undefined = err?.code;
  const msg = String(err?.message ?? err);
  let kind: NeonErrorKind;
  let status: number;

  if (code === "28P01" || code === "28000" || /Missing DATABASE_URL/i.test(msg)) {
    kind = "stale_connection";
    status = 503;
  } else if (/endpoint (has been disabled|is disabled)/i.test(msg)) {
    kind = "endpoint_blocked";
    status = 503;
  } else if (code === "23505") {
    kind = "duplicate";
    status = 409;
  } else if (/^2[23]/.test(code ?? "")) {
    kind = "input";
    status = 400;
  } else if (code && /^[0-9A-Z]{5}$/.test(code)) {
    kind = "statement"; // any other Postgres error (e.g. 42P01 missing table)
    status = 400;
  } else {
    kind = write ? "maybe_committed" : "unavailable"; // network-level failure
    status = 503;
  }

  return Object.assign(new Error(`Neon ${code ?? ""}: ${msg}`), { status, code, kind });
}

export function neonUserError(err: unknown): { status: number; message: string } {
  switch ((err as Partial<NeonError>)?.kind) {
    case "stale_connection":
      return { status: 503, message: "The database connection no longer works. Check DATABASE_URL." };
    case "endpoint_blocked":
      return { status: 503, message: "The database is not available right now. Check it in Neon." };
    case "maybe_committed":
      return { status: 503, message: "The change may have been saved. Refresh to check before trying again." };
    case "too_large":
      return { status: 413, message: "This request or its result is too large. Narrow it and try again." };
    case "rate_limited":
      return { status: 429, message: "The database is busy. Try again in a moment." };
    case "unavailable":
      return { status: 503, message: "The database is temporarily unavailable. Try again in a moment." };
    case "duplicate":
      return { status: 409, message: "This action has already been recorded." };
    case "input":
      return { status: 400, message: "The database rejected these values. Check the input and try again." };
    default:
      return { status: 500, message: "The database request could not be completed." };
  }
}

async function run<T>(query: string | Statement[], params: unknown[]): Promise<T> {
  const sql = db();
  if (typeof query === "string") {
    return (await sql.query(query, params)) as unknown as T;
  }
  // batch = one transaction
  const results = await sql.transaction((txn) =>
    query.map((s) => txn.query(s.query, s.params ?? [])),
  );
  return { results } as unknown as T;
}

export async function neonQuery<T = NeonResult>(
  query: string | Statement[],
  params: unknown[] = [],
  _headers: Record<string, string> = {},
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run<T>(query, params);
    } catch (err) {
      const e = toNeonError(err, false);
      if (e.kind === "unavailable" && attempt < 4) {
        await sleep(500 * 2 ** (attempt - 1));
        continue;
      }
      throw e;
    }
  }
}

export async function neonExecute<T = NeonResult>(
  query: string | Statement[],
  params: unknown[] = [],
  _headers: Record<string, string> = {},
): Promise<T> {
  try {
    return await run<T>(query, params);
  } catch (err) {
    throw toNeonError(err, true); // no retry on writes
  }
}