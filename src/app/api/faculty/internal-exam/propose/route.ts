// /api/faculty/internal-exam/propose
// Faculty propose internal exam dates → HOD approves (STEP 3.2).
// Separation: faculty propose, HOD approves, exam branch schedules.
//
// GET  → the caller's own proposals (newest first) with class labels.
// POST → propose a date for a class the caller teaches.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withRateLimit } from "@/lib/rate-limit";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { isUuid } from "@/lib/utils";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

interface ProposalRow {
  id: string;
  class_id: string | null;
  class_label: string | null;
  subject_code: string | null;
  proposed_date: string;
  status: string;
  notes: string | null;
  created_at: string;
}

async function implGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  const { rows } = await query<ProposalRow>(
    `SELECT p.id::text AS id,
            p.class_id::text AS class_id,
            COALESCE(c.name, CONCAT('Class ', c.year, '-', c.section)) AS class_label,
            p.subject_code,
            to_char(p.proposed_date, 'YYYY-MM-DD') AS proposed_date,
            p.status,
            p.notes,
            p.created_at
       FROM public.internal_exam_proposals p
       LEFT JOIN public.classes c ON c.id = p.class_id
      WHERE p.faculty_id = $1
      ORDER BY p.proposed_date DESC, p.created_at DESC
      LIMIT 100`,
    [auth.userId],
  );
  return ok({ proposals: rows });
}

async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const body = (await req.json().catch(() => null)) as {
    classId?: string;
    subjectCode?: string;
    proposedDate?: string;
    notes?: string;
  } | null;

  const classId = String(body?.classId ?? "").trim();
  const proposedDate = String(body?.proposedDate ?? "").trim();

  if (!isUuid(classId) || !proposedDate) {
    return fail("VALIDATION_ERROR", "classId and proposedDate are required", 400);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(proposedDate) || Number.isNaN(Date.parse(proposedDate))) {
    return fail("VALIDATION_ERROR", "proposedDate must be YYYY-MM-DD", 400);
  }

  // Only propose for a class the caller actually teaches.
  const { rows: allowed } = await query<{ ok: boolean }>(
    `SELECT TRUE AS ok
       FROM public.classes c
      WHERE c.id = $1::uuid
        AND (
          c.class_teacher_id = $2
          OR EXISTS (
            SELECT 1 FROM public.faculty_assignments fa
             WHERE fa.class_id = c.id
               AND fa.faculty_id = $2
               AND fa.is_active
          )
        )
      LIMIT 1`,
    [classId, auth.userId],
  );
  if (allowed.length === 0) {
    return fail("FORBIDDEN", "You are not assigned to this class", 403);
  }

  const { rows } = await query(
    `INSERT INTO public.internal_exam_proposals
       (faculty_id, class_id, subject_code, proposed_date, notes)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, status`,
    [auth.userId, classId, body?.subjectCode?.trim() || null, proposedDate,
     body?.notes?.trim() || null],
  );
  await recordMutationAudit({
    actorId: auth.userId, roleContext: auth.role, action: "internal_exam_propose",
    resource: "internal_exam_proposals", resourceId: rows[0].id,
    afterState: { classId, proposedDate },
  });
  return ok(rows[0], 201);
}

export const GET = withApiChain(implGet, {
  route: "/api/faculty/internal-exam/propose",
  auth: "user",
  requiredRole: ["faculty", "hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "internal-exam-list", maxRequests: 60, windowMs: 60_000 },
});

export const POST = withRateLimit(
  withMutationGuard(implPost, { requiredRole: ["faculty"] }),
  { keyPrefix: "internal-exam-propose", maxRequests: 10, windowMs: 60_000 },
);
