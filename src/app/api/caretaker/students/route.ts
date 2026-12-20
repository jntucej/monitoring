// src/app/api/caretaker/students/route.ts
//
// Caretaker — student profiles + gate pass (IN/OUT) overview for the
// caretaker's assigned hostel block. Returns each resident with their
// current pass status and pending passes.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import {
  resolveHostelScope,
  mapStudentGenderToScope,
  scopeAllowsStudent,
} from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  // Block + gender scoping via the shared resolver:
  //  - admin / sysadmin → privileged, any ?block_id= is honored;
  //  - caretaker / hostel_manager → confined to their assigned block and,
  //    when the scope is gender-specific, to matching-gender residents.
  const scope = await resolveHostelScope(auth);
  if (!scope.isPrivileged && !scope.allowed) {
    return fail("NO_BLOCK_ASSIGNED", "No hostel block assigned to this account", 403);
  }

  const requestedBlock = req.nextUrl.searchParams.get("block_id");
  if (!scope.isPrivileged && requestedBlock && scope.block
      && requestedBlock.trim().toUpperCase() !== scope.block.trim().toUpperCase()) {
    return fail("FORBIDDEN_BLOCK", "You can only view your assigned hostel block", 403);
  }

  const blockId = requestedBlock ?? (scope.isPrivileged ? null : scope.block);
  if (!blockId) return fail("MISSING_BLOCK", "block_id is required", 400);

  // Fail closed when a gender filter is active: unknown gender is hidden,
  // matching the scope resolver.
  const genderFilter = !scope.isPrivileged && scope.gender !== "both";

  // Residents in this block
  const { rows: allResidents } = await query<{
    id: string; name: string; unique_id: string; status: string; gender: string | null;
  }>(
    `SELECT u.id, u.name, u.unique_id, u.status, sd.gender
       FROM public.users u
       JOIN public.student_details sd ON sd.user_id = u.id
      WHERE sd.hostel_block = $1
      ORDER BY u.name`,
    [blockId],
  );
  // Fail closed when a gender filter is active: unknown gender is hidden,
  // matching the scope resolver.
  const residents = genderFilter
    ? allResidents.filter((r) =>
        scopeAllowsStudent(scope, { block: blockId, gender: mapStudentGenderToScope(r.gender) }),
      )
    : allResidents;

  // For each resident, get their latest gate pass status (IN/OUT)
  const ids = residents.map((r) => r.id);
  const passMap: Record<string, { id: string; status: string; from_date: string | null; to_date: string | null; reason: string | null }[]> = {};
  if (ids.length > 0) {
    const { rows: passes } = await query<{
      id: string; user_id: string; status: string;
      from_date: string | null; to_date: string | null; reason: string | null;
    }>(
      `SELECT gp.id, gp.user_id, gp.status, gp.from_date, gp.to_date, gp.reason
         FROM public.location_passes gp
        WHERE gp.user_id = ANY($1::uuid[])
        ORDER BY gp.created_at DESC`,
      [ids],
    );
    for (const p of passes) {
      if (!passMap[p.user_id]) passMap[p.user_id] = [];
      passMap[p.user_id].push(p);
    }
  }

  const list = residents.map((r) => {
    const studentPasses = passMap[r.id] ?? [];
    const latest = studentPasses[0];
    const inOut = latest?.status === "APPROVED" ? "OUT" : "IN";
    return {
      id: r.id,
      name: r.name,
      rollNo: r.unique_id,
      status: r.status,
      inOut,
      passes: studentPasses.slice(0, 5).map((p) => ({
        id: p.id,
        status: p.status,
        fromDate: p.from_date,
        toDate: p.to_date,
        reason: p.reason,
      })),
    };
  });

  return ok({
    blockId,
    residents: list,
    total: list.length,
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["caretaker", "hostel_manager", "admin", "sysadmin"],
});