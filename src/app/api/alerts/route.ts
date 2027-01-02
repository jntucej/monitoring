import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { getAlerts, getDbClient } from "@/lib/db";
import { query as pgQuery } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { getRoleTier } from "@/lib/alert-hierarchy";
import type { Alert } from "@/lib/types";
import { randomUUID } from "crypto";

const ALERTMANAGER_SECRET = process.env.ALERTMANAGER_WEBHOOK_TOKEN;

const ALLOWED_SEVERITIES = ["low", "medium", "high", "critical", "info", "warning"];

/**
 * Resolve the caller's effective tier from the trusted auth context.
 * Multi-role users get the highest tier among their roles so they see
 * the most permissive set of alerts.
 */
function callerTier(auth: { role: string; roles?: string[] }): number {
  const roles = auth.roles?.length ? auth.roles : [auth.role];
  return roles.reduce((max, r) => Math.max(max, getRoleTier(r)), 0);
}

function alertVisibleTo(auth: { role: string; roles?: string[] }, alert: Alert): boolean {
  const { role, roles } = auth;
  const tier = callerTier(auth);

  // Tier gate: user tier must be >= the alert's minimum tier.
  const minTier = alert.minTier;
  if (typeof minTier === "number" && tier < minTier) return false;

  // Role gate: visibleToRoles undefined/null/empty => visible to all
  // callers; otherwise the caller's primary or any of their roles must
  // be in the list.
  const visibleToRoles = alert.visibleToRoles;
  if (Array.isArray(visibleToRoles) && visibleToRoles.length > 0) {
    const roleSet = new Set(roles?.length ? roles : [role]);
    if (!visibleToRoles.some((r: unknown) => typeof r === "string" && roleSet.has(r))) {
      return false;
    }
  }

  return true;
}

/**
 * GET /api/alerts
 * Query params:
 *   resolved=true|false  -> filter by resolution status (omit to get all)
 *   severity=low|medium|high|critical -> filter by severity (e.g. ?severity=critical
 *   for "critical only"; omit to show all)
 *
 * Results are pre-filtered per caller: only alerts whose minTier and
 * visibleToRoles gates pass for the requesting user are returned, so
 * different roles see different alert sets.
 */
async function handleGet(
  req: NextRequest,
  { auth }: { auth: { role: string; roles?: string[] } }
) {
  try {
    const params = req.nextUrl.searchParams;
    const resolvedParam = params.get("resolved");
    const severity = params.get("severity");

    let data: Alert[] = await getAlerts();

    // Role + tier filtering based on the trusted auth context
    data = data.filter((a) => alertVisibleTo(auth, a));

    if (resolvedParam === "true") {
      data = data.filter((a) => a.resolved);
    } else if (resolvedParam === "false") {
      data = data.filter((a) => !a.resolved);
    }
    if (severity && ALLOWED_SEVERITIES.includes(severity.toLowerCase())) {
      data = data.filter((a) => a.severity?.toLowerCase() === severity.toLowerCase());
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("Error fetching alerts:", error);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to load alerts" } },
      { status: 500 }
    );
  }
}

/**
 * POST /api/alerts
 * Ingest Alertmanager webhook payloads into the alerts table.
 * Auth: shared secret in Authorization: Bearer <ALERTMANAGER_WEBHOOK_SECRET>.
 */
async function handlePost(req: NextRequest) {
  const authHeader = req.headers.get("authorization") ?? "";
  const provided = authHeader.replace(/^Bearer\s*/i, "");

  if (!ALERTMANAGER_SECRET || provided !== ALERTMANAGER_SECRET) {
    return NextResponse.json(
      { success: false, error: { code: "UNAUTHORIZED", message: "Invalid webhook secret" } },
      { status: 401 }
    );
  }

  let body: {
    version?: string;
    status?: string;
    groupLabels?: Record<string, string>;
    commonLabels?: Record<string, string>;
    commonAnnotations?: Record<string, string>;
    externalUrl?: string;
    alerts: Array<{
      status?: string;
      labels?: Record<string, string>;
      annotations?: Record<string, string>;
      startsAt?: string;
      endsAt?: string;
      generatorURL?: string;
    }>;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "BAD_REQUEST", message: "Invalid JSON payload" } },
      { status: 400 }
    );
  }

  const alerts = Array.isArray(body.alerts) ? body.alerts : [];
  const db = getDbClient();
  const severityMap: Record<string, string> = {
    critical: "critical",
    warning: "high",
    info: "low",
    none: "low",
  };

  const rows = alerts.map((a) => {
    const labels = a.labels ?? {};
    const annotations = a.annotations ?? {};
    const severity = (labels.severity ?? "warning").toLowerCase();
    const dbSeverity = severityMap[severity] ?? "medium";
    const startsAt = a.startsAt ?? new Date().toISOString();
    const resolved = a.status === "resolved";
    const resolvedAt = resolved ? new Date().toISOString() : null;

    return {
      id: randomUUID(),
      severity: dbSeverity,
      title: labels.alertname ?? annotations.summary ?? "Security alert",
      message: annotations.description ?? annotations.summary ?? "No description",
      timestamp: startsAt,
      resolved,
      resolved_at: resolvedAt,
      resource_type: labels.job ?? "security",
      resource_id: labels.instance ?? null,
      detail: JSON.stringify({
        generatorURL: a.generatorURL ?? null,
        groupLabels: body.groupLabels ?? null,
        commonLabels: body.commonLabels ?? null,
        externalUrl: body.externalUrl ?? null,
        endsAt: a.endsAt ?? null,
      }),
      created_by: null,
    };
  });

  try {
    // Phase 3 §3C: batch insert via a single parameterized statement so the
    // RLS gate_app INSERT policy (payload-validity WITH CHECK) is enforced
    // per row, and a malformed batch fails atomically. The shared-secret
    // webhook auth already gates the route; this is defense-in-depth at the
    // DB layer (no direct queue-style bulk write path).
    if (rows.length > 0) {
      const colNames = [
        "id","severity","title","message","timestamp","resolved",
        "resolved_at","resource_type","resource_id","detail","created_by",
      ] as const;
      const valuePlaceholders = colNames.map((_, i) => `$${i + 1}`);
      const params: unknown[] = [];
      for (const row of rows) {
        colNames.forEach((col) => params.push(row[col]));
      }
      const insertSql = `INSERT INTO alerts (${colNames.join(", ")}) VALUES (${valuePlaceholders.join(", ")})`;
      await pgQuery(insertSql, params);
    }
    return NextResponse.json({ success: true, inserted: rows.length });
  } catch (error) {
    console.error("Error inserting alerts:", error);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to insert alerts" } },
      { status: 500 }
    );
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/alerts",
  auth: "user",
  requiredRole: ['admin', 'sysadmin', 'supervisor', 'principal', 'vice_principal', 'dean', 'hod'],
  rateLimit: { keyPrefix: 'alerts_list', maxRequests: 60 },
});

export const POST = withApiChain(handlePost, {
  route: "/api/alerts",
  auth: "none",
  rateLimit: { keyPrefix: 'alerts_webhook', maxRequests: 120 },
});
