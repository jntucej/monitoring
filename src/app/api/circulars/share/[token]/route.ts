import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

// Roles that may view any published circular regardless of recipient scope
// (admin / management / audit). Ordinary roles must be an intended recipient.
const PRIVILEGED_ROLES = new Set([
  "vice_principal",
  "principal",
  "admin",
  "sysadmin",
]);

async function handleGet(
  req: NextRequest,
  { auth }: { auth: AuthContext },
) {
  const parts = new URL(req.url).pathname.split("/");
  const token = parts[parts.length - 1];

  const { rows } = await query(
    `SELECT c.id, c.title, c.circular_no, c.issued_by, c.effective_date, c.deadline,
            c.summary, c.attachment_url, c.action_required, c.status, c.approved_at,
            c.faculty_relay_required, c.staff_duty_required, c.share_token, c.feed_item_id
       FROM public.circular_requests c
      WHERE c.share_token = $1 AND c.status = 'published'
      LIMIT 1`,
    [token],
  );
  const circ = rows[0];
  if (!circ) return fail("NOT_FOUND", "Shared circular not found or withdrawn", 404);

  // Recipient-scoped access: a non-privileged caller must hold a receipt for
  // this circular's feed item (i.e. they were an intended target). This closes
  // the "any student with the share link can open any published circular"
  // hole while preserving the share-token convenience for intended recipients.
  const isPrivileged = PRIVILEGED_ROLES.has(auth.role);
  if (!isPrivileged) {
    const isRecipient =
      circ.feed_item_id !== null &&
      (
        await query(
          `SELECT 1
             FROM public.campus_feed_receipts r
            WHERE r.feed_id = $1::uuid
              AND r.user_id = $2::uuid
            LIMIT 1`,
          [circ.feed_item_id, auth.userId],
        )
      ).rows.length > 0;
    // A user who relayed this circular is also an authorized viewer of it.
    const isRelayChain =
      (
        await query(
          `SELECT 1
             FROM public.circular_relays r
            WHERE r.circular_id = $1::uuid AND r.relayed_by = $2::uuid
            LIMIT 1`,
          [circ.id, auth.userId],
        )
      ).rows.length > 0;
    if (!isRecipient && !isRelayChain) {
      return fail("FORBIDDEN", "You are not an intended recipient of this circular", 403);
    }
  }

  const { rows: relays } = await query(
    `SELECT r.relay_chain, r.target_label, r.notes, r.relayed_at, u.name AS relayed_by_name, r.relayed_by_role
       FROM public.circular_relays r
       LEFT JOIN public.users u ON u.id = r.relayed_by
      WHERE r.circular_id = $1::uuid
      ORDER BY r.relayed_at DESC`,
    [circ.id],
  );

  return ok({ circular: circ, relays });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student", "faculty", "hod", "guardian", "staff", "operator", "worker", "vice_principal", "principal", "admin", "sysadmin"],
});
