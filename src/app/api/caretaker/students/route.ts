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

async function getMyBlock(auth: AuthContext): Promise<string | null> {
  const { rows } = await query<{ hostel_block: string | null; assigned_hostel: string | null }>(
    `SELECT hostel_block, assigned_hostel FROM public.users WHERE id = $1::uuid LIMIT 1`,
    [auth.userId],
  );
  return rows[0]?.hostel_block ?? rows[0]?.assigned_hostel ?? null;
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const myBlock = await getMyBlock(auth);
  if (auth.role === "caretaker" && !myBlock) {
    return fail("NO_BLOCK_ASSIGNED", "Caretaker has no assigned hostel block", 403);
  }

  const blockId = req.nextUrl.searchParams.get("block_id") ?? myBlock;
  if (!blockId) return fail("MISSING_BLOCK", "block_id is required", 400);

  if (auth.role === "caretaker" && blockId.toUpperCase() !== (myBlock ?? "").toUpperCase()) {
    return fail("FORBIDDEN_BLOCK", "Caretaker can only view their own hostel block", 403);
  }

  // Gender scoping: a caretaker with a boys/girls hostel_scope (explicit or
  // derived from a gendered block) sees only residents matching that gender.
  // Mixed/unassigned blocks keep seeing all residents.
  const scope = await resolveHostelScope(auth);
  const genderFilter = !scope.isPrivileged && scope.allowed && scope.gender !== "both";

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