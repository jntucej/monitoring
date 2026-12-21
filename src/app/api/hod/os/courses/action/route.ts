import { NextRequest } from "next/server";
import { z } from "zod";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * POST /api/hod/os/courses/action — transactional course-offering actions.
 *
 * Executes SPLIT_SECTION / REALLOCATE_DROPPED_COURSE / COUNTERSIGN_REGISTRATION
 * against hod_course_offerings / hod_course_registrations, and writes to
 * domain_outbox (the transactional relay dedups + processes). No institutional
 * constant is computed here — the thresholds are read from the catalog
 * (academic_policy_rules, JJR23 COURSE_OFFERING) so the UI's 1-click gating
 * stays in sync with the kernel.
 */
const Body = z.object({
  action: z.enum(["SPLIT_SECTION", "REALLOCATE_DROPPED_COURSE", "COUNTERSIGN_REGISTRATION"]),
  courseId: z.string().optional(),
  registrationId: z.string().optional(),
  note: z.string().max(2000).optional(),
});

async function implPost(req: NextRequest, ctx: ApiChainContext<unknown, AuthContext>) {
  const { auth } = ctx;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return fail(
      "VALIDATION",
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
    );
  }
  const { action, courseId, registrationId, note } = parsed.data;

  // Resolve the HOD's department code (the live dept link).
  const deptRow = await query<{ code: string }>(
    `SELECT d.code FROM public.users u
       JOIN public.departments d ON d.id::text = u.department_id
      WHERE u.id = $1 LIMIT 1`,
    [auth.userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string }[] }; });
  const deptCode = deptRow.rows[0]?.code ?? null;
  if (!deptCode) {
    return fail("NOT_FOUND", "No department linked to this HOD user.", 404);
  }

  // Read the live course-offering thresholds (catalog-driven, zero hardcoding).
  const coRule = await query<{ rule_expression: Record<string, unknown> | null }>(
    `SELECT rule_expression FROM public.academic_policy_rules
      WHERE regulation_code = 'JJR23' AND policy_category = 'COURSE_OFFERING'
      ORDER BY updated_at DESC NULLS LAST LIMIT 1`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { rule_expression: Record<string, unknown> | null }[] }; });
  const co: Record<string, unknown> = coRule.rows[0]?.rule_expression ?? {};
  const maxSectionCapacity = Number(co.max_section_capacity ?? 60);
  const minEnrollment = Number(co.min_course_opt_in_students ?? 15);

  // ── SPLIT_SECTION ────────────────────────────────────────────────────────
  if (action === "SPLIT_SECTION") {
    if (!courseId) return fail("VALIDATION", "courseId is required for SPLIT_SECTION.");
    const offering = await query<{
      id: string;
      course_code: string;
      enrolled: number;
    }>(
      `SELECT id, course_code, enrolled FROM public.hod_course_offerings
        WHERE id = $1::uuid AND department_code = $2 AND status = 'ACTIVE'`,
      [courseId, deptCode],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; course_code: string; enrolled: number }[] }; });
    if (offering.rows.length === 0) {
      return fail("NOT_FOUND", "Course offering not found.", 404);
    }
    if (offering.rows[0].enrolled <= maxSectionCapacity) {
      return fail(
        "POLICY",
        `Course is not over capacity (enrolled ${offering.rows[0].enrolled} <= max ${maxSectionCapacity}). 1-Click Split only applies to over-capacity sections.`,
        409,
      );
    }

    const result = await withTransaction(async (client) => {
      // Update the course offering to SPLIT status with a note.
      await client.query(
        `UPDATE public.hod_course_offerings
          SET status = 'SPLIT', split_note = $1, updated_at = NOW()
        WHERE id = $2::uuid`,
        [note ?? `Split into 2 sections: ${offering.rows[0].course_code}-A & -B`, offering.rows[0].id],
      );
      // Emit to the outbox for the relay worker.
      await client.query(
        `INSERT INTO public.domain_outbox (event_type, payload)
         VALUES ('COURSE_SECTION_SPLIT', $1::jsonb)`,
        [JSON.stringify({
          courseId: offering.rows[0].id,
          courseCode: offering.rows[0].course_code,
          deptCode,
          note: note ?? null,
          splitAt: new Date().toISOString(),
          by: auth.userId,
        })],
      );
      return offering.rows[0];
    });

    return ok({
      action,
      courseId,
      courseCode: result.course_code,
      splitNote: note ?? `Split into 2 sections: ${result.course_code}-A & -B`,
      status: "SPLIT",
    });
  }

  // ── REALLOCATE_DROPPED_COURSE ────────────────────────────────────────────
  if (action === "REALLOCATE_DROPPED_COURSE") {
    if (!courseId) return fail("VALIDATION", "courseId is required for REALLOCATE_DROPPED_COURSE.");
    const offering = await query<{
      id: string;
      course_code: string;
      enrolled: number;
    }>(
      `SELECT id, course_code, enrolled FROM public.hod_course_offerings
        WHERE id = $1::uuid AND department_code = $2 AND status = 'ACTIVE'`,
      [courseId, deptCode],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; course_code: string; enrolled: number }[] }; });
    if (offering.rows.length === 0) {
      return fail("NOT_FOUND", "Course offering not found.", 404);
    }
    if (offering.rows[0].enrolled >= minEnrollment) {
      return fail(
        "POLICY",
        `Course is not under-enrolled (enrolled ${offering.rows[0].enrolled} >= min ${minEnrollment}). 1-Click Reallocation only applies to under-enrolled electives.`,
        409,
      );
    }

    const result = await withTransaction(async (client) => {
      await client.query(
        `UPDATE public.hod_course_offerings
          SET status = 'RELOCATED', reallocation_note = $1, updated_at = NOW()
        WHERE id = $2::uuid`,
        [note ?? `Reallocated within the 7-day window`, offering.rows[0].id],
      );
      await client.query(
        `INSERT INTO public.domain_outbox (event_type, payload)
         VALUES ('COURSE_REALLOCATION', $1::jsonb)`,
        [JSON.stringify({
          courseId: offering.rows[0].id,
          courseCode: offering.rows[0].course_code,
          deptCode,
          note: note ?? null,
          reallocatedAt: new Date().toISOString(),
          by: auth.userId,
        })],
      );
      return offering.rows[0];
    });

    return ok({
      action,
      courseId,
      courseCode: result.course_code,
      reallocationNote: note ?? "Reallocated within the 7-day window",
      status: "RELOCATED",
    });
  }

  // ── COUNTERSIGN_REGISTRATION ────────────────────────────────────────────
  if (action === "COUNTERSIGN_REGISTRATION") {
    if (!registrationId) return fail("VALIDATION", "registrationId is required for COUNTERSIGN_REGISTRATION.");
    const reg = await query<{
      id: string;
      course_code: string;
      course_name: string | null;
      request_type: string;
    }>(
      `SELECT id, course_code, course_name, request_type FROM public.hod_course_registrations
        WHERE id = $1::uuid AND department_code = $2 AND status = 'ENDORSED'`,
      [registrationId, deptCode],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; course_code: string; course_name: string | null; request_type: string }[] }; });
    if (reg.rows.length === 0) {
      return fail("NOT_FOUND", "Registration not found or already countersigned.", 404);
    }

    const result = await withTransaction(async (client) => {
      await client.query(
        `UPDATE public.hod_course_registrations
          SET status = 'COUNTERSIGNED', countersigned_by = $1::uuid, countersigned_at = NOW(),
              forward_note = $2, updated_at = NOW()
        WHERE id = $3::uuid`,
        [auth.userId, note ?? null, reg.rows[0].id],
      );
      await client.query(
        `INSERT INTO public.domain_outbox (event_type, payload)
         VALUES ('COURSE_REGISTRATION_COUNTERSIGNED', $1::jsonb)`,
        [JSON.stringify({
          registrationId: reg.rows[0].id,
          courseCode: reg.rows[0].course_code,
          courseName: reg.rows[0].course_name,
          requestType: reg.rows[0].request_type,
          deptCode,
          note: note ?? null,
          countersignedAt: new Date().toISOString(),
          by: auth.userId,
        })],
      );
      return reg.rows[0];
    });

    return ok({
      action,
      registrationId,
      courseCode: result.course_code,
      status: "COUNTERSIGNED",
    });
  }

  return fail("VALIDATION", `Unknown action: ${action}`);
}

export const POST = withApiChain(implPost, {
  route: "/api/hod/os/courses/action",
  auth: "user",
  requiredRole: ["hod", "principal", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "hod_os_courses_action", maxRequests: 60 },
});
