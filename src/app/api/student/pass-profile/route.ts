// /api/student/pass-profile
// GET — gate-pass rework: persona-scoped gate state for the student's own
// gate experience (day-scholar = in/out history only; hosteller = ticket
// with auto-filled from/to/address + warden confirmation state).
//
// Returns:
//   persona: "day_scholar" | "hosteller"
//   roll, name
//   guardian: { address, city, pincode, mobile, email, fatherName }  (auto-fill source)
//   warden: { name, role } | null   (the confirming warden for this student)
//   activeTickets: [{ ticketNumber, type, from, to, stage, status, wardenConfirmedAt }]
//   gateHistory: [{ direction, reason, at, gate, operator, curfewViolation }]  (last 30 days)
import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(_req: NextRequest, { auth }: ApiChainContext<unknown, AuthContext>) {
  const { rows: userRows } = await query<{
    unique_id: string | null;
    name: string | null;
  }>(`SELECT unique_id, name FROM public.users WHERE id = $1::uuid LIMIT 1`, [auth.userId]);
  const user = userRows[0];
  if (!user) return fail("STUDENT_NOT_FOUND", "No user profile found", 404);

  // ── Persona + residence evidence ──
  const { rows: sdRows } = await query<{
    current_entry_type: string | null;
    student_type: string | null;
    hostel_block: string | null;
    room_number: string | null;
    warden_id: string | null;
    address: string | null;
    city: string | null;
    pincode: string | null;
    father_name: string | null;
    parent_mobile: string | null;
    parent_email: string | null;
  }>(
    `SELECT current_entry_type, student_type, hostel_block, room_number, warden_id,
            address, city, pincode, father_name, parent_mobile, parent_email
       FROM public.student_details WHERE user_id = $1::uuid LIMIT 1`,
    [auth.userId],
  );
  const sd = sdRows[0];
  const persona: "day_scholar" | "hosteller" =
    sd?.current_entry_type === "hosteller" || (sd?.hostel_block && !sd?.current_entry_type)
      ? "hosteller"
      : "day_scholar";

  // ── Warden (confirmation authority for this student's gate tickets) ──
  let warden: { name: string; role: string } | null = null;
  if (sd?.warden_id) {
    const { rows: wRows } = await query<{ name: string; role: string }>(
      `SELECT name, role FROM public.users WHERE id = $1::uuid LIMIT 1`,
      [sd.warden_id],
    );
    if (wRows[0]) warden = wRows[0];
  }

  // ── Guardian auto-fill (from the student's own profile row — the imported
  //    guardian details surface here so the ticket is pre-populated) ──
  const guardian = {
    address: [sd?.address, sd?.city, sd?.pincode].filter(Boolean).join(" ") || null,
    city: sd?.city ?? null,
    pincode: sd?.pincode ?? null,
    mobile: sd?.parent_mobile ?? null,
    email: sd?.parent_email ?? null,
    fatherName: sd?.father_name ?? null,
  };

  // ── Active/pending tickets for this student (hosteller ticket state) ──
  const { rows: ticketRows } = await query<{
    ticket_number: string;
    workflow_type: string;
    from_date: string | null;
    to_date: string | null;
    status: string;
    current_stage: string;
    description: string | null;
    reason: string | null;
  }>(
    `SELECT ticket_number, workflow_type,
            from_date::text AS from_date, to_date::text AS to_date,
            status, current_stage, description, reason
       FROM public.permissions
      WHERE student_user_id = $1::uuid AND workflow_type = 'hostel'
        AND status IN ('PENDING','APPROVED')
      ORDER BY created_at DESC LIMIT 10`,
    [auth.userId],
  );
  const activeTickets = ticketRows.map((t) => ({
    ticketNumber: t.ticket_number,
    type: t.reason ?? "outpass",
    from: t.from_date,
    to: t.to_date,
    stage: t.current_stage,
    status: t.status,
    description: t.description,
    wardenConfirmedAt: t.status === "APPROVED" ? new Date().toISOString() : null,
  }));

  // ── Gate in/out history (day-scholar's ONLY gate surface) ──
  const { rows: mvRows } = await query<{
    direction: string;
    reason: string | null;
    location_name: string | null;
    timestamp: string;
    operator_name: string | null;
    curfew_violation: boolean;
    category: string | null;
  }>(
    `SELECT direction, reason, location_name, timestamp::text, operator_name,
            curfew_violation, category
       FROM public.movement_logs
      WHERE user_id = $1::uuid
        AND timestamp >= now() - interval '30 days'
      ORDER BY timestamp DESC
      LIMIT 100`,
    [auth.userId],
  );
  const gateHistory = mvRows.map((m) => ({
    direction: m.direction,
    reason: m.reason,
    at: m.timestamp,
    gate: m.location_name,
    operator: m.operator_name,
    curfewViolation: m.curfew_violation,
    category: m.category,
  }));

  return ok({
    persona,
    roll: user.unique_id,
    name: user.name,
    guardian,
    warden,
    activeTickets,
    gateHistory,
  });
}

export const GET = withApiChain(handleGet, {
  route: "/api/student/pass-profile",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student_pass_profile", maxRequests: 60, windowMs: 60_000 },
});
