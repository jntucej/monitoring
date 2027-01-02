import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

const IN_CHARGE = new Set(["mess_incharge", "hostel_manager", "admin", "sysadmin"]);

function getId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 1] ?? "");
}

async function handleDelete(
  req: NextRequest,
  { auth }: { auth: AuthContext },
) {
  if (!IN_CHARGE.has(auth.role)) return fail("FORBIDDEN", "Not allowed", 403);

  const id = getId(req);
  if (!id) return fail("NOT_FOUND", "Saved item not found", 404);

  // The table may not exist on this host (schema drift) — degrade to 404,
  // matching the GET sibling in this folder.
  let deleted: { rowCount?: number | null };
  try {
    deleted = await query(
      `DELETE FROM public.mess_saved_menu_items WHERE id = $1 AND user_id = $2`,
      [id, auth.userId],
    );
  } catch (err) {
    const msg = String(err instanceof Error ? err.message : err).toLowerCase();
    if (msg.includes("does not exist") || msg.includes("42P01")) {
      return fail("NOT_FOUND", "Saved item not found", 404);
    }
    throw err;
  }

  if ((deleted.rowCount ?? 0) === 0) {
    return fail("NOT_FOUND", "Saved item not found", 404);
  }

  return ok({ deleted: true });
}

export const DELETE = withAuthorization(
  withRateLimit(handleDelete, { windowMs: 60_000, maxRequests: 30 }),
  {},
);
