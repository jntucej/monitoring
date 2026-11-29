/**
 * POST /api/faculty/forms/submit — compile-time-validated faculty form.
 *
 * Body: { formKey, values }
 *
 * formKey is one of the catalog form registry (attendance_amendment,
 * class_reschedule, lab_swap, leave_delegation, faculty_grievance). The
 * schema is read live from policy_versions (faculty_gatekeeper config_payload
 * .faculty_form_schemas → form_schemas row) — no hardcoded fields.
 *
 * Side effects:
 *   - 1-click Telegram approval cards (faculty_telegram_approvals) for
 *     class_reschedule / lab_swap.
 *   - HOD leave-delegation request (faculty_delegations) for leave_delegation.
 *   - Outbox events (FACULTY_FORM_SUBMITTED) for the relay worker.
 */

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { query, withTransaction } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";

interface SubmitBody {
  formKey: string;
  values: Record<string, unknown>;
}

async function implPost(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;

  let body: SubmitBody;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_BODY", "Request body must be valid JSON", 400);
  }

  const { formKey, values } = body;
  if (!formKey || !values || typeof values !== "object") {
    return fail("MISSING_FIELDS", "formKey + values object required", 400);
  }

  // Live schema lookup: faculty_gatekeeper policy → faculty_form_schemas.
  const policy = await query<{ cfg: Record<string, unknown> }>(
    `SELECT config_payload AS cfg FROM public.policy_versions
      WHERE policy_domain = 'faculty_gatekeeper' AND status = 'ACTIVE'
      ORDER BY effective_window DESC NULLS LAST LIMIT 1`,
  );
  const registered = ((policy.rows[0]?.cfg?.faculty_form_schemas ?? []) as string[]);
  if (!registered.includes(formKey)) {
    return fail("UNKNOWN_FORM", `formKey "${formKey}" is not in the faculty form registry`, 400);
  }

  // JSON schema validation from form_schemas (live, not hardcoded).
  const schemaRes = await query<{ json_schema: Record<string, unknown> }>(
    `SELECT json_schema FROM public.form_schemas WHERE key = $1`,
    [formKey],
  );
  const jsonSchema = schemaRes.rows[0]?.json_schema ?? null;
  const required = (jsonSchema?.required as string[] | undefined) ?? [];
  const missing = required.filter((k) => values[k] === undefined || values[k] === null || values[k] === "");
  if (missing.length > 0) {
    return fail("VALIDATION_FAILED", `Missing required fields: ${missing.join(", ")}`, 422);
  }

  const result = await withTransaction(
    async (client) => {
      const telegramOneClick = formKey === "class_reschedule" || formKey === "lab_swap";
      const isDelegation = formKey === "leave_delegation";

      // 1-click Telegram approval card (class_reschedule / lab_swap).
      if (telegramOneClick) {
        await client.query(
          `INSERT INTO public.faculty_telegram_approvals (faculty_id, form_key, title, payload, status)
           VALUES ($1, $2, $3, $4::jsonb, 'PENDING_TELEGRAM')`,
          [
            auth.userId,
            formKey,
            String(values.title ?? values.reason ?? formKey),
            JSON.stringify(values),
          ] as unknown as string[],
        );
      }

      // Leave delegation request (HOD / Principal activation).
      if (isDelegation) {
        await client.query(
          `INSERT INTO public.faculty_delegations
             (faculty_id, delegate_faculty_id, delegate_label, leave_type, window_start, window_end, handover_notes, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'PENDING')`,
          [
            auth.userId,
            values.delegate_faculty_id ?? null,
            String(values.delegate_label ?? "Leave Delegate"),
            String(values.leave_type ?? "leave"),
            String(values.window_start ?? values.start ?? ""),
            String(values.window_end ?? values.end ?? ""),
            String(values.handover_notes ?? ""),
          ] as unknown as string[],
        );
      }

      // Outbox: relay to the telegram / HOD worker.
      await client.query(
        `INSERT INTO public.domain_outbox (event_type, payload, status, idempotency_key)
         VALUES ($1, $2::jsonb, 'PENDING', $3)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          isDelegation ? "LEAVE_DELEGATION_REQUESTED" : "FACULTY_FORM_SUBMITTED",
          JSON.stringify({ formKey, values, submittedBy: auth.userId }),
          `fac-form-${formKey}-${auth.userId}-${Date.now()}`,
        ],
      );

      return { telegramOneClick, isDelegation, accepted: true };
    },
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  return ok({ formKey, ...result });
}

export const POST = withApiChain(implPost, {
  route: "/api/faculty/forms/submit",
  auth: "user",
  requiredRole: ["faculty", "hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "faculty_form_submit", maxRequests: 60, windowMs: 60_000 },
});
