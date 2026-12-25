import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { findAllStudents, searchStudents, getParentChildren, query } from "@/lib/db";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { mPerson } from "@/lib/db";
import { getValidHostelCodes } from "@/server/repositories/hostel/codes";
import type { Person, Student } from "@/lib/types";
import type { Role } from "@/lib/roles";

const WARDEN_ROLES = ["principal", "supervisor"];
const PRINCIPAL_ROLES = ["principal", "vice_principal", "hod"];
const FACULTY_ROLES = ["faculty"] as Role[];

/**
 * Warden/supervisor scoped roster query, via the Postgres service client:
 *   ?scope=active&hostel=CSE  -> students not checked out, optional hostel block
 *   ?scope=active             -> all students not checked out
 *   (hostel without scope is rejected — scoped roles only get scoped listings)
 */
async function findWardenScopedStudents(scope: string | null, hostel: string | null): Promise<Student[]> {
  if (hostel) {
    // Live, DB-derived hostel block codes — a newly added block is valid
    // automatically. Unknown codes are rejected (never a hardcoded list).
    // Legacy roll alias: "ME" normalizes to "MECH".
    const probe = hostel.toUpperCase() === "ME" ? "MECH" : hostel.toUpperCase();
    const valid = await getValidHostelCodes();
    if (!valid.has(probe)) {
      throw new Error(
        valid.size === 0
          ? "No hostel blocks are configured yet."
          : `Unknown hostel block '${hostel}'. Available: ${[...valid].join(", ")}`,
      );
    }
  }
  const service = getSupabaseServiceClient();
  let query = service
    .from("users")
    .select("*")
    .eq("role", "student")
    .eq("status", "ACTIVE");
  if (hostel) {
    query = query.eq("department", hostel.toUpperCase());
  }
  if (scope === "active") {
    query = query.or(`checked_out_at.is.null`);
  }
  const { data, error } = await query;
  if (error) throw error;
  if (!data || data.length === 0) return [];

  const ids = data.map((u: any) => u.id);
  const { data: studentRows } = await service
    .from("student_details")
    .select("*")
    .in("user_id", ids);

  const studentMap = new Map((studentRows || []).map((s: any) => [s.user_id, s]));
  return data.map((u: any) =>
    mPerson({
      ...u,
      student_details: studentMap.get(u.id) || null,
      employee_details: null,
    })
  );
}

async function handleGet(req: NextRequest) {
  try {
    const authRole = req.headers.get("x-user-role");
    const authUserId = req.headers.get("x-user-id");
    if (!authRole || !authUserId) {
      return NextResponse.json(
        { success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } },
        { status: 401 }
      );
    }

    const params = req.nextUrl.searchParams;
    const q = params.get("q");
    const parentId = params.get("parentId");
    const scope = params.get("scope");
    const hostel = params.get("hostel");
    // status=ALL returns every student regardless of ACTIVE/DEPROVISIONED;
    // any other value filters on users.status (used by the alumni page).
    const statusParam = params.get("status");
    const status = statusParam && statusParam !== "ALL" ? statusParam : undefined;

    // Parents can only list their own children
    if (parentId) {
      if (authRole !== "admin" && authRole !== "sysadmin" && authUserId !== parentId) {
        return NextResponse.json(
          { success: false, error: { code: "FORBIDDEN", message: "You can only access your own linked students." } },
          { status: 403 }
        );
      }
      const children = await getParentChildren(parentId);
      return NextResponse.json({ success: true, data: children });
    }

    // Warden/supervisor/principal: scoped query (active roster, optional hostel block)
    if (WARDEN_ROLES.includes(authRole) || PRINCIPAL_ROLES.includes(authRole)) {
      const data = await findWardenScopedStudents(scope, hostel);
      return NextResponse.json({ success: true, data });
    }

    // Faculty see only students in their assigned classes (scoped query)
    if (FACULTY_ROLES.includes(authRole as Role)) {
      const { rows: classRows } = await query(
        `SELECT DISTINCT sd.user_id
           FROM public.student_details sd
           JOIN public.classes c ON c.department_id::text = sd.department
                                 AND c.year = sd.year
                                 AND c.section = sd.section
           WHERE (
                c.class_teacher_id = $1
             OR EXISTS (
                  SELECT 1 FROM public.faculty_assignments fa
                   WHERE fa.class_id = c.id
                     AND fa.faculty_id = $1
                     AND fa.is_active
                )
           )`,
        [authUserId],
      );
      const ids = classRows.map((r: { user_id: string }) => r.user_id);
      if (ids.length === 0) {
        return NextResponse.json({ success: true, data: [] });
      }
      const service = getSupabaseServiceClient();
      const { data: userRows, error: uErr } = await service
        .from("users")
        .select("*")
        .in("id", ids);
      if (uErr) throw uErr;
      const { data: sRows } = await service
        .from("student_details")
        .select("*")
        .in("user_id", ids);
      const sMap = new Map((sRows || []).map((s: { user_id: string }) => [s.user_id, s]));
      const result = (userRows || []).map((u: Record<string, unknown>) =>
        mPerson({
          ...u,
          student_details: sMap.get(u.id as string) || null,
          employee_details: null,
        }),
      );
      return NextResponse.json({ success: true, data: result });
    }

    // Only admins/sysadmins may list the full roster
    if (authRole !== "admin" && authRole !== "sysadmin") {
      return NextResponse.json(
        { success: false, error: { code: "FORBIDDEN", message: "Insufficient permissions to list students." } },
        { status: 403 }
      );
    }

    // Read pagination params (additive, backward-compatible: existing callers that
    // omit them still get the full list, but a default cap prevents an unbounded
    // multi-MB response at roster scale).
    const rawLimit = params.get("limit");
    const rawOffset = params.get("offset");
    const limit = rawLimit ? Math.max(1, Math.min(500, parseInt(rawLimit, 10) || 20)) : 20;
    const offset = rawOffset ? Math.max(0, parseInt(rawOffset, 10) || 0) : 0;

    // ── Server-side roster query ──────────────────────────────────────
    // Filters run in Postgres so rosters beyond the page size stay correct.
    //  department : comma list of department codes (student_details.department
    //               values; same codes the /api/departments registry exposes)
    //  year       : integer year (student_details.year)
    //  section    : text section (student_details.section)
    //  type       : 'hosteller' | 'day_scholar' (student_details.student_type
    //               HM/HF vs DM/DF, with hostel_block as a fallback signal)
    //  status     : users.status ('ALL' = no filter)
    //  sort/order : name | roll | department
    // Existing callers (q-only or no params) keep working: when no filter
    // params are present this falls back to the legacy in-memory roster.
    const deptParam = params.get("department");
    const yearParam = params.get("year");
    const sectionParam = params.get("section");
    const typeParam = params.get("type");
    const sortParam = params.get("sort");
    const orderParam = (params.get("order") || "asc").toLowerCase() === "desc" ? "desc" : "asc";

    const hasFilters = Boolean(
      deptParam || yearParam || sectionParam || typeParam || sortParam ||
      (statusParam && statusParam !== "ALL")
    );

    if (!hasFilters && !q) {
      const result: Person[] = await findAllStudents(status);
      const total = result.length;
      const paged = result.slice(offset, offset + limit);
      return NextResponse.json({ success: true, data: paged, total, limit, offset });
    }

    if (q && !hasFilters) {
      // Search-only keeps the legacy full-text path (name/roll/email ILIKE)
      // but still applies limit/offset so the response stays bounded.
      const result: Person[] = await searchStudents(q);
      const total = result.length;
      const paged = result.slice(offset, offset + limit);
      return NextResponse.json({ success: true, data: paged, total, limit, offset });
    }

    // Filtered roster: one paged Postgres query + per-page detail fetch.
    const conds: string[] = ["u.role = 'student'"];
    const args: unknown[] = [];
    if (statusParam && statusParam !== "ALL") {
      args.push(statusParam.toUpperCase());
      conds.push(`u.status = $${args.length}`);
    }
    if (q) {
      args.push(`%${q}%`);
      const n = args.length;
      conds.push(`(u.name ILIKE $${n} OR u.unique_id ILIKE $${n} OR u.email ILIKE $${n})`);
    }
    if (deptParam) {
      const codes = deptParam.split(",").map((c) => c.trim()).filter(Boolean);
      if (codes.length > 0) {
        args.push(codes);
        conds.push(`sd.department = ANY($${args.length}::text[])`);
      }
    }
    if (yearParam) {
      args.push(yearParam);
      conds.push(`sd.year::text = $${args.length}`);
    }
    if (sectionParam) {
      args.push(sectionParam);
      conds.push(`sd.section = $${args.length}`);
    }
    if (typeParam === "hosteller") {
      conds.push("(sd.student_type IN ('HM','HF') OR sd.hostel_block IS NOT NULL)");
    } else if (typeParam === "day_scholar") {
      conds.push("(sd.student_type IN ('DM','DF') OR (sd.student_type IS NULL AND sd.hostel_block IS NULL))");
    }

    const sortCol =
      sortParam === "roll"
        ? "u.unique_id"
        : sortParam === "department"
          ? "COALESCE(sd.department, '')"
          : "u.name";
    const whereClause = conds.join(" AND ");
    const service = getSupabaseServiceClient();

    const { rows: pageRows } = await query<{ user_id: string }>(
      `SELECT u.id AS user_id
         FROM public.users u
         LEFT JOIN public.student_details sd ON sd.user_id = u.id
        WHERE ${whereClause}
        ORDER BY ${sortCol} ${orderParam}, u.id
        LIMIT $${args.length + 1} OFFSET $${args.length + 2}`,
      [...args, limit, offset]
    );
    const { rows: countRows } = await query<{ total: string | number }>(
      `SELECT COUNT(*)::text AS total
         FROM public.users u
         LEFT JOIN public.student_details sd ON sd.user_id = u.id
        WHERE ${whereClause}`,
      args
    );

    const ids = pageRows.map((r) => r.user_id);
    let persons: Person[] = [];
    if (ids.length > 0) {
      const { data: userRows, error: uErr } = await service
        .from("users")
        .select("*")
        .in("id", ids);
      if (uErr) throw uErr;
      const { data: sRows } = await service
        .from("student_details")
        .select("*")
        .in("user_id", ids);
      const sMap = new Map((sRows || []).map((s: { user_id: string }) => [s.user_id, s]));
      // Preserve the SQL ordering (Postgres .in() does not guarantee order).
      const byId = new Map((userRows || []).map((u: Record<string, unknown>) => [String(u.id), u]));
      persons = ids
        .map((uid) => byId.get(uid))
        .filter((u): u is Record<string, unknown> => Boolean(u))
        .map((u) =>
          mPerson({
            ...u,
            student_details: sMap.get(String(u.id)) || null,
            employee_details: null,
          })
        );
    }

    const total = Number(countRows[0]?.total ?? 0);
    return NextResponse.json({
      success: true,
      data: persons,
      total,
      limit,
      offset,
      filtered: hasFilters || Boolean(q),
    });
  } catch (error) {
    console.error("Error fetching students:", error);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to load students" } },
      { status: 500 }
    );
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/students",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "parent", "guardian", "principal", "vice_principal", "supervisor", "hod", "faculty"],
  rateLimit: { keyPrefix: "students_list", maxRequests: 100 },
});
