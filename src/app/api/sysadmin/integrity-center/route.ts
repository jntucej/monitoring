// src/app/api/sysadmin/integrity-center/route.ts
// GET /api/sysadmin/integrity-center
//
// Read-only academic data-integrity detection (CEJOS Integrity Center).
// Extends the academic_hierarchy_guard infrastructure — detection only,
// never repair.
//
// Authorization: sysadmin or admin only (withAuthorization default for
// /api/sysadmin/* paths enforces ["admin","sysadmin"]).
//
// Query params:
//   severity=critical|high|medium|low   — filter by severity
//   rule=I-01-student-without-details   — filter by stable issue ID
//   limit=N                              — cap issue instances (default 200, max 500)
//
// Response shape:
//   {
//     success: true,
//     data: {
//       generatedAt: string,
//       totalIssues: number,
//       bySeverity: { critical, high, medium, low },
//       byRule: [{ rule, severity, count }],
//       issues: [IntegrityIssue]   // filtered + capped
//     }
//   }
//
// No student PII beyond record IDs, name and roll/section (the same
// fields a class roster already exposes to faculty). No raw details
// JSON blobs are exposed.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { runIntegrityDetection, type IntegrityIssue } from "@/lib/integrity-center";
import { query } from "@/lib/postgres";
import { errMsg } from "@/lib/err-msg";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> {
  try {
    const sp = _req.nextUrl.searchParams;
    const severityFilter = sp.get("severity");
    const ruleFilter = sp.get("rule");
    const limitRaw = sp.get("limit");
    const limit = Math.min(
      Math.max(Number(limitRaw ?? 200) || 200, 1),
      500,
    );

    const allIssues: IntegrityIssue[] = await runIntegrityDetection();

    const bySeverity: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const i of allIssues) bySeverity[i.severity] = (bySeverity[i.severity] ?? 0) + 1;

    const byRuleMap = new Map<string, { rule: string; severity: IntegrityIssue["severity"]; count: number }>();
    for (const i of allIssues) {
      const existing = byRuleMap.get(i.issueId);
      if (existing) existing.count += 1;
      else byRuleMap.set(i.issueId, { rule: i.issueId, severity: i.severity, count: 1 });
    }
    const byRule = [...byRuleMap.values()].sort(
      (a, b) =>
        ({ critical: 0, high: 1, medium: 2, low: 3 } as const)[a.severity] -
        ({ critical: 0, high: 1, medium: 2, low: 3 } as const)[b.severity] ||
        a.rule.localeCompare(b.rule),
    );

    let filtered = allIssues;
    if (severityFilter && ["critical", "high", "medium", "low"].includes(severityFilter)) {
      filtered = filtered.filter((i) => i.severity === severityFilter);
    }
    if (ruleFilter) {
      filtered = filtered.filter((i) => i.issueId === ruleFilter);
    }
    const issues = filtered.slice(0, limit);

    // Persisted open-issue counts (durable, role-routed state). Degrades
    // gracefully to 0 if the persistence table is not yet migrated so the
    // detection-only contract of this route is preserved.
    let persistedOpen = 0;
    let persistedByOwner: Record<string, number> = {};
    try {
      const open = await query<{ n: number }>(
        `SELECT count(*)::int AS n FROM public.integrity_issues WHERE status IN ('OPEN','ACKNOWLEDGED','IN_PROGRESS','REOPENED')`,
      );
      persistedOpen = open.rows[0]?.n ?? 0;
      const byOwner = await query<{ owner_role: string | null; n: number }>(
        `SELECT owner_role, count(*)::int AS n FROM public.integrity_issues
          WHERE status IN ('OPEN','ACKNOWLEDGED','IN_PROGRESS','REOPENED')
          GROUP BY owner_role ORDER BY count(*) DESC`,
      );
      for (const r of byOwner.rows) persistedByOwner[r.owner_role ?? "unowned"] = r.n;
    } catch {
      // persistence not migrated yet — detection still works, counts stay 0
    }

    return ok({
      generatedAt: new Date().toISOString(),
      totalIssues: allIssues.length,
      persistedOpen,
      persistedByOwner,
      bySeverity,
      byRule,
      returned: issues.length,
      issues,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return fail("INTEGRITY_DETECTION_FAILED", `Integrity detection failed: ${msg}`, 500);
  }
}

export const GET = withApiChain(
  handleGet,
  {
    route: "/api/sysadmin/integrity-center",
    auth: "user",
    requiredRole: ["sysadmin", "admin"],
    rateLimit: { keyPrefix: "integrity_center", maxRequests: 120 },
  },
);
