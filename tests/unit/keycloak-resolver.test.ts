/**
 * tests/unit/keycloak-resolver.test.ts
 *
 * Regression coverage for resolveIdpIdentity (Postgres path).
 *
 * Incident: the Google OIDC callback returned HTTP 500 after a successful
 * token exchange because resolveIdpIdentity sent a 3-parameter array
 * [subject, email, provider] to a query authored as
 * `WHERE provider = $3 AND provider_subject = $1`. Parameter $2 (the email)
 * was never referenced, so Postgres aborted with 42P18
 * "could not determine data type of parameter $2".
 *
 * The mock query layer below enforces the Postgres parameter contract:
 * every bound parameter index must be referenced by the SQL, and every
 * placeholder in the SQL must have a bound parameter. Any unused parameter
 * throws the same 42P18 shape as Postgres.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();

vi.mock("@/lib/postgres", () => ({
  query: (sql: string, params?: unknown[]) => mockQuery(sql, params),
}));

import { resolveIdpIdentity } from "@/lib/identity/keycloak-resolver";

// ── Postgres parameter-contract enforcement ────────────────────────────────

/**
 * Mirrors the Postgres failure that crashed every sign-in: a bound parameter
 * that does not appear in the SQL has no inferable type -> 42P18.
 * Also rejects placeholder indexes without a bound value.
 */
export function assertPostgresParams(sql: string, params: unknown[] = []): void {
  const referenced = new Set<number>();
  for (const match of sql.matchAll(/\$(\d+)/g)) {
    referenced.add(Number(match[1]));
  }
  for (let i = 1; i <= params.length; i++) {
    if (!referenced.has(i)) {
      const err = new Error(
        `could not determine data type of parameter $${i}`,
      ) as Error & { code?: string };
      err.code = "42P18";
      throw err;
    }
  }
  let maxReference = 0;
  for (const idx of referenced) maxReference = Math.max(maxReference, idx);
  if (maxReference > params.length) {
    throw new Error(
      `bind message supplies ${params.length} parameters, but prepared statement requires ${maxReference}`,
    );
  }
}

// ── Minimal Postgres-backed resolver fixture ───────────────────────────────

type AccountRow = {
  id: string;
  unique_id: string | null;
  email: string;
  name: string | null;
  role: string;
  status: string;
  onboarded_at: string | null;
  session_version: number;
};

const ACCOUNT: AccountRow = {
  id: "00000000-0000-4000-8000-000000000001",
  unique_id: "STU-2026-001",
  email: "student@example.edu",
  name: "Test User",
  role: "sysadmin",
  status: "ACTIVE",
  onboarded_at: null,
  session_version: 1,
};

const SUBJECT = "google-subject-123";
const EMAIL = "Student@Example.edu";

interface Fixture {
  account?: AccountRow | null;
  roles?: string[];
  bySubjectUserId?: string | null;
  existingForUserSubject?: string | null;
  insertWinnerUserId?: string | null;
  winnerUserId?: string | null;
}

function installFixture(fixture: Fixture = {}) {
  const state = {
    account: fixture.account === undefined ? ACCOUNT : fixture.account,
    roles: fixture.roles ?? ["sysadmin"],
    bySubjectUserId: fixture.bySubjectUserId ?? null,
    existingForUserSubject: fixture.existingForUserSubject ?? null,
    insertWinnerUserId:
      "insertWinnerUserId" in fixture ? fixture.insertWinnerUserId : ACCOUNT.id,
    winnerUserId: fixture.winnerUserId ?? null,
  };
  const calls: Array<{ sql: string; params: unknown[] }> = [];

  mockQuery.mockImplementation(async (sql: string, params: unknown[] = []) => {
    assertPostgresParams(sql, params);
    calls.push({ sql, params });

    if (sql.includes("WHERE provider = $1 AND provider_subject = $2 AND status = 'linked'")) {
      return {
        rows: state.bySubjectUserId ? [{ user_id: state.bySubjectUserId }] : [],
      };
    }
    if (sql.includes("SELECT id FROM users WHERE lower(email)")) {
      return { rows: state.account ? [{ id: state.account.id }] : [] };
    }
    if (sql.includes("SELECT role FROM user_roles")) {
      return { rows: state.roles.map((role) => ({ role })) };
    }
    if (sql.includes("SELECT provider_subject FROM external_identities")) {
      return {
        rows: state.existingForUserSubject
          ? [{ provider_subject: state.existingForUserSubject }]
          : [],
      };
    }
    if (sql.includes("INSERT INTO external_identities")) {
      return {
        rows: state.insertWinnerUserId ? [{ user_id: state.insertWinnerUserId }] : [],
      };
    }
    if (sql.includes("SELECT user_id FROM external_identities")) {
      return {
        rows: state.winnerUserId ? [{ user_id: state.winnerUserId }] : [],
      };
    }
    if (sql.includes("FROM users u WHERE u.id = $1")) {
      return { rows: state.account ? [state.account] : [] };
    }
    throw new Error(`Unexpected query in test: ${sql}`);
  });

  return { state, calls };
}

beforeEach(() => {
  mockQuery.mockReset();
});

describe("resolveIdpIdentity — Postgres parameter contract", () => {
  it("assertPostgresParams rejects the historical 3-param query with unused $2 (42P18)", () => {
    const brokenSql = `SELECT user_id FROM external_identities
      WHERE provider = $3 AND provider_subject = $1 AND status = 'linked' LIMIT 1`;
    expect(() =>
      assertPostgresParams(brokenSql, [SUBJECT, EMAIL.toLowerCase(), "google"]),
    ).toThrow("could not determine data type of parameter $2");
  });

  it("returning user: queries provider=$1/provider_subject=$2 with no unused parameters", async () => {
    const { calls } = installFixture({ bySubjectUserId: ACCOUNT.id });

    const result = await resolveIdpIdentity({
      idpSubject: SUBJECT,
      verifiedEmail: EMAIL,
      provider: "google",
    });

    expect(result.kind).toBe("returning");
    const lookup = calls.find((c) => c.sql.includes("FROM external_identities"));
    expect(lookup).toBeDefined();
    expect(lookup!.sql).toContain("provider = $1");
    expect(lookup!.sql).toContain("provider_subject = $2");
    expect(lookup!.params).toEqual(["google", SUBJECT]);
  });

  it("first login: links a matching ACTIVE institutional account by lower(email)", async () => {
    const { calls } = installFixture();

    const result = await resolveIdpIdentity({
      idpSubject: SUBJECT,
      verifiedEmail: EMAIL,
      provider: "google",
    });

    expect(result.kind).toBe("first_link");
    if (result.kind === "first_link") {
      expect(result.account.id).toBe(ACCOUNT.id);
      expect(result.account.role).toBe("sysadmin");
    }
    const insert = calls.find((c) => c.sql.includes("INSERT INTO external_identities"));
    expect(insert).toBeDefined();
    expect(insert!.params).toEqual([
      expect.any(String),
      ACCOUNT.id,
      "google",
      SUBJECT,
      EMAIL.toLowerCase(),
    ]);
  });

  it("unknown email is denied without throwing and without attempting a link", async () => {
    installFixture({ account: null });

    const result = await resolveIdpIdentity({
      idpSubject: SUBJECT,
      verifiedEmail: EMAIL,
      provider: "google",
    });

    expect(result).toEqual({ kind: "denied", reason: "unknown_subject_and_email" });
  });

  it("inactive account is denied explicitly", async () => {
    installFixture({ account: { ...ACCOUNT, status: "INACTIVE" } });

    const result = await resolveIdpIdentity({
      idpSubject: SUBJECT,
      verifiedEmail: EMAIL,
      provider: "google",
    });

    expect(result).toEqual({ kind: "denied", reason: "inactive_account" });
  });

  it("existing different subject for provider returns email_conflict", async () => {
    installFixture({ existingForUserSubject: "other-google-subject" });

    const result = await resolveIdpIdentity({
      idpSubject: SUBJECT,
      verifiedEmail: EMAIL,
      provider: "google",
    });

    expect(result).toEqual({ kind: "denied", reason: "email_conflict" });
  });

  it("insert race loss: winner lookup uses provider=$1/provider_subject=$2", async () => {
    const { calls } = installFixture({
      insertWinnerUserId: null,
      winnerUserId: "different-user-id",
    });

    const result = await resolveIdpIdentity({
      idpSubject: SUBJECT,
      verifiedEmail: EMAIL,
      provider: "google",
    });

    expect(result).toEqual({ kind: "denied", reason: "subject_conflict" });
    const winner = calls.filter((c) => c.sql.includes("FROM external_identities")).at(-1);
    expect(winner).toBeDefined();
    expect(winner!.sql).toContain("provider = $1 AND provider_subject = $2");
    expect(winner!.params).toEqual(["google", SUBJECT]);
  });

  it("keycloak provider uses the same safe order", async () => {
    const { calls } = installFixture({ bySubjectUserId: ACCOUNT.id });

    const result = await resolveIdpIdentity({
      idpSubject: "kc-subject-123",
      verifiedEmail: EMAIL,
      provider: "keycloak",
    });

    expect(result.kind).toBe("returning");
    const lookup = calls.find((c) => c.sql.includes("FROM external_identities"));
    expect(lookup!.params).toEqual(["keycloak", "kc-subject-123"]);
  });
});
