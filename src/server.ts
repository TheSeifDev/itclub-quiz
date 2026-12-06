import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(
  response: Response,
  request: Request,
): Promise<Response> {
  if (response.status < 500) return response;
  if (isRequestAborted(request)) return abortedResponse();
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  let body: string;
  try {
    body = await response.clone().text();
  } catch (error) {
    if (isRequestAborted(request) || isAbortError(error)) return abortedResponse();
    console.error(error);
    return response;
  }
  if (!isH3SwallowedErrorBody(body)) return response;

  const captured = consumeLastCapturedError();
  // A client disconnect (e.g. navigation, cancelled fetch, skipped media) surfaces
  // here as "Error: aborted". That is a normal cancellation, not a server fault, so
  // never render a noisy 500 page for it.
  if (isAbortError(captured)) return abortedResponse();

  console.error(captured ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

// 499 "Client Closed Request": the socket is already gone, so an empty body avoids
// ERR_STREAM_WRITE_AFTER_END / double-write when the runtime flushes the response.
const ABORTED_STATUS = 499;

function isRequestAborted(request: Request): boolean {
  try {
    return request.signal.aborted;
  } catch {
    return false;
  }
}

function isAbortError(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== "object" || depth > 5) return false;
  const candidate = error as {
    name?: unknown;
    code?: unknown;
    message?: unknown;
    cause?: unknown;
  };
  if (candidate.name === "AbortError" || candidate.name === "TimeoutError") return true;
  if (
    candidate.code === "ABORT_ERR" ||
    candidate.code === "ECONNRESET" ||
    candidate.code === "ERR_STREAM_PREMATURE_CLOSE"
  ) {
    return true;
  }
  if (
    typeof candidate.message === "string" &&
    /\b(aborted|abort|cancell?ed)\b/i.test(candidate.message)
  ) {
    return true;
  }
  return isAbortError(candidate.cause, depth + 1);
}

function abortedResponse(): Response {
  return withSecurityHeaders(new Response(null, { status: ABORTED_STATUS }));
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; "),
};

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(name)) {
      headers.set(name, value);
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      if (env && typeof env === "object") {
        const g = globalThis as { __env__?: Record<string, unknown> };
        g.__env__ = { ...g.__env__, ...(env as Record<string, unknown>) };
      }
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      if (isRequestAborted(request)) return abortedResponse();
      return withSecurityHeaders(await normalizeCatastrophicSsrResponse(response, request));
    } catch (error) {
      // A cancelled client request must not be logged or answered as a 500.
      if (isRequestAborted(request) || isAbortError(error)) return abortedResponse();
      console.error(error);
      return withSecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      );
    }
  },
};
