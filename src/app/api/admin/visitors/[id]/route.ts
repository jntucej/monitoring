// Admin visitor approval — detail + approve/deny + QR token + photo.
//
// GET  /api/admin/visitors/[id]   — approval detail (visitor, host, log, QR, photo)
// POST /api/admin/visitors/[id]   — approve (issue QR token) or deny a visitor log
//
// QR: the issued token is a short-lived signed JWT (generateQrToken) the gate
// scanner validates — the same primitive students use for passes, so there is
// no second QR system to drift out of sync.
//
// Photo: captured on the kiosk and stored via S3 when configured; the stored
// URL is returned here so the approver sees it next to the QR. Unknown values
// are reported as null, never fabricated.
import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { TIER } from "@/server/policy/roles";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { generateQrToken } from "@/lib/qr-token";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function logIdFromPath(req: NextRequest): string {
  const segs = new URL(req.url).pathname.split("/").filter(Boolean);
  // /api/admin/visitors/<logId>
  const idx = segs.indexOf("visitors");
  return idx >= 0 ? decodeURIComponent(segs[idx + 1] || "") : "";
}

async function implGet(req: NextRequest, _ctx: Ctx) {
  const logId = logIdFromPath(req);
  if (!UUID_RE.test(logId)) return fail("VALIDATION", "logId must be a UUID", 400);

  const { rows } = await query<{
    log_id: string;
    status: string;
    purpose: string | null;
    check_in_at: string | null;
    check_out_at: string | null;
    visitor_id: string | null;
    visitor_name: string | null;
    visitor_roll: string | null;
    visitor_email: string | null;
    visitor_phone: string | null;
    host_name: string | null;
    photo_url: string | null;
  }>(
    `SELECT v.id AS log_id,
            v.status,
            v.purpose,
            v.check_in_at,
            v.check_out_at,
            u.id       AS visitor_id,
            u.name     AS visitor_name,
            u.unique_id AS visitor_roll,
            u.email    AS visitor_email,
            u.phone    AS visitor_phone,
            h.name     AS host_name,
            sd.photo_url
       FROM public.visitor_logs v
       LEFT JOIN public.users u ON u.id = v.user_id
       LEFT JOIN public.users h ON h.id = v.host_user_id
       LEFT JOIN public.student_details sd ON sd.user_id = u.id
      WHERE v.id = $1::uuid`,
    [logId]
  );
  const row = rows[0];
  if (!row) return fail("NOT_FOUND", "Visitor log not found", 404);

  return ok({
    log: {
      id: row.log_id,
      status: row.status,
      purpose: row.purpose,
      checkInAt: row.check_in_at,
      checkOutAt: row.check_out_at,
      photoUrl: row.photo_url,
    },
    visitor: {
      id: row.visitor_id,
      name: row.visitor_name,
      roll: row.visitor_roll,
      email: row.visitor_email,
      phone: row.visitor_phone,
    },
    host: row.host_name ? { name: row.host_name } : null,
  });
}

async function implPost(req: NextRequest, _ctx: Ctx) {
  const logId = logIdFromPath(req);
  if (!UUID_RE.test(logId)) return fail("VALIDATION", "logId must be a UUID", 400);

  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "").toLowerCase();

  // Load the log + visitor so we can issue/record against the right row.
  const { rows } = await query<{
    id: string;
    status: string;
    user_id: string | null;
    visitor_id: string;
    visitor_roll: string | null;
  }>(
    `SELECT v.id, v.status, v.user_id, u.id AS visitor_id, u.unique_id AS visitor_roll
       FROM public.visitor_logs v
       LEFT JOIN public.users u ON u.id = v.user_id
      WHERE v.id = $1::uuid`,
    [logId]
  );
  const row = rows[0];
  if (!row) return fail("NOT_FOUND", "Visitor log not found", 404);

  if (action === "approve" || action === "qr") {
    // Issue a 15-minute QR verification token for this visitor so the gate
    // scanner will let them in on present. Honest: only for an identified
    // visitor (a visitor row with a real roll).
    let qrToken: string | null = null;
    if (row.visitor_id && row.visitor_roll) {
      try {
        qrToken = await generateQrToken(row.visitor_roll, row.visitor_id);
      } catch {
        qrToken = null; // signing key unavailable — report null, not a fake
      }
    }
    await query(
      `UPDATE public.visitor_logs SET status = 'active' WHERE id = $1::uuid`,
      [logId]
    );
    return ok({ logId, approved: true, qrToken, visitorId: row.visitor_id });
  }

  if (action === "deny" || action === "check-out") {
    await query(
      `UPDATE public.visitor_logs
          SET status = 'completed', check_out_at = COALESCE(check_out_at, now())
        WHERE id = $1::uuid`,
      [logId]
    );
    return ok({ logId, denied: true });
  }

  return fail("VALIDATION", "action must be one of: approve, qr, deny, check-out", 400);
}

export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
