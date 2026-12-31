// src/app/api/principal/budget-and-grants/route.ts
// GET /api/principal/budget-and-grants — fee/budget usage + scholarships
// derived from real finance tables: fee_items, fee_payment_references,
// scholarships and scholarship_awards (no budgets table exists).
// Principal only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const [byFeeType, payments, scholarships, awards] = await Promise.all([
      query<{
        fee_type: string;
        items: string;
        amount: string;
        paid: string;
        outstanding: string;
      }>(
        `SELECT fee_type,
                COUNT(*)::text AS items,
                COALESCE(SUM(amount), 0)::text AS amount,
                COALESCE(SUM(paid), 0)::text AS paid,
                COALESCE(SUM(GREATEST(amount - paid, 0)), 0)::text AS outstanding
           FROM public.fee_items
          GROUP BY fee_type
          ORDER BY fee_type ASC`,
      ),
      query<{
        id: string;
        student_id: string;
        utr_ref: string;
        pay_method: string;
        amount_inr: string;
        status: string;
        reconciled_at: string | null;
        created_at: string;
      }>(
        `SELECT id::text AS id, student_id::text AS student_id, utr_ref, pay_method,
                amount_inr::text AS amount_inr, status,
                reconciled_at::text AS reconciled_at, created_at::text AS created_at
           FROM public.fee_payment_references
          ORDER BY created_at DESC
          LIMIT 100`,
      ),
      query<{
        id: string;
        student_id: string;
        scheme: string;
        status: string;
        amount: string | null;
        academic_year: number | null;
        updated_at: string;
      }>(
        `SELECT id::text AS id, student_id::text AS student_id, scheme, status,
                amount::text AS amount, academic_year, updated_at::text AS updated_at
           FROM public.scholarships
          ORDER BY updated_at DESC
          LIMIT 100`,
      ),
      query<{
        id: string;
        student_id: string;
        scheme_name: string;
        amount: string;
        status: string;
        created_at: string;
      }>(
        `SELECT id::text AS id, student_id::text AS student_id, scheme_name,
                amount::text AS amount, status, created_at::text AS created_at
           FROM public.scholarship_awards
          ORDER BY created_at DESC
          LIMIT 100`,
      ),
    ]);

    const budgets = byFeeType.rows.map((r) => ({
      feeType: r.fee_type,
      items: Number(r.items),
      amount: Number(r.amount),
      paid: Number(r.paid),
      outstanding: Number(r.outstanding),
      utilization: Number(r.amount) > 0 ? Math.round((Number(r.paid) / Number(r.amount)) * 100) : 0,
    }));

    const totals = budgets.reduce(
      (acc, b) => ({
        amount: acc.amount + b.amount,
        paid: acc.paid + b.paid,
        outstanding: acc.outstanding + b.outstanding,
      }),
      { amount: 0, paid: 0, outstanding: 0 },
    );

    return ok({
      budgets,
      summary: {
        ...totals,
        feeTypes: budgets.length,
        utilization: totals.amount > 0 ? Math.round((totals.paid / totals.amount) * 100) : 0,
      },
      payments: payments.rows,
      scholarships: scholarships.rows,
      awards: awards.rows,
      counts: {
        feeTypes: budgets.length,
        payments: payments.rows.length,
        scholarships: scholarships.rows.length,
        awards: awards.rows.length,
      },
    });
  } catch (err) {
    console.error("principal/budget-and-grants GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load budget and grants data.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});
