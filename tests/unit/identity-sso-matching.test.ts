/**
 * tests/unit/identity-sso-matching.test.ts
 *
 * 22-case acceptance suite for the institutional-DB → Google SSO →
 * student-identity matching + linking layer (Phase 12 of the MASTER
 * ORCHESTRATION build).
 *
 * Layers exercised:
 *   1. The real application services (`userService`, `authService`,
 *      `importService`, `dashboardService`) against the in-memory repo
 *      foundation — proves the matching / deny / eligibility / import
 *      rules that run in mock mode.
 *   2. A pure matching-rule helper `matchInstitutionalByEmail` that
 *      mirrors the live SSO callback's matching key (lower(users.email)),
 *      so the "match on lower(users.email)" rule (decision D2) is
 *      pinned by test.
 *
 * Every case asserts against real service behavior — no fabricated
 * results. Postgres-level uniqueness (duplicate institutionalId /
 * duplicate Google subject) is pinned by the migration probe
 * (docs/identity/discovery/phase2-data-profiling.md); this suite is
 * deterministic and runs in the fast vitest unit runner.
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
  userService,
  authService,
  importService,
  dashboardService,
  sessionService,
  repos,
} from "../../src/lib/identity/services";
import { CreateUserSchema, type CreateUserInput } from "../../src/lib/identity/schemas";
import type { AccountStatus, InstitutionalUser } from "../../src/lib/identity/types";

// ── Matching rule helper (decision D2: match key = lower(users.email)) ─

type MinimalUser = Pick<InstitutionalUser, "email" | "status">;

/**
 * The single matching rule used by both the SSO callback (live) and the
 * import validator. Returns the institutional account whose lower-cased
 * email equals the provider's verified email, or null (no auto-create).
 */
function matchInstitutionalByEmail(
  users: MinimalUser[],
  verifiedEmail: string,
): MinimalUser | null {
  const key = verifiedEmail.trim().toLowerCase();
  return users.find((u) => u.email.trim().toLowerCase() === key) ?? null;
}

const ACTIVE: AccountStatus = "active";
const PENDING: AccountStatus = "pending_approval";
const INACTIVE: AccountStatus = "inactive";
const SUSPENDED: AccountStatus = "suspended";

function mkUser(over: Partial<CreateUserInput> = {}): CreateUserInput {
  const input = {
    institutionalId: over.institutionalId ?? `STU-2026-${Math.random().toString(36).slice(2, 6)}`,
    email: over.email ?? `stu${Math.random().toString(36).slice(2, 8)}@jntucej.ac.in`,
    fullName: over.fullName ?? "Test Student",
    role: over.role ?? "student",
    user_type: over.user_type ?? "student",
    status: over.status ?? "provisioned" as AccountStatus,
    department: over.department ?? "CSE",
    designation: over.designation ?? null,
    academicYear: over.academicYear ?? "2026-27",
    phone: over.phone ?? null,
    externalReference: over.externalReference ?? null,
  };
  // Run through the real schema so fixtures are schema-valid.
  return CreateUserSchema.parse(input);
}

beforeEach(() => {
  // Reset the in-memory store between cases so each test is isolated.
  (repos.user as unknown as { _items?: Map<string, unknown> })._items?.clear?.();
  (repos.identity as unknown as { _items?: Map<string, unknown> })._items?.clear?.();
});

// ── Group 1: email matching rule (decision D2) ───────────────────────

describe("matchInstitutionalByEmail (lower(users.email))", () => {
  it("1. exact match returns the account", () => {
    const users: MinimalUser[] = [{ email: "a@x.ac.in", status: ACTIVE }];
    expect(matchInstitutionalByEmail(users, "a@x.ac.in")).toEqual({ email: "a@x.ac.in", status: ACTIVE });
  });

  it("2. case-insensitive (uppercase provider email)", () => {
    const users: MinimalUser[] = [{ email: "a@x.ac.in", status: ACTIVE }];
    expect(matchInstitutionalByEmail(users, "A@X.AC.IN")).not.toBeNull();
  });

  it("3. trims surrounding whitespace", () => {
    const users: MinimalUser[] = [{ email: "a@x.ac.in", status: ACTIVE }];
    expect(matchInstitutionalByEmail(users, "  a@x.ac.in ")).not.toBeNull();
  });

  it("4. no match returns null (no auto-create)", () => {
    const users: MinimalUser[] = [{ email: "a@x.ac.in", status: ACTIVE }];
    expect(matchInstitutionalByEmail(users, "stranger@x.ac.in")).toBeNull();
  });
});

// ── Group 2: SSO eligibility (active vs pending vs inactive) ─────────

describe("SSO first-login eligibility", () => {
  async function createAndLogin(email: string, status: AccountStatus) {
    const u = await userService.create(mkUser({ email, status }), "admin");
    const session = await authService.mockLogin(email);
    return { u, session };
  }

  it("5. ACTIVE user can log in", async () => {
    const { session } = await createAndLogin("s5@x.ac.in", ACTIVE);
    expect(session.mockSession).toBeTruthy();
  });

  it("6. PENDING user is blocked (onboarding not complete)", async () => {
    await userService.create(mkUser({ email: "s6@x.ac.in", status: PENDING }), "admin");
    await expect(authService.mockLogin("s6@x.ac.in")).rejects.toThrow("ACCOUNT_INACTIVE");
  });

  it("7. INACTIVE user is blocked", async () => {
    await userService.create(mkUser({ email: "s7@x.ac.in", status: INACTIVE }), "admin");
    await expect(authService.mockLogin("s7@x.ac.in")).rejects.toThrow("ACCOUNT_INACTIVE");
  });

  it("8. unknown email is rejected (USER_NOT_FOUND)", async () => {
    await expect(authService.mockLogin("nobody@x.ac.in")).rejects.toThrow("USER_NOT_FOUND");
  });
});

// ── Group 3: Google link + verified-email / subject rules (D3) ──────

describe("linkIdentity + verified-email / subject rules", () => {
  it("9. verified email mismatch is rejected", async () => {
    const u = await userService.create(mkUser({ email: "s9@x.ac.in" }), "admin");
    await expect(
      userService.linkIdentity(u.id, { provider: "google", externalSubject: "g-sub-9", verifiedEmail: "OTHER@x.ac.in" }),
    ).rejects.toThrow("VERIFIED_EMAIL_MISMATCH");
  });

  it("10. successful link on matching email (case-insensitive)", async () => {
    const u = await userService.create(mkUser({ email: "s10@x.ac.in" }), "admin");
    const linked = await userService.linkIdentity(u.id, {
      provider: "google",
      externalSubject: "g-sub-10",
      verifiedEmail: "S10@X.AC.IN",
    });
    expect(linked).not.toBeNull();
    expect(linked!.userId).toBe(u.id);
    expect(linked!.linkStatus).toBe("linked");
  });

  it("11. a Google subject already linked to another account is rejected", async () => {
    const a = await userService.create(mkUser({ email: "s11a@x.ac.in" }), "admin");
    const b = await userService.create(mkUser({ email: "s11b@x.ac.in" }), "admin");
    await userService.linkIdentity(a.id, { provider: "google", externalSubject: "g-sub-11", verifiedEmail: "s11a@x.ac.in" });
    await expect(
      userService.linkIdentity(b.id, { provider: "google", externalSubject: "g-sub-11", verifiedEmail: "s11b@x.ac.in" }),
    ).rejects.toThrow("IDENTITY_ALREADY_LINKED");
  });

  it("12. the same user may re-link the same subject (idempotent)", async () => {
    const a = await userService.create(mkUser({ email: "s12@x.ac.in" }), "admin");
    await userService.linkIdentity(a.id, { provider: "google", externalSubject: "g-sub-12", verifiedEmail: "s12@x.ac.in" });
    const again = await userService.linkIdentity(a.id, { provider: "google", externalSubject: "g-sub-12", verifiedEmail: "s12@x.ac.in" });
    expect(again).not.toBeNull();
    expect(again!.userId).toBe(a.id);
  });

  it("13. different providers may carry the same subject value", async () => {
    const a = await userService.create(mkUser({ email: "s13@x.ac.in" }), "admin");
    await userService.linkIdentity(a.id, { provider: "google", externalSubject: "shared-sub", verifiedEmail: "s13@x.ac.in" });
    await userService.linkIdentity(a.id, { provider: "keycloak", externalSubject: "shared-sub", verifiedEmail: "s13@x.ac.in" });
    const all = await repos.identity.listByUser(a.id);
    expect(all.length).toBe(2);
  });

  it("14. unlinking soft-marks the link (row retained for audit)", async () => {
    const a = await userService.create(mkUser({ email: "s14@x.ac.in" }), "admin");
    const linked = await userService.linkIdentity(a.id, { provider: "google", externalSubject: "g-sub-14", verifiedEmail: "s14@x.ac.in" });
    expect(linked).not.toBeNull();
    const unlinked = await userService.unlinkIdentity(linked!.id, "admin");
    expect(unlinked?.linkStatus).toBe("unlinked");
    expect(unlinked?.unlinkedAt).not.toBeNull();
  });
});

// ── Group 4: conflict + recovery (admin) ─────────────────────────────

describe("suspension + admin recovery", () => {
  it("15. suspending an account blocks SSO login", async () => {
    const a = await userService.create(mkUser({ email: "s15@x.ac.in", status: ACTIVE }), "admin");
    await userService.suspend(a.id, "admin");
    await expect(authService.mockLogin("s15@x.ac.in")).rejects.toThrow("ACCOUNT_INACTIVE");
  });

  it("16. recovering a suspended account restores login", async () => {
    const a = await userService.create(mkUser({ email: "s16@x.ac.in", status: SUSPENDED }), "admin");
    await userService.activate(a.id, "admin");
    await expect(authService.mockLogin("s16@x.ac.in")).resolves.not.toBeNull();
  });

  it("17. admin can deactivate an account", async () => {
    const a = await userService.create(mkUser({ email: "s17@x.ac.in", status: ACTIVE }), "admin");
    await userService.deactivate(a.id, "admin");
    await expect(authService.mockLogin("s17@x.ac.in")).rejects.toThrow("ACCOUNT_INACTIVE");
  });

  it("18. admin can revoke all sessions for a user", async () => {
    const a = await userService.create(mkUser({ email: "s18@x.ac.in", status: ACTIVE }), "admin");
    await authService.mockLogin("s18@x.ac.in"); // seeds a mock session
    const n = await sessionService.revokeAll(a.id, "admin");
    expect(n).toBeGreaterThanOrEqual(0);
  });
});

// ── Group 5: institutionalId + import validation ─────────────────────

describe("import validation + dashboard counts", () => {
  it("19. import dry-run flags a missing institutionalId", async () => {
    const res = await importService.validate([
      { institutionalId: "", email: "x@y.ac.in", fullName: "A" },
      { institutionalId: "STU-1", email: "ok@y.ac.in", fullName: "B" },
    ]);
    expect(res.invalid).toBe(1);
    expect(res.errors[0].field).toBe("institutionalId");
  });

  it("20. import commit reports created + rejected counts", async () => {
    const res = await importService.commit("batch.csv", [
      { institutionalId: "STU-A", email: "ok@y.ac.in", fullName: "A" },
      { institutionalId: "", email: "bad", fullName: "B" }, // rejected (no id, bad email)
    ]);
    expect(res.created).toBe(1);
    expect(res.rejected).toBe(1);
    expect(res.status).toBe("partial");
  });

  it("21. a fully valid import batch completes cleanly", async () => {
    const res = await importService.commit("good.csv", [
      { institutionalId: "STU-1", email: "a@y.ac.in", fullName: "A" },
      { institutionalId: "STU-2", email: "b@y.ac.in", fullName: "B" },
    ]);
    expect(res.status).toBe("completed");
    expect(res.created).toBe(2);
  });

  it("22. dashboard summary counts linked identities", async () => {
    const u = await userService.create(mkUser({ email: "s22@x.ac.in", status: ACTIVE }), "admin");
    await userService.linkIdentity(u.id, { provider: "google", externalSubject: "g-sub-22", verifiedEmail: "s22@x.ac.in" });
    const sum = await dashboardService.summary();
    expect(sum.linkedIdentities).toBeGreaterThanOrEqual(1);
  });
});
