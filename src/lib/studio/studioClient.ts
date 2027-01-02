// src/lib/studio/studioClient.ts
// ─────────────────────────────────────────────────────────────────────────────
// Single authoritative API client for the CEJ Studio workspaces.
//
// Policy (audited in docs/studio/CEJ_STUDIO_ARCHITECTURE_AUDIT.md §1):
//   · GET    → bounded 3× retry with exponential backoff on 5xx / network
//   · PUT    → no automatic retry (application-level side effects: audit rows,
//              concurrent updates, stale payloads)
//   · POST   → no automatic retry
//   · PATCH  → no automatic retry
//   · DELETE → no automatic retry
//
// The 401 → single-flight token refresh path is preserved for GETs.
// Mutations that hit 401 are NOT retried; the refresh + redirect is delegated
// to the browser-level session handler.
//
// Envelope: every studio API route returns `{ success, data?, error?, message? }`.
// The client unwraps one level and throws `StudioError` on application-level
// failure so workspaces never silently render a bad envelope as an empty state.
// ─────────────────────────────────────────────────────────────────────────────
import { useAuthStore } from "@/stores/authStore";
import { singleFlightRefresh } from "@/lib/auth-refresh";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";

export interface StudioEnvelope<T> {
  success: boolean;
  data?: T;
  /** Machine-readable error code from `fail(code, …)` */
  error?: string;
  /** Human-readable error message from `fail(code, message, …)` */
  message?: string;
  /** Optional structured detail payload */
  details?: unknown;
}

export class StudioError extends Error {
  /** Machine-readable error code, e.g. "BOARD_CONFLICT", "FORBIDDEN". */
  code: string;
  /** HTTP status (0 when the error is a network/timeout error). */
  status: number;
  /** `true` when the server sent an explicit 409 conflict envelope. */
  isConflict: boolean;
  /** Server-provided structured detail (e.g. `{ serverVersion }` on 409). */
  details?: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.name = "StudioError";
    this.code = code;
    this.status = status;
    this.details = details;
    this.isConflict = status === 409;
  }
}

export type StudioMethod = "GET" | "PUT" | "POST" | "PATCH" | "DELETE";

const SAFE_METHODS: ReadonlySet<StudioMethod> = new Set(["GET"]);
const MUTATION_MAX_ATTEMPTS = 1;
const GET_MAX_ATTEMPTS = 3;
const DEFAULT_TIMEOUT_MS = 30_000;
const RETRY_BACKOFF_BASE_MS = 500;

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function backoffMs(attempt: number): number {
  // attempt is 1-based here (the next attempt about to be made)
  return RETRY_BACKOFF_BASE_MS * Math.pow(2, attempt - 1) + Math.random() * 200;
}

function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const { token, user } = useAuthStore.getState();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (user?.currentSessionToken) headers["X-Session-Token"] = user.currentSessionToken;
  // Correlation ID for end-to-end traceability (frontend -> backend -> DB).
  // Mint per-request; the backend logs it under `request_id` so operators can
  // trace a frontend studio call to the exact backend operation.
  const existing = typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `req-${Date.now().toString(36)}`;
  headers["X-Request-ID"] = existing;
  return headers;
}

/**
 * Perform a single HTTP call. No retry logic here — callers decide whether
 * to retry. `signal` is merged with the internal timeout controller so the
 * caller can abort on unmount while the timeout still fires.
 */
async function singleAttempt(
  url: string,
  init: { method: StudioMethod; body?: string; signal?: AbortSignal; headers?: Record<string, string> },
  timeoutMs: number
): Promise<Response> {
  // If the caller's signal is already aborted, do NOT issue the HTTP call.
  // Throwing here is the "propagate abort" path; the retry loop catches it
  // and re-throws immediately without an additional attempt.
  if (init.signal?.aborted) {
    throw new DOMException("The operation was aborted.", "AbortError");
  }

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (init.signal && !init.signal.aborted) {
    init.signal.addEventListener("abort", onAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchWithTimeout(
      url,
      {
        method: init.method,
        headers: { ...authHeaders(), ...init.headers },
        body: init.body,
        signal: controller.signal,
      },
      timeoutMs
    );
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", onAbort);
  }
}

/**
 * One studio API call with the audited retry policy:
 *   – GET: up to 3 attempts, exponential backoff on 5xx and on fetch errors
 *   – mutation: exactly 1 attempt; any 5xx or fetch error is surfaced
 *     immediately (no retry that could duplicate an audit row or write a
 *     stale board on top of a newer version)
 *
 * On 401 the single-flight refresh is attempted once; on failure the caller's
 * browser session handler owns the redirect-to-login.
 *
 * Envelope: a `200` body with `success === false` throws `StudioError` with
 * the application error code so the UI can show a specific cause. A `409`
 * with `error === "BOARD_CONFLICT"` throws a `StudioError` where `isConflict`
 * is true and `details` carries `{ serverVersion }`.
 */
export async function studioFetch<T>(
  url: string,
  init?: {
    method?: StudioMethod;
    body?: unknown;
    signal?: AbortSignal;
    timeoutMs?: number;
    headers?: Record<string, string>;
  }
): Promise<T> {
  const method = init?.method ?? "GET";
  const isSafe = SAFE_METHODS.has(method);
  const maxAttempts = isSafe ? GET_MAX_ATTEMPTS : MUTATION_MAX_ATTEMPTS;
  const timeoutMs = init?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const body = init?.body !== undefined ? JSON.stringify(init.body) : undefined;
  const extraHeaders = init?.headers ?? {};

  let lastError: StudioError | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let res: Response;
    try {
      res = await singleAttempt(url, {
        method,
        body,
        signal: init?.signal,
        headers: extraHeaders,
      }, timeoutMs);
    } catch (err) {
      if (isAbort(err) || (init?.signal?.aborted ?? false)) {
        // The component unmounted / the caller cancelled. Propagate so the
        // caller can stop updating state; do NOT treat as a retryable failure.
        throw err;
      }
      lastError = new StudioError("NETWORK", err instanceof Error ? err.message : "network error", 0);
      if (attempt < maxAttempts) {
        await delay(backoffMs(attempt));
        continue;
      }
      throw lastError;
    }

    // 401 → one single-flight token refresh, then retry once.
    // Only done for safe methods; a mutated 401 means the session died mid-write
    // and the caller's browser session handler owns the redirect.
    if (res.status === 401 && isSafe) {
      try {
        await singleFlightRefresh();
      } catch {
        /* fall through — use the current token state */
      }
      if (attempt < maxAttempts) {
        await delay(backoffMs(attempt));
        continue;
      }
    }

    // 304 Not Modified — the route returned "unchanged"; treat as success with
    // no payload. (See useApi's existing 304 handling for the same contract.)
    if (res.status === 304) return undefined as T;

    const contentType = res.headers.get("content-type") ?? "";
    const parsed = contentType.includes("application/json")
      ? ((await res.json().catch(() => null)) as StudioEnvelope<T> | T | null)
      : null;

    // Non-OK responses: prefer the envelope's `error` code + `message` over
    // the bare HTTP status so the UI can show a specific cause.
    if (!res.ok) {
      const env = parsed as StudioEnvelope<T> | null;
      const code =
        env && typeof env.error === "string"
          ? env.error
          : typeof parsed === "object" && "error" in (parsed as object)
            ? String((parsed as { error: unknown }).error)
            : `HTTP_${res.status}`;
      const message =
        env?.message ??
        (typeof env?.error === "string" ? env.error : undefined) ??
        `HTTP ${res.status}`;
      const details = env?.details;
      lastError = new StudioError(code, message, res.status, details);
      // Mutations are never retried (bounded by the loop above).
      if (res.status >= 500 && isSafe && attempt < maxAttempts) {
        await delay(backoffMs(attempt));
        continue;
      }
      throw lastError;
    }

    // OK response. Unwrap the envelope only when the server used one — a body
    // that has no `success` key is returned as-is (legacy routes).
    const env = parsed as StudioEnvelope<T> | null;
    if (env && typeof env === "object" && "success" in env) {
      if (env.success === false) {
        const code = typeof env.error === "string" ? env.error : "APPLICATION_ERROR";
        const message = env.message ?? env.error ?? "Application error";
        throw new StudioError(code, message, res.status, env.details);
      }
      return env.data as T;
    }
    return parsed as T;
  }

  // Unreachable — the loop above either returned or threw.
  throw lastError ?? new StudioError("UNKNOWN", "unknown error", 0);
}

// ── In-flight GET deduplication ────────────────────────────────────────────
// Two concurrent identical GETs share one fetch. The cache is keyed on
// `${url}|${method}` (GETs only — mutations are never deduplicated).
// `studioInvalidate` removes a specific key so a mutation can force a fresh
// read on the next call.

const getCache = new Map<string, Promise<unknown>>();

export function studioInvalidate(url: string, method: StudioMethod = "GET"): void {
  getCache.delete(`${url}|${method}`);
}

/**
 * `studioFetch` variant that deduplicates concurrent GETs. Mutations bypass
 * the cache entirely (call `studioFetch` directly for them).
 */
export async function studioGet<T>(url: string, init?: { signal?: AbortSignal; timeoutMs?: number }): Promise<T> {
  const key = `${url}|GET`;
  const existing = getCache.get(key);
  if (existing) return existing as Promise<T>;
  const promise = studioFetch<T>(url, { method: "GET", ...init }).finally(() => {
    getCache.delete(key);
  });
  getCache.set(key, promise);
  return promise;
}
