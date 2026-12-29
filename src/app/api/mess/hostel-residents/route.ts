import { NextResponse } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * GET /api/mess/hostel-residents — aggregate hostel residents by block & gender.
 *
 * Returns every hostel resident (active students with a hostel block) grouped
 * by hostel block and gender, with counts per category. Used by the mess
 * dashboard so staff can see who is in each hostel block and how many.
 *
 * Query params:
 *   - hostel_block (optional): filter to one block
 *   - gender (optional): filter to one gender
 */
interface ResidentCountRow {
  hostel_block: string | null;
  gender: string | null;
  count: string;
}

async function implGet(
  _req: Request,
  ctx: ApiChainContext<unknown, AuthContext>,
) {
  const { auth } = ctx;
  try {
    const url = new URL(_req.url);
    const blockFilter = url.searchParams.get("hostel_block")?.trim() || null;
    const genderFilter = url.searchParams.get("gender")?.trim() || null;

    // Filter by active hostel residents only: active students with a hostel_block
    // set. Column types: student_details.hostel_block is text, and we need the
    // joined users for the unique_id/name. Use the students view for simple reads.
    const whereClauses: string[] = [];
    const params: any[] = [];
    if (blockFilter) {
      params.push(blockFilter);
      whereClauses.push(`sd.hostel_block = $${params.length}`);
    }
    if (genderFilter) {
      params.push(genderFilter);
      whereClauses.push(`b.gender = $${params.length}`);
    }
    const where = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

    // Aggregate by block and gender across active hostel residents.
    const aggRes = await query<ResidentCountRow>(
      `SELECT sd.hostel_block AS hostel_block,
              COALESCE(hb.gender, 'unknown') AS gender,
              COUNT(DISTINCT sd.user_id)::text AS count
         FROM student_details sd
         LEFT JOIN users u ON u.id = sd.user_id AND u.role = 'student' AND u.status = 'ACTIVE'
         LEFT JOIN hostel_buildings hb ON hb.code = sd.hostel_block
         WHERE u.id IS NOT NULL
           ${where}
         GROUP BY sd.hostel_block, COALESCE(hb.gender, 'unknown')
         ORDER BY hostel_block, gender`,
      params,
    );

    // Shape into blocks -> genders -> counts.
    const blocks: Record<string, Record<string, number>> = {};
    const totals: Record<string, number> = {};
    for (const row of aggRes.rows) {
      const b = row.hostel_block ?? "unknown";
      const g = row.gender ?? "unknown";
      blocks[b] = blocks[b] ?? {};
      blocks[b][g] = (blocks[b][g] ?? 0) + Number(row.count);
      totals[b] = (totals[b] ?? 0) + Number(row.count);
    }

    // Flatten into a list with block + gender + count, plus totals.
    const rows = Object.entries(blocks).flatMap(([block, genders]) =>
      Object.entries(genders).map(([gender, count]) => ({
        hostel_block: block,
        gender,
        count,
      })),
    );

    const grandTotal = Object.values(totals).reduce((a, b) => a + b, 0);

    return ok({
      generated_at: new Date().toISOString(),
      grand_total: grandTotal,
      totals,
      rows,
      blocks,
    });
  } catch (err) {
    log.error({ msg: "hostel_residents.load_failed", err: String(err) });
    return ok({ grand_total: 0, totals: {}, rows: [], blocks: {} });
  }
}

export const GET = withApiChain(implGet, {
  route: "/api/mess/hostel-residents",
  auth: "user",
  requiredRole: ["mess_incharge", "admin", "sysadmin", "hostel_manager", "deputy_warden"],
  rateLimit: { keyPrefix: "mess_hostel_residents", maxRequests: 60 },
});
