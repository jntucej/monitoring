import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

/**
 * /api/sysadmin/modules — the SINGLE aggregation endpoint for the dashboard's
 * "More Modules" catch-all workbench. The client hits this ONE URL and gets
 * every module's live summary, so the dashboard is decoupled from the 12+
 * individual module endpoints (which stay for the legacy pages).
 *
 * Each module resolves independently; a failing module reports
 * { ok: false, error } instead of crashing the whole response, so the panel
 * degrades gracefully.
 */
type ModuleKey =
  | "alerts" | "jobs" | "autonomous" | "security" | "sessions"
  | "database" | "backup" | "notifications" | "feature-flags"
  | "departments" | "classes" | "students" | "parents";

async function fetchModule(base: string, path: string): Promise<Record<string, unknown>> {
  try {
    const r = await fetch(`${base}${path}`, { cache: "no-store" });
    if (!r.ok) return { ok: false, status: r.status };
    const j = await r.json().catch(() => ({}));
    return { ok: true, data: j?.data ?? j };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "fetch failed" };
  }
}

async function implGet(req: NextRequest, _ctx: ApiChainContext<unknown, AuthContext>) {
  // Resolve the API base from the incoming request so this works in both the
  // same-origin and cross-origin (dev) cases.
  const base = req.nextUrl.origin;
  const modulePaths: Record<ModuleKey, string> = {
    alerts: "/api/admin/alerts/overview",
    jobs: "/api/admin/jobs/overview",
    autonomous: "/api/sysadmin/autonomous-monitoring",
    security: "/api/sysadmin/security-posture",
    sessions: "/api/admin/sessions",
    database: "/api/sysadmin/database-health",
    backup: "/api/sysadmin/backup-status",
    notifications: "/api/admin/platform/notifications/overview",
    "feature-flags": "/api/admin/platform/feature-flags/overview",
    departments: "/api/departments",
    classes: "/api/classes",
    students: "/api/students",
    parents: "/api/parents",
  };
  const keys = Object.keys(modulePaths) as ModuleKey[];
  type Row = { key: ModuleKey; endpoint: string; ok?: boolean; data?: unknown; error?: string; status?: number };
  const results: Row[] = await Promise.all(
    keys.map(async (k) => ({ key: k, endpoint: modulePaths[k], ...(await fetchModule(base, modulePaths[k])) })) as unknown as Row[]
  );

  return ok({
    generated_at: new Date().toISOString(),
    modules: results,
    summary: {
      total: results.length,
      healthy: results.filter((r) => r.ok).length,
      failing: results.filter((r) => !r.ok).length,
    },
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/sysadmin/modules",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
});
