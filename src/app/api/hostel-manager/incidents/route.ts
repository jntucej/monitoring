// /api/hostel-manager/incidents/route.ts
// Discipline incident log (STEP 3.7): deputy_warden logs; only
// chief_warden escalates to DEBARRED (two-person chain:
// incident → chief_warden → HOD flag → dean/principal approval).

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import {
  resolveHostelScope,
  resolveStudentHostelByUserId,
  scopeAllowsStudent,
  scopeToStudentGender,
} from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

async function implGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;

  // Block + gender scoping: privileged callers see the whole log; scoped
  // roles are filtered to their block and, when the scope is gender-specific,
  // to incidents whose student gender matches. Unassigned scoped roles see
  // nothing (fail-closed).
  let block: string | null = null;
  let studentGender: "male" | "female" | null = null;
  if (auth.role !== "admin" && auth.role !== "sysadmin") {
    const scope = await resolveHostelScope(auth);
    if (!scope.isPrivileged) {
      if (!scope.allowed) return ok({ incidents: [] });
      block = scope.block;
      studentGender = scopeToStudentGender(scope.gender);
    }
  }

  const { rows } = await query(
    `SELECT id, student_id, hostel_block, category, description, status,
            logged_by, logged_at, escalated_by, escalated_at
       FROM public.hostel_incidents h
      WHERE ($1::text IS NULL OR UPPER(h.hostel_block) = UPPER($1))
        ${studentGender ? `AND EXISTS (
             SELECT 1 FROM public.student_details sd
              WHERE sd.user_id = h.student_id AND sd.gender = $2)` : ""}
      ORDER BY logged_at DESC NULLS LAST
      LIMIT 100`,
    studentGender ? [block, studentGender] : [block],
  );
  return ok({ incidents: rows });
}

async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const body = (await req.json().catch(() => null)) as {
    studentId?: string;
    hostelBlock?: string;
    category?: string;
    description?: string;
  } | null;
  if (!body?.studentId || !body.description?.trim()) {
    return fail("VALIDATION_ERROR", "studentId and description required", 400);
  }
  const category = body.category ?? "MISCONDUCT";

  // The incident is logged against the student's actual hostel block
  // (student_details is authoritative), falling back to the supplied value.
  const info = await resolveStudentHostelByUserId(body.studentId);

  // Scoped roles may only log incidents for students in their own block and
  // gender (fail-closed when the student's block/gender is unknown).
  if (auth.role !== "admin" && auth.role !== "sysadmin") {
    const scope = await resolveHostelScope(auth);
    if (!scopeAllowsStudent(scope, info)) {
      return fail("FORBIDDEN_HOSTEL_SCOPE", "Student is outside your hostel block/gender scope", 403);
    }
  }
  const blockForInsert = info.block ?? body.hostelBlock ?? null;

  const { rows } = await query(
    `INSERT INTO public.hostel_incidents
       (student_id, hostel_block, category, description, logged_by)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, status`,
    [body.studentId, blockForInsert, category, body.description.trim(), auth.userId],
  );
  await recordMutationAudit({
    actorId: auth.userId, roleContext: auth.role, action: "hostel_incident_log",
    resource: "hostel_incidents", resourceId: rows[0].id,
    afterState: { category, block: blockForInsert },
  });
  return ok(rows[0]);
}

// Escalate: chief_warden only → routes to academic-status two-person flow.
async function implEscalate(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const body = (await req.json().catch(() => null)) as {
    incidentId?: string;
    action?: string; // DEBAR | SUSPEND | NONE
    reason?: string;
  } | null;
  if (auth.role !== "chief_warden" && auth.role !== "principal") {
    return fail("FORBIDDEN", "Only the Chief Warden (Principal) can escalate", 403);
  }
  if (!body?.incidentId || !body.action) {
    return fail("VALIDATION_ERROR", "incidentId and action (DEBAR|SUSPEND) required", 400);
  }
  const { rows } = await query<{ student_id: string }>(
    `SELECT student_id FROM public.hostel_incidents WHERE id = $1`, [body.incidentId]);
  if (rows.length === 0) return fail("NOT_FOUND", "Incident not found", 404);

  // Mark the incident escalated, then park the academic flag in two-person
  // pending state (the HOD/dean chain completes it — see
  // /api/academic-status/pending). chief_warden is an approver role, so
  // this write goes straight to effective + flag_status.
  await query(
    `UPDATE public.hostel_incidents
        SET status = 'ESCALATED', escalated_by = $2, escalated_at = now()
      WHERE id = $1`,
    [body.incidentId, auth.userId],
  );
  const statusMap: Record<string, string> = { DEBAR: "DEBARRED", SUSPEND: "SUSPENDED" };
  const acad = statusMap[body.action];
  if (acad) {
    await query(
      `UPDATE public.student_details
          SET academic_status = $1, status_reason = $2, status_set_at = now()
        WHERE user_id = $3`,
      [acad, `Hostel incident escalation (id ${body.incidentId})`, rows[0].student_id],
    );
    await query(
      `UPDATE public.users SET flag_status = $1 WHERE id = $2`,
      [acad, rows[0].student_id],
    );
  }
  await recordMutationAudit({
    actorId: auth.userId, roleContext: auth.role, action: "hostel_incident_escalate",
    resource: "hostel_incidents", resourceId: body.incidentId,
    afterState: { action: body.action, academicStatus: acad ?? null },
  });
  return ok({ incidentId: body.incidentId, escalatedTo: acad ?? null });
}

export const GET = withApiChain(implGet, {
  route: "/api/hostel-manager/incidents",
  auth: "user",
  requiredRole: ["hostel_manager", "deputy_warden", "chief_warden", "principal", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "hostel-incidents-get", maxRequests: 30, windowMs: 60_000 },
});

export const POST = withRateLimit(
  withMutationGuard(implPost, { requiredRole: ["deputy_warden", "hostel_manager", "chief_warden", "admin", "sysadmin"] }),
  { keyPrefix: "hostel-incidents-post", maxRequests: 10, windowMs: 60_000 },
);
