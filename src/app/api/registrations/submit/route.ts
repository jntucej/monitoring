// src/app/api/registrations/submit/route.ts
// Student: submit course registration from pre-made backend options.
// Enforces window OPEN + roster membership; auto-maps into
// section_memberships + course_enrollments atomically (outbox).

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import {
  submitStudentRegistration,
} from "@/server/services/autonomous/curriculum-studio";
import {
  verifyStudentRegistration,
} from "@/server/services/autonomous/course-registration";

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = (await req.json().catch(() => null)) as {
    studentId?: string;
    htNo?: string;
    windowId?: string;
    regulationId?: string;
    semesterNo?: number;
    selectedCodes?: string[];
  };

  if (!body?.studentId || !body.htNo || !body.windowId) {
    return fail(
      "VALIDATION",
      "studentId, htNo, and windowId are required",
      400
    );
  }

  // Pre-flight: validate the selected codes against the existing
  // registration engine (prereqs, capacity, standing, credit bounds).
  // selectedCodes carries course_code strings (e.g. CS501); resolve them to
  // offering UUIDs from the window's section before calling verifyStudentRegistration.
  if (body.selectedCodes?.length && body.regulationId && body.semesterNo) {
    const sectionId = (await query<{ curriculum_section_id: string }>(
      `SELECT curriculum_section_id FROM public.allocation_windows WHERE window_id = $1::uuid`,
      [body.windowId]
    )).rows[0]?.curriculum_section_id;
    const { rows: secs } = await query<{ course_code: string; id: string }>(
      `SELECT course_code, id::text FROM public.course_offerings
        WHERE section_id = $1::uuid AND status = 'OFFERED'`,
      [sectionId]
    );
    const offeringIds = body.selectedCodes
      .map((c) => secs.find((s) => s.course_code === c)?.id)
      .filter((x): x is string => Boolean(x));
    if (offeringIds.length > 0) {
      const { blockers } = await verifyStudentRegistration(
        body.studentId,
        body.regulationId,
        body.semesterNo,
        offeringIds
      );
      if (blockers.length > 0) {
        return fail("VALIDATION_BLOCKED", blockers.join(" | "), 409, { blockers });
      }
    }
  }

  try {
    const result = await submitStudentRegistration(
      {
        studentId: body.studentId,
        htNo: body.htNo,
        windowId: body.windowId,
        selectedCodes: body.selectedCodes ?? [],
        actorId: auth.userId,
        actorRole: auth.role,
      },
      auth.userId,
      auth.role
    );
    return ok(result);
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "ALLOCATION_WINDOW_CLOSED") {
        return fail("ALLOCATION_WINDOW_CLOSED", "Allocation window is not open", 409);
      }
      if (err.message?.startsWith("NOT_ON_ROSTER")) {
        return fail("NOT_ON_ROSTER", "Student is not on the roster for this window", 403);
      }
      if (err.message?.startsWith("NO_VALID_SUBJECTS")) {
        return fail("NO_VALID_SUBJECTS", "No valid subject codes for this window", 400);
      }
      if (err.message === "WINDOW_NOT_FOUND") {
        return fail("WINDOW_NOT_FOUND", "Allocation window not found", 404);
      }
    }
    return fail("INTERNAL", err instanceof Error ? err.message : "Unknown error", 500);
  }
}

export const POST = withApiChain(implPost, {
  route: "/api/registrations/submit",
  auth: "user",
  requiredRole: ["student", "admin", "sysadmin"],
});
