import { NextRequest } from "next/server";
import { z } from "zod";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * POST /api/webhooks/sbicollect — idempotent SBI Collect / UPI challan ingress.
 *
 * Inserts `idempotency_key = utr_number` into `processed_events`
 * (`ON CONFLICT (idempotency_key) DO NOTHING`). Duplicate bank retries return
 * `DUPLICATE_IGNORED` cleanly without double-crediting `fee_payment_references`.
 */
const Body = z.object({
  utr_number: z.string().min(4).max(120),
  roll_no: z.string().max(40).optional(),
  student_id: z.string().uuid().optional(),
  fee_type: z.string().max(120).optional(),
  amount_inr: z.number().nonnegative(),
  pay_method: z.enum(["SBI_COLLECT", "UPI", "CARD"]).optional(),
});

async function implPost(req: NextRequest, _ctx: ApiChainContext<unknown, AuthContext>) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return fail(
      "VALIDATION",
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
    );
  }

  const { utr_number, roll_no, student_id, fee_type, amount_inr, pay_method } = parsed.data;
  const method = pay_method ?? (utr_number.startsWith("UPI") ? "UPI" : "SBI_COLLECT");
  const source = method === "UPI" ? "upi" : "sbi_collect";
  const eventType = method === "UPI" ? "upi_payment" : "sbi_collect_payment";

  const result = await withTransaction(async (client) => {
    const ins = await client.query<{ idempotency_key: string }>(
      `INSERT INTO public.processed_events (idempotency_key, source, event_type, entity_ref)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (idempotency_key) DO NOTHING
       RETURNING idempotency_key`,
      [utr_number, source, eventType, roll_no ?? student_id ?? utr_number],
    );

    if (ins.rows.length === 0) {
      return { duplicate: true as const };
    }

    // Resolve student_id if roll_no was provided
    let resolvedStudentId = student_id ?? null;
    if (!resolvedStudentId && roll_no) {
      const st = await client.query<{ user_id: string }>(
        `SELECT user_id FROM public.student_details WHERE roll_number = $1 LIMIT 1`,
        [roll_no],
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { user_id: string }[] }; });
      resolvedStudentId = st.rows[0]?.user_id ?? null;
    }

    if (resolvedStudentId) {
      await client.query(
        `INSERT INTO public.fee_payment_references
           (student_id, utr_ref, pay_method, amount_inr, status, reconciled_at)
         VALUES ($1::uuid, $2, $3, $4, 'RECONCILED', NOW())`,
        [resolvedStudentId, utr_number, method, amount_inr],
      ).catch(() => ({}));
    }

    await client.query(
      `INSERT INTO public.domain_outbox (event_type, payload, idempotency_key, status)
       VALUES ('CHALLAN_RECONCILED', $1::jsonb, $2, 'PENDING')
       ON CONFLICT DO NOTHING`,
      [
        JSON.stringify({
          utr_number,
          roll_no: roll_no ?? null,
          student_id: resolvedStudentId,
          fee_type: fee_type ?? "Exam / Tuition Fee",
          amount_inr,
          pay_method: method,
          reconciledAt: new Date().toISOString(),
        }),
        `challan:${utr_number}`,
      ],
    );

    return { duplicate: false as const, studentId: resolvedStudentId };
  });

  if (result.duplicate) {
    return ok({
      utr_number,
      event_status: "DUPLICATE_IGNORED (processed_events)",
      duplicate: true,
    });
  }

  return ok({
    utr_number,
    event_status: "PROCESSED_COMMITTED",
    duplicate: false,
    studentId: result.studentId,
  });
}

export const POST = withApiChain(implPost, {
  route: "/api/webhooks/sbicollect",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "principal"],
  rateLimit: { keyPrefix: "webhook_sbicollect", maxRequests: 120 },
});
