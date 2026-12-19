/**
 * Gate-pass → permission mirror (Architecture: one gate-consumable store).
 *
 * History: POST /api/passes writes `location_passes`; the gate scan consumes and
 * the expiry cron sweeps `permissions` (workflow_type='hostel'). Approved
 * location_passes were reusable forever, never expired, and had no escalation.
 *
 * Fix (option a — mirror, don't migrate): whenever a gate pass reaches
 * final_status='APPROVED', upsert a matching permissions row:
 *   workflow_type='hostel', status='APPROVED', current_stage='completed',
 *   requester_user_id = student_user_id = pass owner,
 *   reason = canonical exit reason, from/to = pass window,
 *   ticket_number = GP-<passId short> (deterministic, unique per pass).
 * The scan's existing consumption UPDATE then marks it used/ COMPLETED, and
 * the expiry cron sweeps it. Rejection cancels the mirror; consumption is
 * reflected back onto the gate pass via syncGatePassConsumption().
 *
 * Linkage: permission description carries `gate_pass:<id>`; lookup helper
 * findPermissionForGatePass() is the single join point (no FK column —
 * permissions is owned by the workflow engine, location_passes by passes API).
 */

import { query } from "@/lib/postgres";
import { generateTicketNumber } from "@/lib/permission-workflow";
import { normalizeExitReason } from "@/lib/student-exit-flow";

export interface GatePassMirrorInput {
  passId: string;
  userId: string; // pass owner (student)
  reason: string | null;
  fromDatetime: string | null;
  toDatetime: string | null;
  description?: string | null;
}

export function gatePassTicketNumber(passId: string): string {
  return `GP-${passId.replace(/-/g, "").slice(0, 12).toUpperCase()}`;
}

async function findPermissionForGatePass(passId: string): Promise<{ id: string; status: string; ticket_number: string } | null> {
  const { rows } = await query<{ id: string; status: string; ticket_number: string }>(
    `SELECT id, status, ticket_number FROM public.permissions
      WHERE description LIKE $1
      ORDER BY created_at DESC LIMIT 1`,
    [`%gate_pass:${passId}%`],
  );
  return rows[0] ?? null;
}

/** Create the permissions mirror for an approved gate pass (idempotent). */
export async function mirrorApprovedGatePass(input: GatePassMirrorInput): Promise<{ permissionId: string; ticketNumber: string; created: boolean } | null> {
  const existing = await findPermissionForGatePass(input.passId);
  if (existing) {
    return { permissionId: existing.id, ticketNumber: existing.ticket_number, created: false };
  }
  const canonicalReason = normalizeExitReason(input.reason);
  const ticket = gatePassTicketNumber(input.passId);
  // hostel workflow requires hostel_scope boys|girls (derived like the
  // permissions API: student_details.gender male→boys, female→girls).
  const { rows: scopeRows } = await query<{ gender: string | null }>(
    `SELECT gender FROM public.student_details WHERE user_id = $1::uuid LIMIT 1`,
    [input.userId],
  );
  const scopeGender = scopeRows[0]?.gender;
  const hostelScope = scopeGender === "male" ? "boys" : scopeGender === "female" ? "girls" : null;
  try {
    const { rows } = await query<{ id: string; ticket_number: string }>(
      `INSERT INTO public.permissions (
         ticket_number, workflow_type, requester_user_id, student_user_id,
         current_stage, status, priority, stage_history, reason, description,
         from_date, to_date, routed_to_role, hostel_scope
       ) VALUES (
         $1, 'hostel', $2::uuid, $2::uuid, 'completed', 'APPROVED', 'medium',
         $3::jsonb, $4, $5, $6, $7, 'completed', $8
       )
       RETURNING id, ticket_number`,
      [
        ticket,
        input.userId,
        JSON.stringify([
          { action: "GATE_PASS_APPROVED", timestamp: new Date().toISOString(), source: "gate_pass_mirror", gatePassId: input.passId },
        ]),
        canonicalReason,
        `${input.description ?? ""} gate_pass:${input.passId}`.trim(),
        input.fromDatetime,
        input.toDatetime,
        hostelScope,
      ],
    );
    const row = rows[0];
    return row ? { permissionId: row.id, ticketNumber: row.ticket_number, created: true } : null;
  } catch (err) {
    // ticket_number collision (concurrent mirror) → treat as existing.
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("ticket_number") || msg.includes("duplicate")) {
      const again = await findPermissionForGatePass(input.passId);
      if (again) return { permissionId: again.id, ticketNumber: again.ticket_number, created: false };
    }
    throw err;
  }
}

/** Cancel the mirror when the gate pass is rejected (no-op if consumed). */
export async function cancelGatePassMirror(passId: string): Promise<boolean> {
  const perm = await findPermissionForGatePass(passId);
  if (!perm || perm.status !== "APPROVED") return false;
  await query(
    `UPDATE public.permissions
        SET status = 'CANCELLED', updated_at = NOW(),
            stage_history = stage_history || jsonb_build_array(
              jsonb_build_object('action','GATE_PASS_REJECTED','timestamp',NOW(),'gatePassId',$2::text))
      WHERE id = $1::uuid AND status = 'APPROVED' AND used_at IS NULL`,
    [perm.id, passId],
  );
  return true;
}

/**
 * Reflect scan consumption back onto the gate pass: when the mirror row was
 * consumed by a scan (status COMPLETED / used_at set), stamp location_passes
 * used_at so both stores agree and the pass cannot be presented twice.
 */
export async function syncGatePassConsumption(passId: string): Promise<boolean> {
  const { rows } = await query<{ used_at: string | null; status: string }>(
    `SELECT used_at::text AS used_at, status FROM public.permissions
      WHERE description LIKE $1 ORDER BY created_at DESC LIMIT 1`,
    [`%gate_pass:${passId}%`],
  );
  const perm = rows[0];
  if (!perm?.used_at && perm?.status !== "COMPLETED") return false;
  await query(
    `UPDATE public.location_passes SET used_at = COALESCE(used_at, $2::timestamptz)
      WHERE id = $1::uuid AND used_at IS NULL`,
    [passId, perm.used_at],
  );
  return true;
}

/** Generate a permissions ticket number (shared sequence) for ad-hoc mirrors. */
export async function nextHostelTicket(): Promise<string> {
  return generateTicketNumber("hostel");
}
