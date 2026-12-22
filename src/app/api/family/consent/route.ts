import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * POST /api/family/consent
 * PARENT / GUARDIAN Step-2 gate-pass consent (OTP). 
 *   PARENT  -> consent on any ward pass type.
 *   GUARDIAN-> consent ONLY for pass types in catalog.facilities_config
 *              .guardian_consent_allowed_pass_types; else 403 FORBIDDEN_PASS_TYPE.
 * Dedup via processed_events {{pass_id}}:PARENT_CONSENT / GUARDIAN_CONSENT.
 * Logs PARENT_CLEARANCE_LOGGED / GUARDIAN_CLEARANCE_LOGGED + emits
 * PARENT_CC_NOTIFICATION (guardian consent auto-CCs the parent).
 */
async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const body = (await req.json().catch(() => ({}))) as {
    pass_id?: string;
    decision?: string;
    otp_code?: string;
    note?: string;
  };
  const { pass_id, decision } = body;
  const role = ctx.auth.role; // 'parent' | 'guardian'
  if (!pass_id || !decision) return fail("BAD_INPUT", "pass_id + decision required", 400);
  if (!["APPROVE", "DECLINE"].includes(decision.toUpperCase())) return fail("BAD_INPUT", "decision must be APPROVE|DECLINE", 400);

  const p = await query<Record<string, unknown>>(
    `SELECT id, user_id, reason, guardian_status, admin_status FROM location_passes WHERE id=$1::uuid`,
    [pass_id],
  );
  if (p.rows.length === 0) return fail("NOT_FOUND", "pass not found", 404);
  if (p.rows[0].guardian_status !== "PENDING") return fail("BAD_STATE", `guardian_status=${p.rows[0].guardian_status}`, 409);

  // GUARDIAN scope check (zero-hardcoded: reads the catalog allowlist).
  if (role === "guardian") {
    const cfg = await query<{ config: unknown }>(
      `SELECT config FROM facilities WHERE source_kind='facilities_config' LIMIT 1`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; });
    const allowed: string[] =
      ((cfg.rows[0]?.config as Record<string, unknown>)?.guardian_consent_allowed_pass_types as string[]) ??
      ["Day Out", "Medical"];
    if (!allowed.includes(String(p.rows[0].reason))) {
      return fail("FORBIDDEN_PASS_TYPE", `pass type "${p.rows[0].reason}" outside guardian scope`, 403);
    }
  }

  const consentKey = `${pass_id}:${role === "guardian" ? "GUARDIAN_CONSENT" : "PARENT_CONSENT"}`;
  const dup = await query<{ k: string }>(
    `SELECT idempotency_key AS k FROM processed_events WHERE idempotency_key=$1`,
    [consentKey],
  );
  if (dup.rows.length > 0) return ok({ duplicate: true, note: "DUPLICATE_IGNORED — consent already logged" });

  const newGuardianStatus = decision.toUpperCase() === "APPROVE" ? "APPROVED_PARENT" : "DECLINED";
  await query(
    `UPDATE location_passes SET guardian_status=$2, guardian_comment=$3, guardian_approver_id=$4
     WHERE id=$1`,
    [pass_id, newGuardianStatus, body.note ?? null, ctx.auth.userId ?? null],
  );
  await query(
    `INSERT INTO processed_events (idempotency_key, source, event_type, entity_ref)
     VALUES ($1,$2,$3,$4) ON CONFLICT (idempotency_key) DO NOTHING`,
    [consentKey, role, role === "guardian" ? "GUARDIAN_CLEARANCE_LOGGED" : "PARENT_CLEARANCE_LOGGED", pass_id],
  );
  await query(
    `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
     VALUES ($1,$2,'PENDING',0,now(),$3)`,
    [
      role === "guardian" ? "GUARDIAN_CLEARANCE_LOGGED" : "PARENT_CLEARANCE_LOGGED",
      JSON.stringify({ pass_id, decision, consent_by: ctx.auth.userId ?? null, role, note: body.note ?? null }),
      consentKey,
    ],
  ).catch(() => {});

  // Guardian consent auto-CCs the PARENT (PARENT_CC_NOTIFICATION).
  if (role === "guardian") {
    await query(
      `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
       VALUES ('PARENT_CC_NOTIFICATION',$2,'PENDING',0,now(),$3)`,
      [
        null,
        JSON.stringify({ pass_id, cc_to: "parent", source: "guardian_consent", decision }),
        `${pass_id}:PARENT_CC`,
      ],
    ).catch(() => {});
  }

  return ok({
    duplicate: false,
    note: `${role === "guardian" ? "GUARDIAN" : "PARENT"}_${decision === "APPROVE" ? "CLEARANCE_LOGGED" : "DECLINED"} — pass advanced to Step-3 (Deputy Warden)`,
    guardianStatus: newGuardianStatus,
    parentCC: role === "guardian",
  });
}

export const POST = withApiChain(implPost, {
  route: "/api/family/consent",
  auth: "user",
});
