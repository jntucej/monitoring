// src/lib/agent/tools/vice_principal/read-tools.ts
// Vice-Principal Role Intelligence — READ-ONLY.
// VP covers every department, so these reads are institution-wide but still
// scoped to the authenticated VP account.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

type RO<T> =
  | { ok: true; data: T; source: { module: string; retrievedAt: string } }
  | {
      ok: false;
      reason: string;
      message: string;
      source: { module: string; retrievedAt: string };
    };

const source = (module: string) => ({
  module,
  retrievedAt: new Date().toISOString(),
});

function ok<T>(module: string, data: T): RO<T> {
  return { ok: true, data, source: source(module) };
}

function fail(module: string, reason: string, message: string): RO<never> {
  return { ok: false, reason, message, source: source(module) };
}

export async function getVicePrincipalContext(
  auth: AuthContext,
): Promise<RO<unknown>> {
  try {
    const { rows } = await query<{
      id: string;
      full_name: string | null;
      email: string | null;
      role: string;
    }>(
      `SELECT id::text, full_name, email, role FROM public.users WHERE id = $1::uuid`,
      [auth.userId],
    );
    const row = rows[0];
    if (!row)
      return fail(
        "vice_principal.context",
        "USER_NOT_FOUND",
        "Your account could not be found.",
      );
    return ok("vice_principal.context", {
      id: row.id,
      name: row.full_name,
      email: row.email,
      role: row.role,
    });
  } catch (err) {
    return fail(
      "vice_principal.context",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "context retrieval failed",
    );
  }
}

export async function getVicePrincipalDashboard(
  auth: AuthContext,
): Promise<RO<unknown>> {
  try {
    const { rows } = await query<{
      students: string;
      faculty: string;
      classes: string;
      departments: string;
      pending: string;
    }>(
      `SELECT
         (SELECT COUNT(*)::text FROM public.users WHERE role = 'student') AS students,
         (SELECT COUNT(*)::text FROM public.users
           WHERE role IN ('faculty','hod','principal','vice_principal','dean','admin')) AS faculty,
         (SELECT COUNT(*)::text FROM public.classes) AS classes,
         (SELECT COUNT(*)::text FROM public.departments) AS departments,
         (SELECT COUNT(*)::text FROM public.permissions WHERE status = 'PENDING') AS pending`,
      [],
    );
    const row = rows[0] ?? {
      students: "0",
      faculty: "0",
      classes: "0",
      departments: "0",
      pending: "0",
    };
    return ok("vice_principal.dashboard", {
      students: Number(row.students),
      faculty: Number(row.faculty),
      classes: Number(row.classes),
      departments: Number(row.departments),
      pendingRequests: Number(row.pending),
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    return fail(
      "vice_principal.dashboard",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "dashboard retrieval failed",
    );
  }
}

export async function getVicePrincipalPending(
  auth: AuthContext,
): Promise<RO<unknown>> {
  try {
    const { rows } = await query<{
      id: string;
      current_stage: string;
      status: string;
      requester_name: string;
      created_at: string;
    }>(
      `SELECT p.id::text, p.current_stage, p.status, u.name AS requester_name, p.created_at::text AS created_at
         FROM public.permissions p
         JOIN public.users u ON u.id = p.requester_user_id
        WHERE p.status = 'PENDING'
        ORDER BY p.created_at ASC
        LIMIT 50`,
      [],
    );
    return ok("vice_principal.pending", {
      pending: rows.map((r) => ({
        id: r.id,
        stage: r.current_stage,
        status: r.status,
        requesterName: r.requester_name,
        createdAt: r.created_at,
      })),
      count: rows.length,
      note: "Pending permission requests are institution-wide for a vice principal.",
    });
  } catch (err) {
    return fail(
      "vice_principal.pending",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "pending retrieval failed",
    );
  }
}
