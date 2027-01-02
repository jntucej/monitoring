// src/lib/agent/tools/admin/read-tools.ts
// Admin Role Intelligence — READ-ONLY, self-scoped by the authenticated
// admin identity. Every query is safe for a single institution admin and
// never accepts an id from the model.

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

export async function getAdminContext(auth: AuthContext): Promise<RO<unknown>> {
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
        "admin.context",
        "USER_NOT_FOUND",
        "Your account could not be found.",
      );
    return ok("admin.context", {
      id: row.id,
      name: row.full_name,
      email: row.email,
      role: row.role,
    });
  } catch (err) {
    return fail(
      "admin.context",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "context retrieval failed",
    );
  }
}

export async function getAdminDashboard(
  auth: AuthContext,
): Promise<RO<unknown>> {
  try {
    const { rows } = await query<{
      students: string;
      staff: string;
      classes: string;
      pending: string;
    }>(
      `SELECT
         (SELECT COUNT(*)::text FROM public.users WHERE role = 'student') AS students,
         (SELECT COUNT(*)::text FROM public.users
           WHERE role IN ('faculty','hod','principal','vice_principal','dean','admin')) AS staff,
         (SELECT COUNT(*)::text FROM public.classes) AS classes,
         (SELECT COUNT(*)::text FROM public.permissions WHERE status = 'PENDING') AS pending`,
      [],
    );
    const row = rows[0] ?? {
      students: "0",
      staff: "0",
      classes: "0",
      pending: "0",
    };
    return ok("admin.dashboard", {
      students: Number(row.students),
      staff: Number(row.staff),
      classes: Number(row.classes),
      pendingRequests: Number(row.pending),
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    return fail(
      "admin.dashboard",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "dashboard retrieval failed",
    );
  }
}

export async function getAdminPending(auth: AuthContext): Promise<RO<unknown>> {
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
    return ok("admin.pending", {
      pending: rows.map((r) => ({
        id: r.id,
        stage: r.current_stage,
        status: r.status,
        requesterName: r.requester_name,
        createdAt: r.created_at,
      })),
      count: rows.length,
      note: "Pending permission requests are institution-wide for an admin.",
    });
  } catch (err) {
    return fail(
      "admin.pending",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "pending retrieval failed",
    );
  }
}
