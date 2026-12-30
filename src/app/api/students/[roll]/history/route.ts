// src/app/api/students/[roll]/history/route.ts
// GET /api/students/[roll]/history — student history by roll.
// Admin/faculty/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

function rollFromPath(req: NextRequest): string | null {
  const m = req.nextUrl.pathname.match(/\/api\/students\/([^/]+)\/history/);
  return m?.[1] ?? null;
}

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const roll = rollFromPath(req);
    if (!roll) {
      return fail("VALIDATION", "roll not found in path", 400);
    }

    const { rows } = await query(
      `SELECT id, record_type, record_data, created_at
       FROM public.student_history
       WHERE roll_number = $1
       ORDER BY created_at DESC`,
      [roll]
    ).catch(() => ({ rows: [] }));

    return ok({
      roll,
      history: rows,
      count: rows.length,
    });
  } catch (err) {
    console.error("students/[roll]/history GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load student history.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "faculty", "sysadmin", "principal", "hod"],
});
