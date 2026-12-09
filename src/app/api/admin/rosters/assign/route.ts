// src/app/api/admin/rosters/assign/route.ts
// Admin: bind a student to a pre-made class cohort (allocation window).

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import {
  bindRosterStudent,
} from "@/server/services/autonomous/curriculum-studio";

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = (await req.json().catch(() => null)) as {
    windowId?: string;
    studentId?: string;
    htNo?: string;
    name?: string;
    cgpa?: number;
    advisorId?: string;
  };
  if (!body?.windowId || !body.studentId || !body.htNo || !body.name) {
    return fail(
      "VALIDATION",
      "windowId, studentId, htNo, and name are required",
      400
    );
  }
  const result = await bindRosterStudent(
    {
      windowId: body.windowId,
      studentId: body.studentId,
      htNo: body.htNo.trim().toUpperCase(),
      name: body.name.trim(),
      cgpa: Number(body.cgpa) || 0,
      advisorId: body.advisorId,
    },
    auth.userId,
    auth.role
  );
  return ok(result, 201);
}

export const POST = withApiChain(implPost, {
  route: "/api/admin/rosters/assign",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
