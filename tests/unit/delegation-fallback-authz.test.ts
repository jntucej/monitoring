/**
 * tests/unit/delegation-fallback-authz.test.ts — AUTHZ-01/05/09 regression.
 *
 * The route-level delegation fallback (withAuthorization STEP 4.1 →
 * resolveEffectiveRole, public.delegations) previously read ONLY window /
 * revocation / scope. Two DDL fields were stored but never enforced:
 *   - can_mutate      (a read-only delegation passed EVERY gate, including
 *                     default ["admin","sysadmin"] mutation routes)
 *   - requires_approval/approved_by (pending approvals granted full access)
 * and AUTHZ-09: nothing ever set revoked_at (no revocation endpoint).
 *
 * These tests pin the contract at the resolver + the new revoke route:
 *   - read gates: can_mutate=FALSE rows still satisfy (read-only delegation);
 *   - mutating gates: can_mutate=FALSE rows are EXCLUDED (403 upstream);
 *   - pending approvals (requires_approval=TRUE, approved_by NULL) grant nothing;
 *   - revoked rows grant nothing; revocation is immediate + audited + idempotent.
 *
 * `@/lib/postgres` is mocked with an in-memory delegations table whose
 * filtering mirrors the resolver's SQL predicates (the DDL contract), so the
 * tests assert on behavior, not on SQL text.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// Repository convention: mock the auth + guard wrappers as pass-throughs so
// exported handlers can be invoked directly with `{ auth }`.
vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown) => handler,
}));
vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (handler: unknown) => handler,
}));

interface DelegationRow {
  id: string;
  delegatee_id: string;
  delegator_id: string;
  role: string;
  scope_entity: string | null;
  can_mutate: boolean;
  requires_approval: boolean;
  approved_by: string | null;
  revoked_at: string | null;
}

let table: DelegationRow[] = [];
const auditCalls: unknown[] = [];

vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async (sql: string, params: unknown[] = []) => {
    // ── revoke route: lookup (SELECT id, delegator_id, … WHERE id = $1) ──
    if (sql.includes("delegator_id") && sql.includes("WHERE id = $1")) {
      const id = params[0] as string;
      const row = table.find((r) => r.id === id);
      return { rows: row ? [{ ...row }] : [] };
    }
    // ── resolver lookup (role = ANY + the AUTHZ-01 guard predicates) ──
    if (sql.includes("role = ANY")) {
      const [delegatee, wanted, scopeEntity, mutates] = [
        params[0],
        params[1] as string[],
        params[2] as string | null,
        params[3] as boolean,
      ];
      const kept = table.filter(
        (r) =>
          r.delegatee_id === delegatee &&
          (wanted as string[]).includes(r.role) &&
          r.revoked_at === null &&
          (r.scope_entity === null || r.scope_entity === scopeEntity) &&
          (!mutates || r.can_mutate) &&
          (!r.requires_approval || r.approved_by !== null)
      );
      return { rows: kept.slice(0, 1).map((r) => ({ id: r.id, scope_entity: r.scope_entity })) };
    }
    // ── revoke route: UPDATE ──
    if (sql.startsWith("UPDATE public.delegations")) {
      const id = params[0] as string;
      const row = table.find((r) => r.id === id);
      if (row && row.revoked_at === null) row.revoked_at = new Date().toISOString();
      return { rows: row ? [{ id: row.id }] : [] };
    }
    return { rows: [] };
  }),
  withTransaction: vi.fn(),
}));

vi.mock("@/middleware/entityAuthorization", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@/middleware/entityAuthorization");
  return {
    ...actual,
    recordMutationAudit: (...a: unknown[]) => {
      auditCalls.push(a[0]);
      return Promise.resolve();
    },
  };
});

import { resolveEffectiveRole } from "@/middleware/entityAuthorization";
import { POST as revokePost } from "@/app/api/admin/roles/delegate/[id]/revoke/route";
import type { AuthContext } from "@/lib/authContext";

const auth = (role: string, userId = "user-1"): AuthContext =>
  ({ userId, role, email: "u@x.test" } as unknown as AuthContext);

const row = (over: Partial<DelegationRow>): DelegationRow => ({
  id: "d1",
  delegatee_id: "user-1",
  delegator_id: "admin-1",
  role: "admin",
  scope_entity: null,
  can_mutate: false,
  requires_approval: true,
  approved_by: "admin-1",
  revoked_at: null,
  ...over,
});

beforeEach(() => {
  table = [];
  auditCalls.length = 0;
});

describe("AUTHZ-01/05 — resolver enforces can_mutate + approval on the delegation fallback", () => {
  it("read gate: read-only approved delegation still satisfies (delegationId carried)", async () => {
    table = [row({ id: "d-readonly" })];
    const res = await resolveEffectiveRole(auth("student"), ["admin"], null, false);
    expect(res.delegationId).toBe("d-readonly");
  });

  it("mutating gate: read-only delegation is EXCLUDED → no fallback (403 upstream)", async () => {
    table = [row({ id: "d-readonly" })];
    const res = await resolveEffectiveRole(auth("student"), ["admin"], null, true);
    expect(res.delegationId).toBeNull();
    expect(res.effectiveRole).toBe("student");
  });

  it("mutating gate: can_mutate=TRUE + approved delegation satisfies", async () => {
    table = [row({ id: "d-mut", can_mutate: true })];
    const res = await resolveEffectiveRole(auth("student"), ["admin"], null, true);
    expect(res.delegationId).toBe("d-mut");
  });

  it("pending approval (requires_approval=TRUE, approved_by=NULL) grants nothing, even for reads", async () => {
    table = [row({ id: "d-pending", approved_by: null })];
    const res = await resolveEffectiveRole(auth("student"), ["admin"], null, false);
    expect(res.delegationId).toBeNull();
  });

  it("revoked rows grant nothing", async () => {
    table = [row({ id: "d-rev", revoked_at: "2026-12-27T00:00:00Z", can_mutate: true })];
    const res = await resolveEffectiveRole(auth("student"), ["admin"], null, true);
    expect(res.delegationId).toBeNull();
  });

  it("native-role caller never consults delegations (fast path unchanged)", async () => {
    table = [row({ id: "d-x", role: "admin" })];
    const res = await resolveEffectiveRole(auth("admin"), ["admin"]);
    expect(res.delegationId).toBeNull();
    expect(res.effectiveRole).toBe("admin");
  });
});

describe("AUTHZ-09 — POST /api/admin/roles/delegate/[id]/revoke", () => {
  const req = (id: string) =>
    new NextRequest(`http://localhost/api/admin/roles/delegate/${id}/revoke`, { method: "POST" });

  it("404 when the delegation does not exist", async () => {
    const res = await (revokePost as unknown as (req: NextRequest, ctx: { auth: AuthContext }) => Promise<Response>)(
      req("missing"),
      { auth: auth("sysadmin", "admin-2") }
    );
    expect(res.status).toBe(404);
  });

  it("revoke by a privileged caller sets revoked_at and audits the mutation", async () => {
    table = [row({ id: "d-1" })];
    const res = await (revokePost as unknown as (req: NextRequest, ctx: { auth: AuthContext }) => Promise<Response>)(
      req("d-1"),
      { auth: auth("sysadmin", "admin-2") }
    );
    expect(res.status).toBe(200);
    expect(table[0].revoked_at).not.toBeNull();
    expect(auditCalls.length).toBe(1);
    expect((auditCalls[0] as { action: string }).action).toBe("role_delegation_revoke");
  });

  it("non-privileged non-delegator is 403", async () => {
    table = [row({ id: "d-2" })];
    const res = await (revokePost as unknown as (req: NextRequest, ctx: { auth: AuthContext }) => Promise<Response>)(
      req("d-2"),
      { auth: auth("principal", "user-9") }
    );
    expect(res.status).toBe(403);
    expect(table[0].revoked_at).toBeNull();
  });

  it("the delegator may revoke their own grant", async () => {
    table = [row({ id: "d-3" })];
    const res = await (revokePost as unknown as (req: NextRequest, ctx: { auth: AuthContext }) => Promise<Response>)(
      req("d-3"),
      { auth: auth("admin", "admin-1") } // admin-1 is the delegator
    );
    expect(res.status).toBe(200);
    expect(table[0].revoked_at).not.toBeNull();
  });

  it("already-revoked is idempotent (no double audit)", async () => {
    table = [row({ id: "d-4", revoked_at: "2026-12-26T00:00:00Z" })];
    const res = await (revokePost as unknown as (req: NextRequest, ctx: { auth: AuthContext }) => Promise<Response>)(
      req("d-4"),
      { auth: auth("sysadmin", "admin-2") }
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { success: boolean; data?: { alreadyRevoked?: boolean } };
    expect(body.data?.alreadyRevoked).toBe(true);
    expect(auditCalls.length).toBe(0);
  });
});
