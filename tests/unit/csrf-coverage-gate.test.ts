// tests/unit/csrf-coverage-gate.test.ts
// Regression tests for scripts/check-csrf-coverage.mjs.
//
// The gate used to be file-level: a route whose GET was wrapped counted as
// protected even when a sibling POST/PATCH/DELETE was a raw handler. Three
// routes shipped that way (POST /api/admin/analytics, POST
// /api/notifications/preferences, DELETE /api/workers/attendance). These tests
// pin the per-verb behaviour so the false negative cannot come back.

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const REPO_ROOT = resolve(__dirname, "../..");
const SCRIPT = join(REPO_ROOT, "scripts/check-csrf-coverage.mjs");

let fixtureRoot: string;

function writeRoute(relPath: string, source: string) {
  const dir = join(fixtureRoot, relPath);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "route.ts"), source);
}

function scan(apiDir: string) {
  const result = spawnSync(process.execPath, [SCRIPT, apiDir], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  return {
    status: result.status,
    output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
  };
}

beforeAll(() => {
  fixtureRoot = mkdtempSync(join(tmpdir(), "csrf-gate-"));

  // Mirrors the shape that slipped through: a guarded read plus a raw write.
  writeRoute(
    "sibling-unprotected",
    `import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";

async function implGet() {
  return ok({ rows: [] });
}

export const GET = withApiChain(implGet, { route: "/api/x", auth: "user" });

export async function POST(req: Request) {
  return ok({ echoed: await req.json() });
}
`,
  );

  // A guard hidden one call away from the export must still count.
  writeRoute(
    "guard-in-helper",
    `import { withAdminMutation } from "@/server/http/mutation-guard";

async function handleWrite() {
  return new Response("ok");
}

export const POST = withAdminMutation(handleWrite);
`,
  );

  // Direct CSRF call inside a named handler must still count.
  writeRoute(
    "inline-csrf",
    `import { assertCsrf } from "@/lib/csrf";

async function handlePatch(req: Request) {
  const blocked = assertCsrf(req);
  if (blocked) return blocked;
  return new Response("ok");
}

export const PATCH = withAuthorization(handlePatch);
`,
  );

  // Wrapping an already-built guarded handler skips the guard chain; the
  // explicit opt-out marker is reported with its own reason.
  writeRoute(
    "csrf-opted-out",
    `import { withApiChain } from "@/lib/api-chain";

async function handle(req: Request) {
  return new Response("ok");
}

export const POST = withApiChain(handle, { route: "/api/y", auth: "user", csrf: false });
`,
  );

  // Comment-only mentions must not satisfy the gate.
  writeRoute(
    "comment-only",
    `import { withAuthorization } from "@/middleware/authorization";

async function handle() {
  return new Response("ok");
}

export const DELETE = withAuthorization(handle);
// TODO: wrap in withMutationGuard(handle) — see SEC-123.
`,
  );
});

afterAll(() => {
  if (fixtureRoot) rmSync(fixtureRoot, { recursive: true, force: true });
});

describe("check-csrf-coverage gate", () => {
  it("flags a raw write that sits next to a guarded read", () => {
    const { status, output } = scan(join(fixtureRoot, "sibling-unprotected"));
    expect(status).toBe(1);
    expect(output).toContain("sibling-unprotected/route.ts [POST]");
    // The guarded GET must not be reported.
    expect(output).not.toContain("[GET]");
  });

  it("accepts a guard that is one helper call away from the export", () => {
    const { status, output } = scan(join(fixtureRoot, "guard-in-helper"));
    expect(status).toBe(0);
    expect(output).toContain("OK —");
  });

  it("accepts an inline assertCsrf call inside a named handler", () => {
    const { status } = scan(join(fixtureRoot, "inline-csrf"));
    expect(status).toBe(0);
  });

  it("flags an explicit csrf:false opt-out on a mutating verb", () => {
    const { status, output } = scan(join(fixtureRoot, "csrf-opted-out"));
    expect(status).toBe(1);
    expect(output).toContain("[POST] (csrf: false)");
  });

  it("ignores guard names that only appear in comments", () => {
    const { status, output } = scan(join(fixtureRoot, "comment-only"));
    expect(status).toBe(1);
    expect(output).toContain("comment-only/route.ts [DELETE]");
  });

  it("passes on the real route tree", () => {
    const { status, output } = scan(join(REPO_ROOT, "src/app/api"));
    expect(status).toBe(0);
    expect(output).toContain("OK — every state-changing verb is CSRF-protected");
  });
});
