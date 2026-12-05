import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/db";
import { ok, fail } from "@/server/http/response";
import { getDayById, getNextActiveDay } from "../_helpers";
import { TIER } from "@/server/policy/roles";
import type { AuthContext } from "@/lib/authContext";
import { categorizeHostelBlock, BLOCK_LABELS, GENDER_BY_BLOCK, type GenderBlock } from "@/lib/mess/block-categorization";

/**
 * GET /api/mess/attendance?dayId=<uuid>
 *
 * Meal attendance for the Mess In-charge: per-gender-block declared vs
 * confirmed attendance, with a per-student detail list.  Each student's
 * record is linked to their hostel-block + gender category so the
 * standalone token-consumption dashboards can query by category.
 */

export interface AttendanceStudentRow {
  studentId: string;
  rollNo: string;
  name: string;
  gender: "male" | "female" | null;
  block: GenderBlock;
  blockLabel: string;
  declared: boolean;
  confirmed: boolean;
  servedAt: string | null;
}

export interface AttendanceBlockStats {
  block: GenderBlock;
  blockLabel: string;
  gender: "male" | "female" | null;
  declared: number;
  confirmed: number;
  veg: number;
  nonVeg: number;
  attendanceRate: number;
  students: AttendanceStudentRow[];
}

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const dayIdParam = req.nextUrl.searchParams.get("dayId");
    const day = dayIdParam ? await getDayById(dayIdParam) : await getNextActiveDay();
    if (!day) return fail("DAY_NOT_FOUND", "No mess day found", 404);

    const res = await query(
      `SELECT COALESCE(p.hostel_block, '') AS hostel_block,
              COALESCE(sd.gender, '') AS gender,
              p.user_id,
              p.will_be_present,
              p.primary_item,
              u.unique_id,
              u.name,
              s.served_at
         FROM mess_preferences p
         LEFT JOIN mess_meal_served s
           ON s.mess_day_id = p.mess_day_id AND s.user_id::text = p.user_id::text
         LEFT JOIN public.users u ON u.id = p.user_id::uuid
         LEFT JOIN public.student_details sd ON sd.user_id = p.user_id::uuid
        WHERE p.mess_day_id::text = $1
          AND p.will_be_present = TRUE
        ORDER BY p.hostel_block, u.name`,
      [day.id]
    );

    type Agg = { students: AttendanceStudentRow[]; veg: number; nonVeg: number };
    const byBlock = new Map<GenderBlock, Agg>();

    for (const r of res.rows as unknown as Array<{
      hostel_block: string | null;
      gender: string | null;
      user_id: string;
      will_be_present: boolean;
      primary_item: string | null;
      unique_id: string | null;
      name: string | null;
      served_at: string | null;
    }>) {
      const block = categorizeHostelBlock(r.hostel_block);
      const row: AttendanceStudentRow = {
        studentId: r.user_id,
        rollNo: r.unique_id ?? "",
        name: r.name ?? "Unknown",
        gender: (r.gender as "male" | "female" | null) || null,
        block,
        blockLabel: BLOCK_LABELS[block],
        declared: true,
        confirmed: r.served_at !== null,
        servedAt: r.served_at,
      };
      const agg = byBlock.get(block) ?? { students: [], veg: 0, nonVeg: 0 };
      agg.students.push(row);
      // primary_item drives the veg / non-veg split.
      if (r.primary_item === "VEG") agg.veg += 1;
      else if (r.primary_item === "NON_VEG") agg.nonVeg += 1;
      byBlock.set(block, agg);
    }

    const blocks: AttendanceBlockStats[] = (Object.keys(BLOCK_LABELS) as GenderBlock[]).map((b) => {
      const agg = byBlock.get(b);
      const students = agg?.students ?? [];
      const declared = students.length;
      const confirmed = students.filter((s) => s.confirmed).length;
      const veg = agg?.veg ?? 0;
      const nonVeg = agg?.nonVeg ?? 0;
      return {
        block: b,
        blockLabel: BLOCK_LABELS[b],
        gender: GENDER_BY_BLOCK[b],
        declared,
        confirmed,
        veg,
        nonVeg,
        attendanceRate: declared > 0 ? Math.round((confirmed / declared) * 100) : 0,
        students,
      };
    }).filter((b) => b.block !== "UNASSIGNED" || b.students.length > 0);

    const totals = blocks.reduce(
      (acc, b) => ({
        declared: acc.declared + b.declared,
        confirmed: acc.confirmed + b.confirmed,
        veg: acc.veg + b.veg,
        nonVeg: acc.nonVeg + b.nonVeg,
      }),
      { declared: 0, confirmed: 0, veg: 0, nonVeg: 0 }
    );
    const attendanceRate = totals.declared > 0 ? Math.round((totals.confirmed / totals.declared) * 100) : 0;

    return ok({
      messDayId: day.id,
      mealDate: day.meal_date,
      byHostelBlock: blocks,
      totals: { ...totals, attendanceRate },
    });
  } catch (err) {
    console.error("[mess/attendance GET]", err);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to load meal attendance" } },
      { status: 500 }
    );
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/mess/attendance",
  auth: "user",
  requiredRole: TIER.MESS_INCHARGE,
  rateLimit: { keyPrefix: "mess_attendance_get" },
});
