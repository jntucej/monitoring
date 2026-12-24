import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import {
  createLiveLocationToken,
  type LiveLocationScope,
} from "@/lib/live-location-token";

/**
 * POST /api/live-location/share-link — mint a short-lived, role-scoped
 * share link for the live-location panel.
 *
 * The token embeds the CALLER's own visibility scope so the resulting
 * public page can never show data the caller isn't allowed to see:
 *   - privileged roles (admin/sysadmin/principal/…)  → campus-wide
 *   - faculty/staff (department-scoped)               → their department
 *   - everyone else                                    → self only
 *
 * Body (optional): { ttlMinutes?: number }  (default 60, max 60).
 */

const CAMPUS_PRIVILEGED = new Set([
  "admin",
  "sysadmin",
  "principal",
  "vice_principal",
  "dean",
  "exam_superintendent",
  "supervisor",
  "hod",
  "deputy_warden",
  "hostel_manager",
  "operator",
]);

const DEPT_SCOPED = new Set([
  "faculty",
  "staff",
  "oie",
  "emo",
  "mess_incharge",
  "caretaker",
  "worker",
]);

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext }
) {
  let body: { ttlMinutes?: number } = {};
  try {
    body = (await req.json()) ?? {};
  } catch {
    // no body is fine
  }
  const ttlMinutes = Math.min(Math.max(body.ttlMinutes ?? 60, 5), 60);

  // Derive the caller's visibility scope.
  let scope: LiveLocationScope;
  if (CAMPUS_PRIVILEGED.has(auth.role)) {
    scope = { kind: "campus" };
  } else if (DEPT_SCOPED.has(auth.role)) {
    const { rows } = await query<{ department_id: string | null }>(
      `SELECT department_id FROM public.users WHERE id = $1::uuid LIMIT 1`,
      [auth.userId]
    );
    const dept = rows[0]?.department_id;
    scope = dept ? { kind: "department", code: dept } : { kind: "self", userId: auth.userId };
  } else {
    scope = { kind: "self", userId: auth.userId };
  }

  const token = createLiveLocationToken(scope, ttlMinutes * 60_000);
  const base = req.nextUrl.origin;
  const url = `${base}/live-location/share?token=${encodeURIComponent(token)}`;

  return ok({
    scope: scope.kind,
    url,
    token,
    expiresAt: new Date(Date.now() + ttlMinutes * 60_000).toISOString(),
  });
}

export const POST = withMutationGuard(handlePost, {
  requiredRole: [
    "admin",
    "sysadmin",
    "principal",
    "vice_principal",
    "dean",
    "exam_superintendent",
    "supervisor",
    "hod",
    "deputy_warden",
    "hostel_manager",
    "operator",
    "faculty",
    "staff",
    "oie",
    "emo",
    "mess_incharge",
    "caretaker",
    "worker",
    "student",
    "guardian",
    "parent",
  ],
});
