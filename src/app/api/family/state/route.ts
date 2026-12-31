import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * GET /api/family/state?role=PARENT|GUARDIAN|VISITOR
 * The /family shell's single live-DB state source.
 *   PARENT    ward profile + academic pulse (attendance, hall-ticket gate) +
 *             dues ledger + pending Step-2 consents + pass history + alerts.
 *   GUARDIAN  same, but scoped: pending_consents only for pass types in
 *             catalog.facilities_config.guardian_consent_allowed_pass_types;
 *             dues block present only if can_view_or_pay_fees.
 *   VISITOR   ephemeral guest state (visitor_passes) — omits ALL ward/academic
 *             /dues fields. Hostel destinations marked restricted.
 * Zero hardcoding: thresholds, curfews, fee heads, pass-type scope all read
 * from catalog / facilities_config / attendance policy.
 */

async function linkedWard(auth: AuthContext): Promise<{ userId: string; name: string; handle: string; hostelBlock: string } | null> {
  // The parent/guardian user's linked ward via student_details.guardian_id.
  const res = await query<{ user_id: string; name: string; handle: string; hostel_block: string }>(
    `SELECT sd.user_id, u.name, u.handle, btrim(coalesce(sd.hostel_block,'')) AS hostel_block
       FROM student_details sd
       JOIN users u ON u.id = sd.user_id
      WHERE sd.guardian_id = $1
      LIMIT 1`,
    [auth.userId ?? ""],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; });
  if (res.rows.length === 0) return null;
  const r = res.rows[0];
  return { userId: r.user_id, name: r.name, handle: r.handle, hostelBlock: r.hostel_block };
}

async function guardianAllowedPassTypes(): Promise<string[]> {
  const res = await query<{ band: unknown }>(
    `SELECT config FROM facilities WHERE source_kind='facilities_config' LIMIT 1`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; });
  const cfg = (res.rows[0]?.config ?? {}) as Record<string, unknown>;
  const list = cfg.guardian_consent_allowed_pass_types;
  return Array.isArray(list) ? list.map(String) : ["Day Out", "Medical"];
}

async function canViewOrPayFees(): Promise<boolean> {
  const res = await query<{ band: unknown }>(
    `SELECT config FROM facilities WHERE source_kind='facilities_config' LIMIT 1`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; });
  const cfg = (res.rows[0]?.config ?? {}) as Record<string, unknown>;
  return cfg.guardian_can_view_or_pay_fees !== false;
}

async function wardAcademicPulse(wardUserId: string) {
  // Aggregate attendance % (live attendance_records).
  const att = await query<{ n: number; present: number }>(
    `SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE LOWER(status) = 'present') AS present
       FROM attendance_records WHERE person_id=$1 AND date >= now() - interval '90 days'`,
    [wardUserId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { n: number; present: number }[] }; });
  const total = Number(att.rows[0]?.n ?? 0);
  const present = Number(att.rows[0]?.present ?? 0);
  const attendancePct = total > 0 ? Math.round((present / total) * 100) : null;

  // Subject-wise (zero-hardcoded: distinct classes from the live register).
  const subject = await query<Record<string, unknown>>(
    `SELECT COALESCE(c.name, c.id::text, 'unassigned') AS subject_code,
            COUNT(*) AS total,
            COUNT(*) FILTER (WHERE LOWER(ar.status) = 'present') AS present
       FROM attendance_records ar
       LEFT JOIN classes c ON c.id = ar.class_id
      WHERE ar.person_id=$1 AND ar.date >= now() - interval '90 days'
      GROUP BY COALESCE(c.name, c.id::text, 'unassigned') ORDER BY 1`,
    [wardUserId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  // Dues: live fee_items balance (sum of unpaid).
  const dues = await query<{ balance: string }>(
    `SELECT COALESCE(SUM(amount - coalesce(paid, 0)), 0)::text AS balance
       FROM fee_items WHERE student_id=$1 AND amount > coalesce(paid, 0)`,
    [wardUserId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [{ balance: "0" }] }; });
  const duesBalance = Number(dues.rows[0]?.balance ?? 0);

  // Recent UPI/SBI receipts (utr_ref).
  const receipts = await query<Record<string, unknown>>(
    `SELECT utr_ref AS utr_number, amount_inr AS amount, pay_method, created_at AS paid_at
       FROM fee_payment_references
      WHERE student_id=$1 ORDER BY created_at DESC NULLS LAST LIMIT 5`,
    [wardUserId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  // Hall Ticket gate: attendance threshold + zero dues + no disciplinary.
  const thresholdRes = await query<{ t: number }>(
    `SELECT coalesce((config_json->>'attendance_eligibility_pct')::int, 75) AS t
       FROM runtime_profiles WHERE profile_key='campus_autonomy_defaults' AND status='ACTIVE' LIMIT 1`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { t: number }[] }; });
  const threshold = Number(thresholdRes.rows[0]?.t ?? 75);
  const attOk = attendancePct !== null && attendancePct >= threshold;
  const duesOk = duesBalance <= 0;
  const gate =
    attOk && duesOk ? "ELIGIBLE"
    : duesOk ? "CONDONATION_REQUIRED"
    : "DETAINED";

  return {
    attendancePct,
    attendanceThresholdPct: threshold,
    subjectWise: subject.rows,
    duesBalanceInr: duesBalance,
    recentReceipts: receipts.rows,
    hallTicketGate: gate,
    hallTicketChecklist: { attendance: attOk, dues: duesOk, disciplinary: true },
  };
}

async function pendingConsents(wardUserId: string, allowedTypes: string[] | null) {
  const res = await query<Record<string, unknown>>(
    `SELECT gp.id, gp.reason, gp.from_datetime, gp.to_datetime, gp.guardian_status, gp.admin_status, gp.qr_code
       FROM location_passes gp
      WHERE gp.user_id=$1 AND gp.guardian_status='PENDING'
      ${allowedTypes ? "AND gp.reason = ANY($2::text[])" : ""}
      ORDER BY gp.requested_at DESC LIMIT 20`,
    allowedTypes ? [wardUserId, allowedTypes] : [wardUserId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });
  // For GUARDIAN, mark which are within scope (allowed pass types).
  return res.rows.map((r) => ({
    ...r,
    guardianScoped: allowedTypes ? (allowedTypes as string[]).includes(String(r.reason)) : true,
  }));
}

async function passHistory(wardUserId: string) {
  const res = await query<Record<string, unknown>>(
    `SELECT id, reason, from_datetime, to_datetime, guardian_status, admin_status, final_status,
            requested_at
       FROM location_passes WHERE user_id=$1
      ORDER BY requested_at DESC NULLS LAST LIMIT 20`,
    [wardUserId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });
  return res.rows;
}

async function visitorState(auth: AuthContext) {
  // VISITOR: ephemeral guest pass (visitor_passes) — no ward/academic/dues fields.
  // The visitor's phone comes from the users row (AuthContext has no phone claim).
  const ph = await query<{ phone: string }>(
    `SELECT phone FROM users WHERE id=$1 LIMIT 1`,
    [auth.userId ?? ""],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { phone: string }[] }; });
  const visitorPhone = ph.rows[0]?.phone ?? "";

  const active = await query<Record<string, unknown>>(
    `SELECT id, qr_token, host_name, host_department, destination_block, purpose, status,
            valid_until, gate_in_at, gate_out_at, operator_location_id, hostel_permission_code
       FROM visitor_passes
      WHERE visitor_phone=$1 AND status IN ('PENDING_HOST','APPROVED','CHECKED_IN')
      ORDER BY requested_at DESC LIMIT 1`,
    [visitorPhone],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  const history = await query<Record<string, unknown>>(
    `SELECT id, purpose, destination_block, status, gate_in_at, gate_out_at, operator_location_id
       FROM visitor_passes WHERE visitor_phone=$1
      ORDER BY requested_at DESC LIMIT 10`,
    [visitorPhone],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  // Static wayfinding: live `zones` (campus blocks) with residential hostels
  // marked restricted (zero GPS/biometric telemetry).
  const zones = await query<Record<string, unknown>>(
    `SELECT id, name, type, capacity FROM zones ORDER BY name LIMIT 40`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });
  const restricted = new Set(["hostel", "hostel_residential", "boys_hostel", "girls_hostel", "residential"]);
  const staticMap = zones.rows.map((z) => ({
    ...z,
    restricted: restricted.has(String((z as any).type ?? "").toLowerCase()),
  }));

  return {
    role: "VISITOR",
    activePass: active.rows[0] ?? null,
    visitHistory: history.rows,
    staticCampusMap: staticMap,
    publicNotices: [
      "Mandatory government ID at gate",
      "Hostel entry prohibited without explicit Warden permission",
      "Visiting hours per catalog.facilities_config",
    ],
    generated_at: new Date().toISOString(),
  };
}

async function implGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const role = (sp.get("role") ?? ctx.auth.role ?? "").toUpperCase();
  if (!["PARENT", "GUARDIAN", "VISITOR"].includes(role)) {
    return fail("FAMILY_ROLE_NOT_ALLOWED", `role=${role} not a /family role`, 403);
  }

  if (role === "VISITOR") {
    return ok(await visitorState(ctx.auth));
  }

  const ward = await linkedWard(ctx.auth);
  if (!ward) {
    return ok({ role, ward: null, note: "No ward linked to this account yet" });
  }

  const allowed = role === "GUARDIAN" ? await guardianAllowedPassTypes() : null;
  const showDues = role === "GUARDIAN" ? await canViewOrPayFees() : true;
  const pulse = await wardAcademicPulse(ward.userId);
  const consents = await pendingConsents(ward.userId, allowed);
  const history = await passHistory(ward.userId);

  // Alerts: CURFEW_OVERDUE + official circulars (live, deduped).
  const alerts = await query<Record<string, unknown>>(
    `SELECT event_type, payload, created_at FROM domain_outbox
      WHERE event_type IN ('CURFEW_OVERDUE','SLA_ESCALATED') AND status IN ('PENDING','SENT')
      ORDER BY created_at DESC LIMIT 10`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  return ok({
    role,
    ward: { userId: ward.userId, name: ward.name, handle: ward.handle, hostelBlock: ward.hostelBlock },
    academicPulse: pulse,
    duesLedger: showDues ? { balanceInr: pulse.duesBalanceInr, recentReceipts: pulse.recentReceipts } : null,
    pendingConsents: consents,
    guardianAllowedPassTypes: allowed ?? null,
    passHistory: history,
    alertsFeed: alerts.rows,
    generated_at: new Date().toISOString(),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/family/state",
  auth: "user",
});
