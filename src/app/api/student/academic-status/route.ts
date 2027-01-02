// /api/student/academic-status
//
// GET — the signed-in student's consolidated academic status: upcoming
// periods across all their sections, plus per-subject syllabus completion
// (published units vs teaching materials linked to those units).
//
// Read-only and self-scoped: the service resolves the caller's sections and
// never accepts a class/subject id from the client.

import { NextResponse, type NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { getStudentAcademicStatusData } from "@/lib/student/academic-status";
import type { AuthContext } from "@/lib/authContext";

async function implGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  if (auth.role !== "student") {
    return NextResponse.json(
      { success: false, error: "Student role required" },
      { status: 403 },
    );
  }
  const status = await getStudentAcademicStatusData(auth);
  return ok(status);
}

export const GET = withApiChain(implGet, {
  auth: "user",
  route: "/api/student/academic-status",
});
