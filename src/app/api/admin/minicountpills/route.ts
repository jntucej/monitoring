// src/app/api/admin/minicountpills/route.ts
// GET /api/admin/minicountpills — mini count pills widget data.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const [{ rows: users }] = await Promise.all([
      query(`SELECT count(*) as total FROM public.users`)
        .catch(() => ({ rows: [{ total: 0 }] })),
      query(`SELECT count(*) as active FROM public.users WHERE status = 'active'`)
        .catch(() => ({ rows: [{ active: 0 }] })),
      query(`SELECT count(*) as pending FROM public.users WHERE status = 'pending'`)
        .catch(() => ({ rows: [{ pending: 0 }] })),
    ]);

    return ok({
      totalUsers: Number(users[0]?.total ?? 0),
      activeUsers: Number(users[0]?.active ?? 0),
      pendingUsers: Number(users[0]?.pending ?? 0),
    });
  } catch (err) {
    console.error("admin/minicountpills GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load count pills.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
