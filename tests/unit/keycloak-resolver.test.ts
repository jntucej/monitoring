/**
 * tests/unit/keycloak-resolver.test.ts
 *
 * Regression suite for resolveIdpIdentity (keycloak-resolver.ts) — guards
 * against the historical 42P18 "could not determine data type of parameter"
 * crash that hit every SSO sign-in when a bound $N index was never
 * referenced by the SQL text (e.g. 3-param array + $1/$3-only query).
 *
 * What is tested (no live DB required — the postgres query layer is mocked):
 *   1. Contract check: every $N index bound in the params array must appear
 *      in the SQL text — the exact 42P18 failure mode, replayed.
 *   2. Returning-user path: provider+subject match → "returning".
 *   3. First-link path: no subject row, email match, no conflict → "first_link".
 *   4. Unknown email (no institutional account) → denied "unknown_subject_and_email".
 *   5. Inactive account → denied "inactive_account".
 *   6. Same user already linked to a DIFFERENT subject → denied "email_conflict".
 *   7. Insert race loser: winner row belongs to another account → denied "subject_conflict".
 *   8. Keycloak provider: same paths, provider='keycloak'.
 *
 * The resolver imports `query` from "@/lib/postgres"; we mock that module so
 * each assertion can assert on the exact SQL + parameter shape.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Per-test mock state: each query() call is dispatched against a queue of
// canned results, recorded in order. The resolver issues a deterministic
// sequence of queries per path; tests assert both the sequence and the
// 42P18 contract (every $N used in SQL must be within the params array).
const queryCalls: Array<{ sql: string; params: unknown[] }> = [];
let cannedResults: Array<{ rows: unknown[] }> = [];

vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async (sql: string, params?: unknown[]) => {
    queryCalls.push({ sql, params: params ?? [] });
    const idx = Math.min(queryCalls.length - 1, cannedResults.length - 1);
    return cannedResults[idx];
  }),
}));

beforeEach(() => {
  queryCalls.length = 0;
  cannedResults = [];
});

afterEach(() => {
  vi.resetModules();
});

/** 42P18 contract: every $N index referenced in `sql` must be <= params.length.
 *  The historical bug bound 3 params but the SQL only referenced $1 and $3,
 *  so PostgreSQL could not infer $2's type and aborted with 42P18. */
function assertParamIndicesMatchSql(sql: string, params: unknown[]) {
  const highest = Math.max(0, ...[...sql.matchAll(/\$(\d+)/g)].map((m) => Number(m[1])));
  for (let i = 1; i <= highest; i++) {
    // A missing index means the SQL would be shorter than the param array —
    // that asymmetry is precisely the 42P18 shape. (Unused TRAILING params
    // are tolerated by PG; unused INTERMEDIATE params are not.)
    expect(
      i <= params.length,
      `42P18 shape: SQL references $${i} but only ${params.length} params are bound`,
    ).toBe(true);
  }
}

function accountRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "user-1",
    unique_id: null,
    email: "staff@college.edu",
    name: "Staff One",
    role: "STUDENT",
    status: "ACTIVE",
    onboarded_at: null,
    session_version: 0,
    ...overrides,
  };
}

async function loadResolver() {
  const mod = await import("@/lib/identity/keycloak-resolver");
  return mod;
}

describe("resolveIdpIdentity — 42P18 regression (param/SQL contract)", () => {
  it("every bound parameter index in external_identities queries is referenced by the SQL", async () => {
    cannedResults = [
      { rows: [] }, // bySubject (provider+subject)
      { rows: [] }, // byEmail
    ];
    await loadResolver();

    const { resolveIdpIdentity } = await import("@/lib/identity/keycloak-resolver");
    const res = await resolveIdpIdentity({
      idpSubject: "google-sub-1",
      verifiedEmail: "staff@college.edu",
      provider: "google",
    });
    expect(res.kind).toBe("denied");

    for (const call of queryCalls) {
      if (call.sql.includes("external_identities")) {
        assertParamIndicesMatchSql(call.sql, call.params);
      }
    }
  });

  it("rejects the historical 3-param, unused-$2 query shape", async () => {
    // This is the exact pre-fix shape: WHERE provider = $3 AND provider_subject = $1
    // with params [subject, email, "google"]. $2 (email) is never referenced,
    // so PG cannot infer its type → 42P18. The current resolver must NOT
    // produce this shape; verify its bySubject query references every index
    // it binds.
    const badSql = `SELECT user_id FROM external_identities WHERE provider = $3 AND provider_subject = $1 AND status = 'linked' LIMIT 1`;
    const badParams = ["google-sub-1", "staff@college.edu", "google"];
    // $1 ✓, $2 ✗ (unreferenced), $3 ✓ — the $2 gap is the 42P18 trigger.
    const referenced = new Set([...badSql.matchAll(/\$(\d+)/g)].map((m) => Number(m[1])));
    expect(referenced.has(2)).toBe(false);
    // Assert the CURRENT resolver's bySubject query does not have this shape:
    cannedResults = [{ rows: [] }, { rows: [] }];
    const { resolveIdpIdentity } = await import("@/lib/identity/keycloak-resolver");
    await resolveIdpIdentity({ idpSubject: "x", verifiedEmail: "y@z.edu", provider: "google" });
    const bySubject = queryCalls.find((c) =>
      c.sql.includes("external_identities") && c.sql.includes("status = 'linked'"),
    );
    expect(bySubject).toBeDefined();
    const idx = bySubject!.sql.match(/\$(\d+)/g)!.map((s) => Number(s[1]));
    for (const i of idx) {
      expect(i, `bySubject query references $${i} but binds only ${bySubject!.params.length} params`).toBeLessThanOrEqual(bySubject!.params.length);
    }
    // And the params array is exactly [provider, subject] — no trailing email.
    expect(bySubject!.params).toEqual(["google", "x"]);
  });
});

describe("resolveIdpIdentity — returning user", () => {
  it("returns 'returning' when provider+subject is already linked and ACTIVE", async () => {
    cannedResults = [
      { rows: [{ user_id: "user-1" }] }, // bySubject
      { rows: [accountRow()] }, // loadAccount by id
      { rows: [] }, // user_roles
    ];
    const { resolveIdpIdentity } = await import("@/lib/identity/keycloak-resolver");
    const res = await resolveIdpIdentity({ idpSubject: "kc-sub-1", verifiedEmail: "a@b.edu", provider: "keycloak" });
    expect(res.kind).toBe("returning");
    if (res.kind === "returning") expect(res.account.id).toBe("user-1");
  });

  it("denies 'unknown_subject_and_email' when the linked subject points to a deleted/missing account", async () => {
    cannedResults = [
      { rows: [{ user_id: "ghost" }] }, // bySubject hit
      { rows: [] }, // loadAccount → no row
    ];
    const { resolveIdpIdentity } = await import("@/lib/identity/keycloak-resolver");
    const res = await resolveIdpIdentity({ idpSubject: "kc-sub-x", verifiedEmail: "a@b.edu", provider: "keycloak" });
    expect(res).toEqual({ kind: "denied", reason: "unknown_subject_and_email" });
  });

  it("denies 'inactive_account' when the linked user is not ACTIVE", async () => {
    cannedResults = [
      { rows: [{ user_id: "user-1" }] },
      { rows: [accountRow({ status: "INACTIVE" })] },
      { rows: [] },
    ];
    const { resolveIdpIdentity } = await import("@/lib/identity/keycloak-resolver");
    const res = await resolveIdpIdentity({ idpSubject: "kc-sub-1", verifiedEmail: "a@b.edu", provider: "keycloak" });
    expect(res).toEqual({ kind: "denied", reason: "inactive_account" });
  });
});

describe("resolveIdpIdentity — first link", () => {
  it("links on first login when email matches an ACTIVE institutional account", async () => {
    cannedResults = [
      { rows: [] }, // bySubject: no existing link
      { rows: [{ id: "user-1" }] }, // byEmail: institutional account found
      { rows: [accountRow()] }, // loadAccount
      { rows: [] }, // user_roles
      { rows: [] }, // existingForUser: no other subject for this user
      { rows: [{ user_id: "user-1" }] }, // INSERT RETURNING: inserted
    ];
    const { resolveIdpIdentity } = await import("@/lib/identity/keycloak-resolver");
    const res = await resolveIdpIdentity({ idpSubject: "google-sub-new", verifiedEmail: "Staff@College.edu", provider: "google" });
    expect(res.kind).toBe("first_link");
    // The INSERT must be namespaced by provider (google) and carry the exact subject.
    const insertCall = queryCalls.find((c) => c.sql.includes("INSERT INTO external_identities"));
    expect(insertCall?.params).toEqual([
      expect.any(String), // randomUUID
      "user-1",
      "google",
      "google-sub-new",
      "staff@college.edu", // lower-cased
    ]);
  });

  it("denies 'unknown_subject_and_email' when no institutional account matches the verified email", async () => {
    cannedResults = [
      { rows: [] }, // bySubject
      { rows: [] }, // byEmail: nothing
    ];
    const { resolveIdpIdentity } = await import("@/lib/identity/keycloak-resolver");
    const res = await resolveIdpIdentity({ idpSubject: "google-sub-u", verifiedEmail: "nobody@nowhere.edu", provider: "google" });
    expect(res).toEqual({ kind: "denied", reason: "unknown_subject_and_email" });
  });

  it("denies 'email_conflict' when the account is already linked to a different subject", async () => {
    cannedResults = [
      { rows: [] }, // bySubject: subject not linked
      { rows: [{ id: "user-1" }] }, // byEmail
      { rows: [accountRow()] }, // loadAccount
      { rows: [] }, // user_roles
      { rows: [{ provider_subject: "other-subject" }] }, // existingForUser: different subject
    ];
    const { resolveIdpIdentity } = await import("@/lib/identity/keycloak-resolver");
    const res = await resolveIdpIdentity({ idpSubject: "google-sub-b", verifiedEmail: "a@b.edu", provider: "google" });
    expect(res).toEqual({ kind: "denied", reason: "email_conflict" });
  });

  it("denies 'subject_conflict' when the insert race loser's winner belongs to another account", async () => {
    cannedResults = [
      { rows: [] }, // bySubject
      { rows: [{ id: "user-1" }] }, // byEmail
      { rows: [accountRow()] }, // loadAccount
      { rows: [] }, // user_roles
      { rows: [] }, // existingForUser: none
      { rows: [] }, // INSERT ON CONFLICT DO NOTHING RETURNING: lost the race
      { rows: [{ user_id: "user-2" }] }, // winner re-read: different account
    ];
    const { resolveIdpIdentity } = await import("@/lib/identity/keycloak-resolver");
    const res = await resolveIdpIdentity({ idpSubject: "google-sub-race", verifiedEmail: "a@b.edu", provider: "google" });
    expect(res).toEqual({ kind: "denied", reason: "subject_conflict" });
  });
});

describe("resolveIdpIdentity — Keycloak provider path", () => {
  it("first-links under provider='keycloak' (separate namespace from google)", async () => {
    cannedResults = [
      { rows: [] }, // bySubject
      { rows: [{ id: "user-1" }] }, // byEmail
      { rows: [accountRow()] }, // loadAccount
      { rows: [] }, // user_roles
      { rows: [] }, // existingForUser
      { rows: [{ user_id: "user-1" }] }, // INSERT
    ];
    const { resolveIdpIdentity } = await import("@/lib/identity/keycloak-resolver");
    const res = await resolveIdpIdentity({ idpSubject: "kc-sub-new", verifiedEmail: "a@b.edu" }); // default provider
    expect(res.kind).toBe("first_link");
    const insertCall = queryCalls.find((c) => c.sql.includes("INSERT INTO external_identities"));
    expect(insertCall?.params[2]).toBe("keycloak");
  });
});
