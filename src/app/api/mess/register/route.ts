import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/db";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { getDayById, getNextActiveDay } from "../_helpers";
import { resolveScope } from "@/lib/student/scope";
import { categorizeHostelBlock, BLOCK_LABELS } from "@/lib/mess/block-categorization";

/**
 * POST /api/mess/register
 *
 * Student registers for a mess day BEFORE their token becomes scannable.
 * A caretaker can call this on the student's behalf when auth.role is
 * caretaker (the studentId body param is trusted only for caretaker).
 *
 * Body: { messDayId?, primaryItem, willBePresent, studentId? }
 *
 * Returns:
 *   registered: true
 *   block: GenderBlock            — the student's gender + block category
 *   blockLabel: string
 *   scanLink: string             — the shared scanner URL with ?counter=
 *   studentScanLink: string      — per-student QR link (?student=)
 *   tokenIssued: boolean
 */

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  try {
    const body = await req.json().catch(() => null);
    const messDayId: string = body?.messDayId ?? "";
    const primaryItem: string = body?.primaryItem ?? "";
    const willBePresent: boolean = body?.willBePresent ?? true;

    // Determine target student. Caretaker may pass studentId; student uses self.
    let targetId = auth.userId;
    if (auth.role === "caretaker" && typeof body?.studentId === "string" && body.studentId) {
      targetId = body.studentId;
    }

    const day = messDayId ? await getDayById(messDayId) : await getNextActiveDay();
    if (!day) return fail("DAY_NOT_FOUND", "No mess day found", 404);
    if (!day.is_active) return fail("DAY_INACTIVE", "This mess day is not open", 400);

    // Fetch the target student's block + gender for categorization.
    const stuRes = await query<{
      id: string;
      unique_id: string;
      name: string;
      hostel_block: string | null;
      gender: string | null;
      assigned_hostel: string | null;
    }>(
      `SELECT u.id, u.unique_id, u.name,
              COALESCE(sd.hostel_block, u.assigned_hostel) AS hostel_block,
              sd.gender,
              u.assigned_hostel
         FROM public.users u
         LEFT JOIN public.student_details sd ON sd.user_id = u.id
        WHERE u.id = $1::uuid`,
      [targetId],
    );
    const stu = stuRes.rows[0];
    if (!stu) return fail("STUDENT_NOT_FOUND", "No student profile found", 404);

    // Token availability: in-hostel presence + mess member (only for student role).
    let tokenAvailable = true;
    if (auth.role === "student") {
      const scope = await resolveScope(targetId);
      tokenAvailable = scope.scopes.mess_token_available;
      if (!tokenAvailable) {
        return ok({
          registered: true,
          tokenIssued: false,
          block: categorizeHostelBlock(stu.hostel_block),
          blockLabel: BLOCK_LABELS[categorizeHostelBlock(stu.hostel_block)],
          reason: scope.reasons.mess_token_available ?? "Not in hostel",
        });
      }
    }

    // Register: upsert the preference so the attendance ledger counts them.
    const block = categorizeHostelBlock(stu.hostel_block);
    await query(
      `INSERT INTO public.mess_preferences
         (user_id, mess_day_id, primary_item, will_be_present, hostel_block)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5)
       ON CONFLICT (user_id, mess_day_id)
       DO UPDATE SET primary_item = EXCLUDED.primary_item,
                    will_be_present = EXCLUDED.will_be_present,
                    hostel_block = COALESCE(EXCLUDED.hostel_block, mess_preferences.hostel_block)`,
      [targetId, day.id, primaryItem, willBePresent, stu.hostel_block ?? null],
    );

    // Build shared scan links. The operator-side link carries the block so
    // the scanner can pre-select the right counter; the student-side link
    // carries the student id so the counter can verify + serve.
    // Use a relative path so the client can prefix with its own origin.
    const scanLink = `/mess/scan?block=${block}&student=${stu.id}`;
    const studentScanLink = `/student/mess/qr?block=${block}`;

    return ok({
      registered: true,
      tokenIssued: tokenAvailable,
      block,
      blockLabel: BLOCK_LABELS[block],
      rollNo: stu.unique_id,
      name: stu.name,
      scanLink,
      studentScanLink,
    });
  } catch (err) {
    console.error("[mess/register POST]", err);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Registration failed" } },
      { status: 500 },
    );
  }
}

export const POST = withApiChain(handlePost, {
  route: "/api/mess/register",
  auth: "user",
});
