import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/sysadmin/sentinel/incidents
 * Query params:
 *   status=OPEN|ACKNOWLEDGED|INVESTIGATING|MITIGATED|RESOLVED|CLOSED
 *   severity=INFO|LOW|MEDIUM|HIGH|CRITICAL
 *   limit (max 200)
 *
 * Read-only. Returns live incidents; role-gated to security-relevant roles.
 */
async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const url = new URL(req.nextUrl.href);
  const allowedRoles = ["super_admin", "admin", "principal", "vice_principal", "sysadmin", "supervisor", "security_lead", "operator", "hod"];
  if (!allowedRoles.includes(ctx.auth.role)) {
    return fail("FORBIDDEN", "role not in sentinel scope", 403);
  }
  const status = url.searchParams.get("status") ?? "";
  const severity = url.searchParams.get("severity") ?? "";
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 50), 200);

  const where: string[] = [];
  const params: unknown[] = [];
  if (status) { params.push(status); where.push(`s.status = $${params.length}`); }
  if (severity) { params.push(severity); where.push(`s.severity = $${params.length}`); }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const { rows } = await query(
    `SELECT s.id::text, s.severity, s.status, s.title, s.summary, s.source_entity, s.detected_by,
            s.first_seen_at, s.last_seen_at, s.occurrence_count,
            u.name AS acknowledged_by_name
       FROM public.security_incidents s
       LEFT JOIN public.users u ON u.id = s.acknowledged_by
       ${whereSql}
      ORDER BY CASE s.severity WHEN 'CRITICAL' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 WHEN 'LOW' THEN 3 ELSE 4 END, s.last_seen_at DESC
      LIMIT $${params.length + 1}`,
    [...params, limit]
  );
  return ok({ rows, count: rows.length });
}

/**
 * POST /api/sysadmin/sentinel/incidents
 * Body: { action: "create" | "acknowledge" | "resolve" | "close", ... }
 * create: { title, severity, source_entity?, source_ref?, summary?, evidence? }
 * acknowledge/resolve/close: { id, note?, resolution_note? }
 */
async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const url = new URL(req.nextUrl.href);
  const allowedRoles = ["super_admin", "admin", "principal", "vice_principal", "sysadmin", "supervisor", "security_lead", "operator", "hod"];
  if (!allowedRoles.includes(ctx.auth.role)) {
    return fail("FORBIDDEN", "role not in sentinel scope", 403);
  }
  const body = (await req.json()) as Record<string, unknown>;
  const action = (body.action ?? "") as string;
  const user = { id: ctx.auth.userId, role: ctx.auth.role };

  switch (action) {
    case "create": {
      const title = (body.title ?? "").toString().trim();
      if (!title) return fail("VALIDATION_ERROR", "title required", 400);
      const severity = (body.severity ?? "MEDIUM").toString().toUpperCase();
      if (!["INFO","LOW","MEDIUM","HIGH","CRITICAL"].includes(severity)) return fail("VALIDATION_ERROR", "invalid severity", 400);
      const dedupeKey = `manual:${title}:${(body.source_entity ?? "").toString()}`;
      const { rows } = await query(
        `INSERT INTO public.security_incidents (title, severity, source_entity, source_ref, summary, evidence, detected_by, dedupe_key, tenant_id)
         VALUES ($1, $2, $3, $4::uuid, $5, $6, 'manual', $7, 'cej')
         ON CONFLICT (tenant_id, dedupe_key) DO UPDATE
           SET last_seen_at = now(), occurrence_count = security_incidents.occurrence_count + 1
         RETURNING id::text`,
        [title, severity, body.source_entity ?? null,
         body.source_ref ? String(body.source_ref) : null,
         body.summary ?? null,
         JSON.stringify(body.evidence ?? {}), dedupeKey]
      );
      // Outbox event (schema: id uuid PK, event_type, payload jsonb, status)
      await query(
        `INSERT INTO public.domain_outbox (event_type, payload, status)
         VALUES ('security.incident', $1, 'PENDING')`,
        [JSON.stringify({
          incident_id: rows[0].id,
          title,
          severity,
          source_entity: body.source_entity ?? null,
        })]
      );
      return ok({ id: rows[0].id });
    }
    case "acknowledge": {
      const id = (body.id ?? "").toString();
      if (!id) return fail("VALIDATION_ERROR", "id required", 400);
      await query(
        `UPDATE public.security_incidents
           SET status = 'ACKNOWLEDGED', acknowledged_by = $1, acknowledged_at = now(), updated_at = now()
         WHERE id = $2::uuid`,
        [user.id, id]
      );
      return ok({ id, status: "ACKNOWLEDGED" });
    }
    case "resolve":
    case "close": {
      const id = (body.id ?? "").toString();
      if (!id) return fail("VALIDATION_ERROR", "id required", 400);
      const newStatus = action === "close" ? "CLOSED" : "RESOLVED";
      await query(
        `UPDATE public.security_incidents
           SET status = $1, resolved_by = $2::uuid, resolved_at = now(), resolution_note = $3, updated_at = now()
         WHERE id = $4::uuid`,
        [newStatus, user.id, (body.resolution_note ?? body.note ?? "").toString() || null, id]
      );
      // Outbox event
      await query(
        `INSERT INTO public.domain_outbox (event_type, payload, status)
         VALUES ('security.incident', $1, 'PENDING')`,
        [JSON.stringify({
          incident_id: id,
          status: newStatus,
          resolution_note: (body.resolution_note ?? body.note ?? "").toString() || null,
          actor: user.id,
        })]
      );
      return ok({ id, status: newStatus });
    }
    default:
      return fail("VALIDATION_ERROR", `unknown action: ${action}`, 400);
  }
}

export const GET = withAuthorization(handleGet, {});
export const POST = withAdminMutation(handlePost, {});
