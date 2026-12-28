import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { getDailySecret, verifyQr } from "@/lib/mess/totp";
import { verifyAndRedeem } from "@/lib/mess/scan";
import { isMessEligible } from "@/app/api/mess/_helpers";

/**
 * POST /api/gate/scan/mess
 *
 * The main-gate mess scanner. It accepts ONLY a `MESS|...` rotating token
 * (the encrypted/HMAC-signed QR shown by the student), keeping the token
 * types separate from the gate identity QR and the static roll QR.
 *
 * Verification is read-only by default (the gate desk does not own a mess
 * counter). When `counter_id` is supplied, the scan is also redeemed through
 * the same atomic counter-guarded path as /api/mess/serve.
 *
 * Active-account guard: the scanned student must be `status = 'ACTIVE'`
 * (and not soft-deleted) at the moment of the scan — a deactivated student's
 * previously issued token stops working immediately.
 */
async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = await req.json().catch(() => null);
  const qr = String(body?.qr ?? "").trim();
  const roll = String(body?.roll ?? "").trim();

  // Accept either a MESS|… QR token or a manual roll number entry.
  if (!qr && !roll) return fail("MISSING_QR", "qr or roll is required", 400);

  // ────────────────────────────────────────────────────────────────────────
  // 2️⃣  Manual roll number entry (worker forgot/lost their QR)
  // ────────────────────────────────────────────────────────────────────────
  if (roll) {
    const studentRes = await query<{
      id: string;
      name: string;
      unique_id: string;
      status: string;
      student_type: string | null;
      hostel_block: string | null;
      current_entry_type: string | null;
      has_details: boolean;
    }>(
      `SELECT u.id, u.name, u.unique_id, u.status,
              sd.student_type, sd.hostel_block, sd.current_entry_type,
              (sd.user_id IS NOT NULL) AS has_details
         FROM public.users u
         LEFT JOIN public.student_details sd ON sd.user_id::text = u.id::text
        WHERE UPPER(u.unique_id) = UPPER($1)
          AND u.deleted_at IS NULL
        LIMIT 1`,
      [roll],
    );
    const student = studentRes.rows[0];
    if (!student) return fail("STUDENT_NOT_FOUND", "Student not found", 404);
    if (String(student.status).toUpperCase() !== "ACTIVE") {
      return fail("ACCOUNT_INACTIVE", "Student account is not active", 403);
    }
    if (
      student.has_details &&
      !isMessEligible(
        student.student_type,
        student.hostel_block,
        student.current_entry_type,
      )
    ) {
      return fail("NOT_ELIGIBLE", "Student is not mess-eligible", 403);
    }
    return ok({
      entry_mode: "manual",
      student: {
        id: student.id,
        name: student.name,
        roll: student.unique_id,
      },
      meal_date: null,
      session: null,
    });
  }

  // ────────────────────────────────────────────────────────────────────────
  // 3️⃣  Normal MESS|… QR path
  // ────────────────────────────────────────────────────────────────────────
  if (!qr.startsWith("MESS|")) {
    return fail("WRONG_TOKEN_TYPE", "This scanner accepts mess tokens only", 400);
  }

  const parts = qr.split("|");
  if (parts.length !== 6) return fail("INVALID_QR", "Malformed mess token", 400);

  const [, studentId, sessionId, counterStr] = parts;
  const counter = Number(counterStr);
  if (!studentId || !sessionId || !Number.isInteger(counter) || counter < 1) {
    return fail("INVALID_QR", "Malformed mess token", 400);
  }

  // One round-trip each: session + student are independent.
  const [sessionRes, studentRes] = await Promise.all([
    query<{
      id: string;
      meal_date: string;
      meal_type: string;
      window_opens_at: string;
      window_closes_at: string;
      is_active: boolean;
    }>(
      `SELECT id, meal_date::text, meal_type, window_opens_at, window_closes_at, is_active
         FROM public.mess_days
        WHERE id = $1::uuid
        LIMIT 1`,
      [sessionId],
    ),
    query<{
      id: string;
      name: string;
      unique_id: string;
      status: string;
      student_type: string | null;
      hostel_block: string | null;
      current_entry_type: string | null;
      has_details: boolean;
    }>(
      // student_details is joined here (instead of a second helper round-trip)
      // because eligibility is decided in the same pass as the active check.
      `SELECT u.id, u.name, u.unique_id, u.status,
              sd.student_type, sd.hostel_block, sd.current_entry_type,
              (sd.user_id IS NOT NULL) AS has_details
         FROM public.users u
         LEFT JOIN public.student_details sd ON sd.user_id::text = u.id::text
        WHERE u.id = $1::uuid
          AND u.deleted_at IS NULL
        LIMIT 1`,
      [studentId],
    ),
  ]);

  const session = sessionRes.rows[0];
  if (!session) return fail("SESSION_NOT_FOUND", "Meal session not found", 404);
  if (!session.is_active) return fail("SESSION_INACTIVE", "Meal session is not active", 409);

  const now = Date.now();
  const opensMs = new Date(session.window_opens_at).getTime();
  const closesMs = new Date(session.window_closes_at).getTime();
  if (now < opensMs || now > closesMs) {
    return fail("OUTSIDE_WINDOW", "Outside the meal serving window", 409);
  }

  const student = studentRes.rows[0];
  if (!student) return fail("STUDENT_NOT_FOUND", "Student not found", 404);
  if (String(student.status).toUpperCase() !== "ACTIVE") {
    return fail("ACCOUNT_INACTIVE", "Student account is not active", 403);
  }

  // Same eligibility rule as /api/mess/serve: hostellers only. Accounts with
  // no student_details row (staff/admin self-tokens) are not judged by the
  // hosteller rule — matching the serve path exactly.
  if (
    student.has_details &&
    !isMessEligible(
      student.student_type,
      student.hostel_block,
      student.current_entry_type,
    )
  ) {
    return fail("NOT_ELIGIBLE", "Student is not mess-eligible", 403);
  }

  const secret = await getDailySecret(studentId, session.meal_date);
  if (!secret) {
    return fail("NOT_REGISTERED", "Student has no mess token for today", 404);
  }

  const verified = verifyQr(qr, sessionId, opensMs, secret, now);
  if (!verified.ok) {
    return fail("INVALID_QR", `Mess token verification failed (${verified.reason})`, 400);
  }

  // Optional redemption (counter-bound scanners only).
  const counterId = String(body?.counter_id ?? "").trim();
  if (counterId) {
    // A redemption is attributed to a physical device. Refuse rather than log
    // a placeholder when this caller has no gate assignment.
    if (!auth.gateId) {
      return fail(
        "NO_DEVICE",
        "This scanner has no gate assignment; it cannot redeem meals",
        409,
      );
    }
    const result = await verifyAndRedeem({
      qr,
      session_id: sessionId,
      counter_id: counterId,
      operator_id: auth.userId,
      device_id: auth.gateId,
      nowMs: now,
    });
    return ok({
      ...result,
      student: { id: student.id, name: student.name, roll: student.unique_id },
      session: { id: session.id, meal_type: session.meal_type, meal_date: session.meal_date },
    });
  }

  // Verify-only: report whether this TOTP step was already redeemed.
  const { rows: stateRows } = await query<{ last_counter: number }>(
    `SELECT last_counter
       FROM public.mess_totp_state
      WHERE student_id = $1::uuid AND session_id = $2::uuid
      LIMIT 1`,
    [studentId, sessionId],
  );
  const alreadyScanned = (stateRows[0]?.last_counter ?? 0) >= counter;

  return ok({
    valid: true,
    already_scanned: alreadyScanned,
    counter,
    student: { id: student.id, name: student.name, roll: student.unique_id },
    session: { id: session.id, meal_type: session.meal_type, meal_date: session.meal_date },
  });
}

export const POST = withMutationGuard(handlePost, {
  requiredRole: ["operator", "mess_incharge", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "gate_mess_scan", maxRequests: 300 },
});
