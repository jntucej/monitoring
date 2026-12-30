import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

// Hoisted mutable detector results — the test pushes the exact IntegrityIssue[]
// each runIntegrityDetection() call should return (shifted off in order).
const detectState = vi.hoisted(() => ({ stack: [] as unknown[][] }));
vi.mock("@/lib/integrity-center", () => ({
  runIntegrityDetection: vi.fn(async () => detectState.stack.shift() ?? []),
}));

vi.mock("@/lib/integrity/reconcile", () => ({
  reconcileIntegrity: vi.fn(async () => ({
    detected: 0,
    created: 0,
    reaffirmed: 0,
    resolved: 0,
    assigned: 0,
    notified: 0,
  })),
}));

vi.mock("@/lib/integrity/trigger-verify", () => ({
  verifyTriggerCaptured: vi.fn(async () => new Set(["users", "student_details", "faculty_assignments", "class_rosters"])),
}));

import { runIntegrityDetection } from "@/lib/integrity-center";
import { verifyTriggerCaptured } from "@/lib/integrity/trigger-verify";
import {
  DOMAINS,
  DOMAIN_IDS,
  getDomain,
  revalidateTargets,
} from "@/lib/integrity/domains";
import {
  domainVerify,
  domainSummary,
  domainIssues,
  domainTables,
} from "@/lib/integrity/domain-capabilities";
import type { AuthContext } from "@/lib/authContext";

const auth = (role: string, userId = "u-1"): AuthContext =>
  ({ role, userId, sessionVersion: 1 }) as unknown as AuthContext;

// Registry integrity — the "ten domains are data" invariant.
describe("integrity domain registry", () => {
  it("exposes all ten domains with required fields", () => {
    expect(DOMAIN_IDS).toHaveLength(10);
    for (const id of DOMAIN_IDS) {
      const d = DOMAINS[id];
      expect(d.id).toBe(id);
      expect(d.label).toBeTruthy();
      expect(Array.isArray(d.relationships)).toBe(true);
      expect(Array.isArray(d.dependents)).toBe(true);
      expect(d.correctionHref("abc")).toBeTypeOf("string");
    }
  });

  // Drift guard: every rule id the registry references must exist in the
  // detector catalog (I-01..I-15) — a placeholder rule id silently blinds
  // an entire domain (caught: faculty I-11/I-12 naming mismatch).
  const KNOWN_DETECTOR_RULES = new Set([
    "I-01-student-without-details",
    "I-02-dangling-enrollment-class",
    "I-03-missing-current-enrollment",
    "I-04-department-identifier-mismatch",
    "I-05-duplicate-active-enrollment",
    "I-06-class-roster-drift",
    "I-07-cross-department-faculty-assignment",
    "I-08-stale-outbox-event",
    "I-09-hostel-allocation-orphan",
    "I-10-missing-department-workplace",
    "I-11-faculty-unassigned",
    "I-12-faculty-subject-no-class",
    "I-13-faculty-subject-mismatch",
    "I-14-duplicate-active-slot",
    "I-15-attendance-session-no-timetable-source",
  ]);
  it("registry rule ids never drift from the detector catalog", () => {
    for (const d of DOMAIN_IDS.map((id) => DOMAINS[id])) {
      for (const rule of d.ruleIds) {
        expect(KNOWN_DETECTOR_RULES.has(rule), `${d.id} references unknown rule '${rule}'`).toBe(true);
      }
      for (const rel of d.relationships) {
        for (const rule of rel.rules) {
          expect(KNOWN_DETECTOR_RULES.has(rule), `${d.id}.${rel.key} references unknown rule '${rule}'`).toBe(true);
        }
      }
    }
  });

  it("getDomain rejects unknown ids", () => {
    expect(getDomain("nonexistent")).toBeUndefined();
    expect(getDomain("faculty")).toBeDefined();
  });

  it("dependency map follows spec §6 (faculty change revalidates its owned relationships)", () => {
    // spec: "Faculty created or updated → Revalidate: department, subject
    // assignments, class assignments, timetable" = the faculty domain's own
    // `dependents` list (what a faculty record must stay wired to).
    expect(DOMAINS.faculty.dependents).toEqual(
      expect.arrayContaining(["classes", "subjects", "timetables", "attendance"]),
    );
    // Reverse direction: a class change affects the domains that depend on it.
    const targets = revalidateTargets("classes");
    expect(targets).toContain("students");
    expect(targets).toContain("attendance");
  });
});

describe("domain capabilities (offline, mocked postgres)", () => {
  beforeEach(() => mockQuery.mockReset());

  it("summary is scope-leak-free: HOD without department sees zero", async () => {
    // HOD dept lookup (query #1) returns no department → scope clause `AND 1=0`.
    // Then the three summary queries (sev/owner/lastScan) — all scoped to zero.
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // dept lookup → null
      .mockResolvedValueOnce({ rows: [] }) // sev
      .mockResolvedValueOnce({ rows: [] }) // owner
      .mockResolvedValueOnce({ rows: [] }); // lastScan
    const res: any = await domainSummary(DOMAINS.faculty, auth("hod"));
    expect(res.openIssues).toBe(0);
    // The scoped summary SQL must contain the no-leak guard.
    const calls = mockQuery.mock.calls.map((c) => String(c[0]));
    expect(calls.some((s) => s.includes("AND 1=0"))).toBe(true);
  });

  it("admin sees the full system view (no scope clause)", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // sev (no open issues)
      .mockResolvedValueOnce({ rows: [] }) // owner
      .mockResolvedValueOnce({ rows: [{ ts: null }] }); // last scan
    const res: any = await domainSummary(DOMAINS.faculty, auth("admin"));
    expect(res.openIssues).toBe(0);
    expect(res.authScoped).toBe("admin");
  });

  it("issues are rule-scoped to the domain (students never return faculty rules)", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // issue rows
      .mockResolvedValueOnce({ rows: [{ n: 0 }] }); // total
    const q = { page: 1, limit: 10 };
    await domainIssues(DOMAINS.students, q, auth("admin"));
    const sql = String(mockQuery.mock.calls[0][0]);
    expect(sql).toContain("I-01-student-without-details");
    expect(sql).not.toContain("I-07-cross-department-faculty-assignment");
    // Valid Postgres array form, never the multiple-arg ANY('a','b').
    expect(sql).toContain("ANY(ARRAY[");
    expect(sql).not.toMatch(/ANY\('[^']*',\s*'/);
  });

  it("verify is verification-driven: re-runs detectors, never click-resolves", async () => {
    const issue = {
      issueId: "I-11-faculty-unassigned",
      rule: "x",
      severity: "high" as const,
      entity: "user/faculty",
      affected: { facultyId: "f-1" },
      expected: "",
      actual: "",
      evidence: "",
      affectedModules: [],
      recommendedCorrection: "",
      fixable: false,
      approvalRequired: "admin" as const,
      detectionTimestamp: new Date().toISOString(),
    };
    detectState.stack = [[issue], []];
    const r: any = await domainVerify(DOMAINS.faculty, "f-1");
    expect(r.status).toBe("STILL_OPEN");
    expect(r.clean).toBe(false);
    expect(r.open_rules).toEqual(["I-11-faculty-unassigned"]);

    const r2: any = await domainVerify(DOMAINS.faculty, "f-1");
    expect(r2.status).toBe("CLEAN");

    // Domains without detectors refuse to guess (no detector call).
    const r3: any = await domainVerify(DOMAINS.complaints, "c-1");
    expect(r3.status).toBe("NO_DETECTOR");
    expect(vi.mocked(runIntegrityDetection)).toHaveBeenCalledTimes(2);
  });
});

describe("tables capability (offline, mocked postgres + live trigger check)", () => {
  beforeEach(() => {
    mockQuery.mockReset();
    vi.mocked(verifyTriggerCaptured).mockReset();
    vi.mocked(verifyTriggerCaptured).mockResolvedValue(
      new Set(["users", "student_details", "class_rosters", "faculty_assignments"]),
    );
  });

  it("returns registered tables with exact counts, PKs, detectors and scoped open counts", async () => {
    // admin → scopeClause short-circuits (no query), so mockQuery sees:
    //   #1 the UNION ALL row-counts, #2 the grouped open-issues query.
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          { t: "users", n: "2791" },
          { t: "student_details", n: "1534" },
          { t: "class_rosters", n: "1524" },
          { t: "class_sections", n: "2" },
        ],
      })
      .mockResolvedValueOnce({
        rows: [{ rule: "I-01-student-without-details", open: 3, last: "2026-12-29T00:00:00Z" }],
      });

    const res: any = await domainTables(DOMAINS.students, auth("admin"));
    expect(res.tables).toHaveLength(4);
    const byName = Object.fromEntries(res.tables.map((t: any) => [t.table_name, t]));

    expect(byName["public.users"].row_count).toBe(2791);
    expect(byName["public.users"].primary_key).toEqual(["id"]);
    expect(byName["public.users"].trigger_captured).toBe(true); // live-verified
    expect(byName["public.users"].open_issue_count).toBe(3); // I-01 attributed
    expect(byName["public.users"].last_reconciled_at).toBe("2026-12-29T00:00:00Z");

    // class_sections: registered but no detectors + no trigger → UNCOVERED with gaps.
    expect(byName["public.class_sections"].coverage_status).toBe("UNCOVERED");
    expect(byName["public.class_sections"].coverage_gaps).toEqual(
      expect.arrayContaining(["no detector", "reconcile-only (no live trigger)"]),
    );
  });

  it("does NOT infer trigger capture from the registry — a dropped trigger shows as reconcile-only", async () => {
    vi.mocked(verifyTriggerCaptured).mockResolvedValueOnce(new Set(["users"])); // class_rosters absent
    mockQuery
      .mockResolvedValueOnce({ rows: [{ t: "users", n: "1" }, { t: "class_rosters", n: "2" }] })
      .mockResolvedValueOnce({ rows: [] });
    const res: any = await domainTables(DOMAINS.students, auth("admin"));
    const roster = res.tables.find((t: any) => t.table_name === "public.class_rosters");
    expect(roster.trigger_captured).toBe(false);
    expect(roster.capture_mode).toBe("RECONCILE_ONLY");
  });

  it("never fabricates a zero when a count cannot be obtained", async () => {
    mockQuery.mockRejectedValueOnce(new Error("relation does not exist")); // counts fail
    mockQuery.mockResolvedValueOnce({ rows: [] }); // issues query still fine
    const res: any = await domainTables(DOMAINS.students, auth("admin"));
    for (const t of res.tables) {
      expect(t.row_count).toBeNull();
      expect(t.row_count_available).toBe(false);
    }
    // But open-issue counts are still available and correct.
    expect(res.tables[0].open_issue_count_available).toBe(true);
  });

  it("scopes the trigger-verified open-issue query to the role (HOD)", async () => {
    // Call order in domainTables: (1) UNION ALL counts, (2) HOD dept-lookup
    // inside scopeClause, (3) the scoped grouped issues query.
    mockQuery
      .mockResolvedValueOnce({ rows: [{ t: "users", n: "10" }] }) // counts
      .mockResolvedValueOnce({ rows: [{ dept: "CSE" }] }) // HOD dept lookup
      .mockResolvedValueOnce({ rows: [] }); // scoped issues
    const res: any = await domainTables(DOMAINS.students, auth("hod", "hod-1"));
    expect(res.issuesScopedToRole).toBe("hod");
    // The issues query (3rd mockQuery call) must carry the scope guard + dept.
    const issuesCall = mockQuery.mock.calls[2];
    expect(String(issuesCall[0])).toContain("owner_scope = $1");
    expect(issuesCall[1]).toEqual(["CSE"]);
  });
});
