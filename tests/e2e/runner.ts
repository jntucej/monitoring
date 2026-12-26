// tests/e2e/runner.ts — test engine with INDEPENDENT DB verification.
//
// A test case asserts BOTH:
//   1. HTTP response (status / body shape)
//   2. DB state after the mutation (row exists, status transitioned, count
//      changed) — via a SEPARATE db connection, never the app's response.
//
// 200 + no DB effect = FAILURE (the false-positive the programme must kill).
//
// Status model:
//   verified  — HTTP + DB checks both passed
//   failed    — a check failed (with the offending assertion recorded)
//   blocked   — cannot run in this environment (needs step-up, live device,
//               real OTP…) — recorded with reason, EXCLUDED from coverage %
//   not-tested — no test case written yet (excluded from coverage %)

import { db, dbOne } from "./db";

export type CaseStatus = "verified" | "failed" | "blocked" | "not-tested";

export interface TestResult {
  id: string;
  module: string;
  name: string;
  status: CaseStatus;
  /** HTTP evidence */
  http?: { method: string; path: string; status: number; body?: unknown };
  /** DB evidence (the independent check) */
  db?: { check: string; expected: string; actual: string; pass: boolean };
  /** why blocked / failed */
  detail?: string;
  durationMs: number;
}

export interface DbCheck {
  check: string;
  expected: string;
  actual: string;
  pass: boolean;
  run: () => Promise<{ actual: string; pass: boolean }>;
}

export interface TestCase {
  id: string;
  module: string;
  name: string;
  /** optional: skip if env can't satisfy (returns block reason) */
  precheck?: () => Promise<string | null>;
  /** the mutation / action. Returns HTTP evidence. */
  action: () => Promise<{ method: string; path: string; status: number; body?: unknown }>;
  /** independent DB assertion(s). Each must pass for the case to be verified. */
  verify: () => Promise<DbCheck[]>;
}

export async function runCase(tc: TestCase): Promise<TestResult> {
  const t0 = Date.now();
  // precheck → blocked
  if (tc.precheck) {
    const block = await tc.precheck();
    if (block) {
      return {
        id: tc.id, module: tc.module, name: tc.name,
        status: "blocked", detail: block, durationMs: Date.now() - t0,
      };
    }
  }
  // act
  let http;
  try {
    http = await tc.action();
  } catch (e) {
    return {
      id: tc.id, module: tc.module, name: tc.name,
      status: "failed",
      detail: `action threw: ${e instanceof Error ? e.message : String(e)}`,
      durationMs: Date.now() - t0,
    };
  }
  // verify (independent DB)
  let checks: DbCheck[] = [];
  try {
    checks = await tc.verify();
  } catch (e) {
    return {
      id: tc.id, module: tc.module, name: tc.name,
      status: "failed",
      http: { method: http.method, path: http.path, status: http.status, body: http.body },
      detail: `verify threw: ${e instanceof Error ? e.message : String(e)}`,
      durationMs: Date.now() - t0,
    };
  }
  const dbPass = checks.every((c) => c.pass);
  const httpOk = http.status >= 200 && http.status < 300;
  const status: CaseStatus =
    dbPass && httpOk ? "verified" : "failed";
  const result: TestResult = {
    id: tc.id, module: tc.module, name: tc.name, status,
    http: { method: http.method, path: http.path, status: http.status, body: http.body },
    db: checks[0] ? { check: checks[0].check, expected: checks[0].expected, actual: checks[0].actual, pass: dbPass } : undefined,
    durationMs: Date.now() - t0,
  };
  if (!dbPass || !httpOk) {
    const badChecks = checks.filter((c) => !c.pass);
    result.detail = !httpOk
      ? `HTTP ${http.status} (expected 2xx)`
      : badChecks.map((c) => `${c.check}: expected ${c.expected}, got ${c.actual}`).join("; ");
  }
  return result;
}

export interface RunSummary {
  module: string;
  verified: number;
  failed: number;
  blocked: number;
  notTested: number;
  total: number;
  /** verified / applicable ; blocked & not-tested excluded from denominator */
  coverage: number; // 0..1
  results: TestResult[];
}

export function summarize(
  results: TestResult[],
  notTestedCount: number,
  module = "all",
): RunSummary {
  const verified = results.filter((r) => r.status === "verified").length;
  const failed = results.filter((r) => r.status === "failed").length;
  const blocked = results.filter((r) => r.status === "blocked").length;
  const applicable = verified + failed; // blocked + not-tested are NOT in the denominator
  return {
    module,
    verified, failed, blocked,
    notTested: notTestedCount,
    total: results.length + notTestedCount,
    coverage: applicable > 0 ? verified / applicable : 0,
    results,
  };
}
