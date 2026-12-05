import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/db";
import { ok, fail } from "@/server/http/response";
import { TIER } from "@/server/policy/roles";
import type { AuthContext } from "@/lib/authContext";
import { categorizeHostelBlock, BLOCK_LABELS, GENDER_BY_BLOCK, type GenderBlock } from "@/lib/mess/block-categorization";

/**
 * GET /api/mess/tokens/[block]?dayId=<uuid>
 *
 * Standalone per-hostel-block token-consumption overview. Every token record
 * is linked to its student's resource (user + student_details → hostel_block +
 * gender), so caretakers can see exactly how many tokens were consumed, which
 * students still need to consume, and the parametric breakdown (gender,
 * meal type, serving method) for one block at a time.
 *
 * `block` is one of BH1 | BH2 | GH1 | GH2 | UNASSIGNED.
 */

interface TokenStudent {
  studentId: string;
  rollNo: string;
  name: string;
  gender: "male" | "female" | null;
  block: GenderBlock;
  blockLabel: string;
  tokenCode: string | null;
  status: "pending" | "consumed" | "revoked" | "expired";
  consumedAt: string | null;
  method: string;
  mealType: string | null;
  primaryItem: string | null;
}

function getBlock(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  // /api/mess/tokens/:block -> second-to-last segment is 'tokens', last is block
  const idx = segments.lastIndexOf("tokens");
  return decodeURIComponent(segments[idx + 1] ?? "");
}

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const rawBlock = getBlock(req);
    const block = categorizeHostelBlock(rawBlock);
    if (block === "UNASSIGNED") {
      return fail("INVALID_BLOCK", `Unknown block '${rawBlock}'`, 404);
    }

    const dayId = req.nextUrl.searchParams.get("dayId");

    const dayRes = dayId
      ? await query<{ id: string; meal_date: string; meal_type: string }>(
          `SELECT id, meal_date::text AS meal_date, meal_type FROM public.mess_days WHERE id = $1::uuid LIMIT 1`,
          [dayId],
        )
      : await query<{ id: string; meal_date: string; meal_type: string }>(
          `SELECT id, meal_date::text AS meal_date, meal_type
             FROM public.mess_days
            WHERE is_active = true
            ORDER BY window_opens_at DESC LIMIT 1`
        );
    const day = dayRes.rows[0];
    if (!day) return fail("DAY_NOT_FOUND", "No mess day found", 404);

    // mess_tokens: used_at null → pending; revoked_at set → revoked;
    // expires_at < now → expired; used_at set → consumed.
    const res = await query(
      `SELECT t.id AS token_id,
              t.token_code,
              t.user_id AS student_id,
              t.primary_item,
              CASE
                WHEN t.used_at IS NOT NULL THEN 'consumed'
                WHEN t.revoked_at IS NOT NULL THEN 'revoked'
                WHEN t.expires_at < NOW() THEN 'expired'
                ELSE 'pending'
              END AS token_status,
              t.used_at AS consumed_at,
              u.unique_id AS roll_no,
              u.name,
              sd.gender,
              sd.hostel_block
         FROM public.mess_tokens t
         JOIN public.users u ON u.id = t.user_id::uuid
         LEFT JOIN public.student_details sd ON sd.user_id = t.user_id::uuid
         WHERE t.mess_day_id::text = $1
           AND u.status = 'ACTIVE'
         ORDER BY u.name`,
      [day.id],
    );

    // Filter to the requested gender-category by matching the student's
    // hostel_block to this block's category.
    const students: TokenStudent[] = res.rows
      .filter((r: Record<string, unknown>) => {
        const rawBlock = String(r.hostel_block ?? "");
        return categorizeHostelBlock(rawBlock) === block;
      })
      .map((r: Record<string, unknown>) => {
        const categorized = categorizeHostelBlock(String(r.hostel_block ?? ""));
        const status = String(r.token_status ?? "");
        const normalized: TokenStudent["status"] =
          status === "CONSUMED" || status === "consumed"
            ? "consumed"
            : status === "REVOKED" || status === "revoked"
              ? "revoked"
              : status === "EXPIRED" || status === "expired"
                ? "expired"
                : "pending";
        return {
          studentId: String(r.student_id),
          rollNo: String(r.roll_no ?? ""),
          name: String(r.name ?? "Unknown"),
          gender: ((r.gender as "male" | "female" | null) || null),
          block: categorized,
          blockLabel: BLOCK_LABELS[categorized],
          tokenCode: r.token_code != null ? String(r.token_code) : null,
          status: normalized,
          consumedAt: r.consumed_at != null ? String(r.consumed_at) : null,
          method: "TOKEN_SCAN",
          mealType: day.meal_type,
          primaryItem: r.primary_item != null ? String(r.primary_item) : null,
        };
      });

    const consumed = students.filter((s) => s.status === "consumed").length;
    const pending = students.filter((s) => s.status === "pending").length;
    const revoked = students.filter((s) => s.status === "revoked").length;
    const expired = students.filter((s) => s.status === "expired").length;

    const byMethod = students.reduce<Record<string, number>>((acc, s) => {
      const key = s.status === "consumed" ? s.method ?? "UNKNOWN" : s.status;
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {});

    return ok({
      block,
      blockLabel: BLOCK_LABELS[block],
      gender: GENDER_BY_BLOCK[block],
      messDayId: day.id,
      mealDate: day.meal_date,
      mealType: day.meal_type,
      totals: {
        declared: students.length,
        consumed,
        pending,
        revoked,
        expired,
        consumptionRate: students.length > 0 ? Math.round((consumed / students.length) * 100) : 0,
      },
      byMethod,
      students,
    });
  } catch (err) {
    console.error("[mess/tokens/block GET]", err);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to load token consumption" } },
      { status: 500 },
    );
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/mess/tokens/[block]",
  auth: "user",
  requiredRole: TIER.MESS_INCHARGE,
  rateLimit: { keyPrefix: "mess_tokens_block_get" },
});
