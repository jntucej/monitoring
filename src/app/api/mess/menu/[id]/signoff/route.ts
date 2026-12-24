// src/app/api/mess/menu/[id]/signoff/route.ts
// POST — record the mess committee's sign-off on a DRAFT weekly menu.
//
// The mess_menus table carries a `committee_signoff jsonb` column that had
// no write path (the admin UI previously offered no way to record it, and
// nothing persisted it). This endpoint is that path: it stores the latest
// sign-off record (who, role, decision, note, when) and writes an audit
// entry. Publishing still requires a separate explicit publish action —
// sign-off is a governance record, not a publish trigger.
//
// Authority: the same staff set that publishes menus (mess_incharge,
// admin, sysadmin) plus principal (committee chair). No committee role
// table exists in this system, so the record itself (by + role + note)
// is the durable artifact the committee keeps.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";

const COMMITTEE = new Set(["mess_incharge", "admin", "sysadmin", "principal"]);

function getMenuId(req: NextRequest): string {
  const segs = new URL(req.url).pathname.split("/").filter(Boolean);
  // /api/mess/menu/<id>/signoff -> the id is the segment before 'signoff'.
  return segs[segs.length - 2] ?? "";
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;

  if (!COMMITTEE.has(auth.role)) return fail("FORBIDDEN", "Not allowed", 403);

  const body = await req.json().catch(() => null);
  const decision = body?.decision === "rejected" ? "rejected" : body?.decision === "approved" ? "approved" : null;
  if (!decision) return fail("VALIDATION_ERROR", "decision must be 'approved' or 'rejected'", 400);
  const note = body?.note ? String(body.note).slice(0, 500) : null;

  const menuId = getMenuId(req);
  if (!menuId) return fail("VALIDATION_ERROR", "menu id required", 400);

  const { rows: menus } = await query<{ status: string; week_start: string }>(
    `SELECT status, week_start FROM public.mess_menus WHERE id = $1`,
    [menuId],
  );
  if (menus.length === 0) return fail("NOT_FOUND", "menu not found", 404);
  if (menus[0].status !== "draft") {
    return fail("BAD_STATE", "only draft menus can receive committee sign-off", 409);
  }

  const record = {
    decision,
    note,
    by: auth.userId,
    role: auth.role,
    at: new Date().toISOString(),
  };

  await query(
    `UPDATE public.mess_menus
        SET committee_signoff = $1::jsonb
      WHERE id = $2`,
    [JSON.stringify(record), menuId],
  );

  await addAudit({
    action: "MESS_MENU_SIGNOFF",
    userId: auth.userId,
    role: auth.role as Role,
    details: { menuId, week_start: menus[0].week_start, decision, note },
  });

  return ok({ menuId, signoff: record });
}

export const POST = withAuthorization(handlePost);
