import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

/**
 * Roles allowed to manage the mess menu (same as the reviews dashboard).
 */
const IN_CHARGE = new Set(["mess_incharge", "hostel_manager", "admin", "sysadmin"]);

async function handleGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!IN_CHARGE.has(auth.role)) return fail("FORBIDDEN", "Not allowed", 403);

  try {
    const { rows } = await query<{
      id: string; code: string; label: string; created_at: string;
    }>(
      `SELECT id, code, label, created_at::text
         FROM public.mess_saved_menu_items
        WHERE user_id = $1
        ORDER BY created_at DESC`,
      [auth.userId],
    );

    return ok({
      items: rows.map((r) => ({ id: r.id, code: r.code, label: r.label, createdAt: r.created_at })),
    });
  } catch {
    // Table not present on this host — degrade to empty.
    return ok({ items: [] });
  }
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!IN_CHARGE.has(auth.role)) return fail("FORBIDDEN", "Not allowed", 403);

  const body = await req.json().catch(() => null);
  const code: string = (body?.code ?? "").toString().trim().toUpperCase();
  const label: string = (body?.label ?? "").toString().trim();

  if (!code) return fail("MISSING_PARAM", "code is required", 400);
  if (!label) return fail("MISSING_PARAM", "label is required", 400);

  // Guard against a duplicate code for this user before inserting.
  let dup: { rows: unknown[] };
  try {
    dup = await query(
      `SELECT id FROM public.mess_saved_menu_items WHERE user_id = $1 AND code = $2 LIMIT 1`,
      [auth.userId, code],
    );
  } catch {
    return ok({ saved: false, code, label, note: "mess_saved_menu_items not available on this host" });
  }
  if (dup.rows.length > 0) {
    return fail("DUPLICATE_CODE", `Saved item "${code}" already exists`, 409);
  }

  let inserted: { rows: { id: string; code: string; label: string; created_at: string }[] };
  try {
    inserted = await query(
      `INSERT INTO public.mess_saved_menu_items (user_id, code, label)
       VALUES ($1, $2, $3) RETURNING id, code, label, created_at::text`,
      [auth.userId, code, label],
    );
  } catch {
    return ok({ saved: false, code, label, note: "mess_saved_menu_items not available on this host" });
  }

  return ok(inserted.rows[0]);
}

export const GET = withAuthorization(
  withRateLimit(handleGet, { windowMs: 60_000, maxRequests: 120 }),
  {},
);
export const POST = withAuthorization(
  withRateLimit(handlePost, { windowMs: 60_000, maxRequests: 30 }),
  {},
);
