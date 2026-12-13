/**
 * Mock scenario + dataset-size engine for the identity module.
 *
 * Blueprint §11: a deterministic mock provider that supports three dataset
 * sizes (small / medium / performance) and twelve named failure scenarios.
 * Every scenario is a pure transformation of the base `seedDataset()` —
 * no randomness, no real credentials, no personal data — so results are
 * stable across reloads and safe to assert on in tests.
 *
 * This layer is additive: it composes the existing seed, it does not
 * replace `InMemoryIdentityRepos`. The real production backend will own
 * authoritative data; these are simulation inputs only.
 */

import { seedDataset } from "./mock-data";
import type {
  InstitutionalUser,
  ExternalIdentity,
  IdentitySession,
  IdentityProvider,
  ImportBatch,
  AuditEvent,
  Role,
  Permission,
} from "./types";
import type { SeedData } from "./mock-data";

export type DatasetSize = "small" | "medium" | "performance";

/** Deterministic user-count target per dataset size. */
export const DATASET_SIZE: Record<DatasetSize, number> = {
  small: 30, // the existing seed is exactly 30
  medium: 120,
  performance: 400,
};

/** A controllable failure scenario. `simulate` produces a stable result. */
export interface Scenario {
  id: string;
  name: string;
  /** One-line description shown in the UI. */
  summary: string;
  /** The deterministic outcome when the scenario is executed. */
  outcome: "success" | "failure" | "conflict";
  /** The error / reason code that would be surfaced to the caller. */
  code: string;
}

export const SCENARIOS: Scenario[] = [
  { id: "s01", name: "Successful Google login", summary: "Verified Google subject maps to an active institutional account.", outcome: "success", code: "OK" },
  { id: "s02", name: "Unknown Google account", summary: "The verified Google email has no institutional account.", outcome: "failure", code: "UNKNOWN_ACCOUNT" },
  { id: "s03", name: "Inactive institutional account", summary: "The account exists but its status is not active.", outcome: "failure", code: "ACCOUNT_INACTIVE" },
  { id: "s04", name: "Suspended account", summary: "The account is suspended and all auth is refused.", outcome: "failure", code: "ACCOUNT_SUSPENDED" },
  { id: "s05", name: "Missing email", summary: "The external identity has no verified email to match on.", outcome: "failure", code: "MISSING_EMAIL" },
  { id: "s06", name: "Duplicate institutional email", summary: "Two rows share one institutional email in an import.", outcome: "failure", code: "DUPLICATE_EMAIL" },
  { id: "s07", name: "Identity linking conflict", summary: "The Google subject is already linked to a different account.", outcome: "conflict", code: "IDENTITY_ALREADY_LINKED" },
  { id: "s08", name: "Successful CSV import", summary: "All rows validate and commit cleanly.", outcome: "success", code: "OK" },
  { id: "s09", name: "Partial import failure", summary: "Some rows are rejected, the rest commit (batch partial).", outcome: "failure", code: "PARTIAL_REJECTED" },
  { id: "s10", name: "Bulk user update", summary: "A role/status change is applied to a selection.", outcome: "success", code: "OK" },
  { id: "s11", name: "Session revocation", summary: "An active session is revoked for a user.", outcome: "success", code: "OK" },
  { id: "s12", name: "Provider connection failure", summary: "The IdP health check times out and reports unavailable.", outcome: "failure", code: "PROVIDER_UNAVAILABLE" },
];

// ── Dataset scaling ────────────────────────────────────────────────────

/**
 * Scale the base 30-user seed up to `size` users deterministically.
 * small returns the base seed unchanged; larger sizes replicate + renumber
 * the type blocks so every size stays a valid institutional directory.
 */
export function datasetForSize(size: DatasetSize): SeedData {
  const base = seedDataset();
  const target = DATASET_SIZE[size];
  if (target <= base.users.length) return base;

  const users: InstitutionalUser[] = [...base.users];
  const identities: ExternalIdentity[] = [...base.identities];
  // Clone by rotating the base user/identity arrays and renumbering ids.
  while (users.length < target) {
    const i = users.length;
    const src = base.users[i % base.users.length];
    const clone: InstitutionalUser = {
      ...src,
      id: `${src.id}-x${i}`,
      institutionalId: `${src.institutionalId}-${i}`,
      email: `${src.email.replace(/@/, `.${i}@`)}`,
      fullName: `${src.fullName} ${i}`,
    };
    users.push(clone);
    if (base.identities.length > 0) {
      const si = base.identities[i % base.identities.length];
      identities.push({ ...si, id: `${si.id}-x${i}`, userId: clone.id, verifiedEmail: clone.email });
    }
  }

  // Grow sessions proportionally (cap at one per user in the base pattern).
  const sessions: IdentitySession[] = base.sessions.map((s, i) => {
    const userId = users[Math.min(i, users.length - 1)].id;
    return { ...s, id: `${s.id}-s${i}`, userId };
  });

  // Grow import history + audit so the larger sets have more history rows.
  const extra = target - base.users.length;
  const imports: ImportBatch[] = [...base.imports];
  const audit: AuditEvent[] = [...base.audit];
  for (let k = 1; k <= Math.min(3, Math.max(1, Math.floor(extra / 40))); k++) {
    imports.push({
      id: `imp-x${k}`,
      fileName: `batch_${k}_scaled.csv`,
      totalRows: 100 + k * 20,
      created: 95 + k,
      updated: k,
      unchanged: 1,
      rejected: 4,
      duplicates: 0,
      requiresReview: 0,
      status: "partial",
      executedAt: new Date(Date.now() - k * 86_400_000).toISOString(),
      errors: [{ row: 7, field: "email", reason: "invalid format" }],
    });
    audit.push({
      id: `aud-x${k}`,
      type: "import_executed",
      actorId: "usr-admin-001",
      targetId: `imp-x${k}`,
      detail: { rows: 100 + k * 20, scaled: true },
      occurredAt: new Date(Date.now() - k * 86_400_000).toISOString(),
    });
  }

  return {
    users,
    identities,
    sessions,
    providers: base.providers,
    roles: base.roles,
    permissions: base.permissions,
    imports,
    audit,
  };
}

// ── Scenario inputs ───────────────────────────────────────────────────

/** The deterministic payload a scenario would present to the service. */
export interface ScenarioInput {
  provider: "google" | "keycloak" | "oidc";
  externalSubject: string;
  verifiedEmail: string | null;
  institutionalId?: string;
  /** For import scenarios: the raw rows to validate/commit. */
  rows?: Array<Record<string, unknown>>;
  /** For session scenarios: the session id to revoke. */
  sessionId?: string;
}

export interface ScenarioResult {
  scenario: Scenario;
  outcome: Scenario["outcome"];
  code: string;
  /** A short, stable human-readable line for the UI. */
  note: string;
  /** For import scenarios: the computed batch summary. */
  import?: { total: number; valid: number; rejected: number; duplicates: number; status: "completed" | "partial" };
  /** Deterministic id for the target, when applicable. */
  targetId?: string;
}

/**
 * Resolve a scenario against the dataset. Pure + deterministic. Mirrors the
 * guards the real service layer enforces (services.ts): verified-email match,
 * single-link-per-subject, active-status gating.
 */
export function simulateScenario(id: string, data: SeedData, input?: ScenarioInput): ScenarioResult {
  const scenario = SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
  const user = (pred: (u: InstitutionalUser) => boolean) => data.users.find(pred);
  const rows = input?.rows ?? [];

  switch (scenario.id) {
    case "s01": {
      // A linked, active account.
      const u = user((x) => x.status === "active" && data.identities.some((i) => i.userId === x.id && i.linkStatus === "linked"));
      const target = u ?? data.users[0];
      return { scenario, outcome: "success", code: "OK", targetId: target.id, note: `${target.fullName} authenticated via Google (active, linked).` };
    }
    case "s02": {
      return { scenario, outcome: "failure", code: "UNKNOWN_ACCOUNT", note: "No institutional account matches the verified Google email." };
    }
    case "s03": {
      const u = user((x) => x.status === "inactive");
      const target = u ?? data.users[0];
      return { scenario, outcome: "failure", code: "ACCOUNT_INACTIVE", targetId: target.id, note: `Account ${target.institutionalId} is inactive; login refused.` };
    }
    case "s04": {
      const u = user((x) => x.status === "suspended");
      const target = u ?? data.users[0];
      return { scenario, outcome: "failure", code: "ACCOUNT_SUSPENDED", targetId: target.id, note: `Account ${target.institutionalId} is suspended.` };
    }
    case "s05": {
      return { scenario, outcome: "failure", code: "MISSING_EMAIL", note: "External identity has no verified email; cannot match an account." };
    }
    case "s06": {
      // Duplicate detection runs against the provided import rows. The forced
      // scenario input (scenarioInput) supplies a batch with a repeated email,
      // so the failure is deterministic and reproducible.
      const seen = new Map<string, number>();
      for (const r of rows) {
        const e = String(r.email ?? "").toLowerCase();
        if (e) seen.set(e, (seen.get(e) ?? 0) + 1);
      }
      const dup = [...seen.entries()].find(([, n]) => n > 1);
      const total = rows.length;
      const summary = { total, valid: total - (dup ? 1 : 0), rejected: dup ? 1 : 0, duplicates: dup ? 1 : 0, status: dup ? ("partial" as const) : ("completed" as const) };
      return {
        scenario,
        outcome: dup ? "failure" : "success",
        code: dup ? "DUPLICATE_EMAIL" : "OK",
        import: summary,
        note: dup
          ? `${dup[0]} appears ${dup[1]}× in the import; one row quarantined.`
          : "No duplicate emails in the import rows.",
      };
    }
    case "s07": {
      // Find a subject already linked to one account, then a different account
      // trying to claim it -> conflict (mirrors linkIdentity's guard).
      const bySubject = new Map<string, ExternalIdentity>();
      for (const i of data.identities) bySubject.set(i.externalSubject, i);
      const conflict = data.identities.find((i) => i.linkStatus === "conflict") ?? null;
      if (conflict) {
        return { scenario, outcome: "conflict", code: "IDENTITY_ALREADY_LINKED", targetId: conflict.userId, note: `Google subject is already linked to another account (conflict on ${conflict.externalSubject}).` };
      }
      const s = [...bySubject.values()][0];
      return { scenario, outcome: s ? "conflict" : "success", code: s ? "IDENTITY_ALREADY_LINKED" : "OK", targetId: s?.userId, note: s ? `Subject already claimed; link rejected.` : "No existing link." };
    }
    case "s08": {
      const clean = data.users.slice(0, 50).map((u) => ({ institutionalId: u.institutionalId, email: u.email, fullName: u.fullName }));
      const valid = clean.length;
      return { scenario, outcome: "success", code: "OK", import: { total: valid, valid, rejected: 0, duplicates: 0, status: "completed" }, note: `${valid} rows validated & committed; batch completed.` };
    }
    case "s09": {
      const total = rows.length;
      // Count the intentionally-malformed rows (invalid email domain) as rejected.
      const rejected = rows.filter((r) => {
        const e = String(r.email ?? "");
        return e === "" || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
      }).length;
      return { scenario, outcome: "failure", code: "PARTIAL_REJECTED", import: { total, valid: total - rejected, rejected, duplicates: 0, status: "partial" }, note: `${total - rejected} committed, ${rejected} rejected; batch partial.` };
    }
    case "s10": {
      const count = Math.min(8, data.users.length);
      return { scenario, outcome: "success", code: "OK", note: `Role change applied to ${count} selected users.` };
    }
    case "s11": {
      const s = data.sessions.find((x) => x.status === "active");
      return { scenario, outcome: "success", code: "OK", targetId: s?.id, note: s ? `Session ${s.sessionIdMasked} revoked.` : "No active session to revoke." };
    }
    case "s12": {
      const p = data.providers.find((x) => x.kind === "keycloak") ?? data.providers[0];
      return { scenario, outcome: "failure", code: "PROVIDER_UNAVAILABLE", targetId: p?.id, note: `${p?.name ?? "Provider"} health check failed (unavailable).` };
    }
    default:
      return { scenario, outcome: "success", code: "OK", note: scenario.summary };
  }
}

/** A stable scenario input for each scenario id (for the UI "run" button). */
export function scenarioInput(id: string, data: SeedData): ScenarioInput {
  const s = SCENARIOS.find((x) => x.id === id);
  const provider = "google";
  switch (id) {
    case "s02": return { provider, externalSubject: "google-sub-unknown", verifiedEmail: "ghost@jntucej.ac.in" };
    case "s05": return { provider, externalSubject: "google-sub-nomail", verifiedEmail: null };
    case "s07": {
      const c = data.identities.find((i) => i.linkStatus === "conflict");
      return { provider, externalSubject: c?.externalSubject ?? "google-sub-x", verifiedEmail: c?.verifiedEmail ?? "someone@jntucej.ac.in" };
    }
    case "s08": case "s09": {
      const n = id === "s09" ? 40 : 50;
      const rows = data.users.slice(0, n).map((u) => ({ institutionalId: u.institutionalId, email: u.email, fullName: u.fullName, department: u.department ?? "CSE" }));
      if (id === "s09") { for (let i = 0; i < Math.min(5, rows.length); i++) rows[i + 1] = { ...rows[i + 1], email: `bad@${i}` }; }
      return { provider, externalSubject: "-", verifiedEmail: null, rows };
    }
    case "s06": {
      // Force a duplicate: two rows share the same institutional email.
      const u = data.users[0];
      const rows = [
        { institutionalId: `${u.institutionalId}-A`, email: u.email, fullName: `${u.fullName} A` },
        { institutionalId: `${u.institutionalId}-B`, email: u.email, fullName: `${u.fullName} B` },
        { institutionalId: `${u.institutionalId}-C`, email: `other@jntucej.ac.in`, fullName: "Other C" },
      ];
      return { provider, externalSubject: "-", verifiedEmail: null, rows };
    }
    case "s11": {
      const s = data.sessions.find((x) => x.status === "active");
      return { provider, externalSubject: "-", verifiedEmail: null, sessionId: s?.id };
    }
    default: {
      const u = data.users[0];
      return { provider, externalSubject: `google-sub-${u.institutionalId.toLowerCase()}`, verifiedEmail: u.email };
    }
  }
}

export interface ScenarioReport {
  scenario: Scenario;
  input: ScenarioInput;
  result: ScenarioResult;
}

/** Run every scenario deterministically against a dataset. */
export function runScenarioSuite(data: SeedData): ScenarioReport[] {
  return SCENARIOS.map((s) => {
    const input = scenarioInput(s.id, data);
    return {
      scenario: s,
      input,
      result: simulateScenario(s.id, data, input),
    };
  });
}

// Re-export the dataset shapes for the API layer.
export type { InstitutionalUser, IdentityProvider, ImportBatch, AuditEvent, Role, Permission };
