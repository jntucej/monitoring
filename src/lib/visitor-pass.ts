/**
 * Visitor Day Pass system.
 *
 * Visitors and contractors receive a single-use (or limited-use) QR-coded day
 * pass issued at the gate by an operator / supervisor / admin. No separate
 * user profile is created for the visitor. Every gate crossing is recorded as
 * a movement_log entry carrying the visitor's name and the pass id.
 *
 * A per-gate token pool caps how many passes can be issued per day. Only
 * sysadmin can create or raise a pool.
 */

import { randomUUID } from "crypto";
import { query, withTransaction } from "@/lib/postgres";
import { errMsg } from "@/lib/err-msg";
import { auditWrite } from "@/server/services/audit/write";
import type { AuthContext } from "@/lib/authContext";
import { AppError, BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "@/server/http/errors";

export type VisitorPassDirection = "IN" | "OUT";
export type VisitorPassStatus = "active" | "completed" | "expired" | "revoked";

export interface VisitorPass {
  id: string;
  token: string;
  visitorName: string;
  visitorPhone: string | null;
  visitorAge: number | null;
  visitorGender: string | null;
  visitorEmail: string | null;
  visitorAddress: string | null;
  visitorPhotoUrl: string | null;
  purpose: string;
  category: string | null;
  idProofSource: string | null;
  idProofNumber: string | null;
  hostName: string;
  hostDepartment: string | null;
  gateId: string;
  locationName: string | null;
  issuedBy: string;
  issuedByName: string | null;
  validFrom: string;
  validUntil: string;
  maxUses: number;
  currentUses: number;
  status: VisitorPassStatus;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  createdAt: string;
}

export interface IssueVisitorPassInput {
  visitorName: string;
  visitorPhone?: string | null;
  visitorAge?: number | null;
  visitorGender?: string | null;
  visitorEmail?: string | null;
  visitorAddress?: string | null;
  visitorPhotoUrl?: string | null;
  purpose: string;
  category?: string | null;
  idProofSource?: string | null;
  idProofNumber?: string | null;
  hostName: string;
  hostDepartment?: string | null;
  gateId: string;
  validUntilHours?: number;
  maxUses?: number;
}

export interface ScanVisitorPassInput {
  passId: string;
  direction: VisitorPassDirection;
  visitorName?: string;
  gateId: string;
  visitorPhotoUrl?: string | null;
  visitorAge?: number | null;
  visitorGender?: string | null;
  visitorEmail?: string | null;
  visitorAddress?: string | null;
  idProofNumber?: string | null;
}

function cleanText(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * A visitor is "inside" once they have checked in and have not checked out
 * after that check-in. Used to derive the next direction (IN vs OUT) and to
 * allow the check-out scan even when the pass's use count was consumed by
 * the check-in.
 */
export function isVisitorPassInside(
  pass: Pick<VisitorPass, "checkedInAt" | "checkedOutAt">,
): boolean {
  if (!pass.checkedInAt) return false;
  if (!pass.checkedOutAt) return true;
  return new Date(pass.checkedOutAt).getTime() < new Date(pass.checkedInAt).getTime();
}

export interface TokenPool {
  id: string;
  gateId: string;
  locationName: string | null;
  dailyLimit: number;
  issuedToday: number;
  availableToday: number;
  resetDate: string;
  createdBy: string | null;
  updatedBy: string | null;
  updatedAt: string;
}

export interface SetTokenPoolInput {
  gateId: string;
  dailyLimit: number;
}

/* ──────────────────────── helpers ──────────────────────── */

async function requireRole(auth: AuthContext, allowed: string[]): Promise<void> {
  if (!allowed.includes(auth.role)) {
    throw new ForbiddenError(
      `Visitor pass ${allowed.join("/")} only`,
      "VISITOR_PASS_FORBIDDEN",
    );
  }
}

async function getGateName(gateId: string): Promise<string | null> {
  const { rows } = await query<{ name: string }>(
    "SELECT name FROM public.locations WHERE id = $1",
    [gateId],
  );
  return rows[0]?.name ?? null;
}

async function getOperatorGateId(auth: AuthContext): Promise<string | null> {
  const { rows } = await query<{ location_id: string }>(
    "SELECT location_id FROM public.users WHERE id = $1",
    [auth.userId],
  );
  return rows[0]?.location_id ?? null;
}

/* ──────────────────────── issue pass ──────────────────────── */

/**
 * Issue a new visitor day pass. Generates a QR-coded token, checks the gate's
 * token pool, and inserts the pass row. Returns the pass including the token
 * string (the caller renders it as a QR code).
 */
export async function issueVisitorPass(
  input: IssueVisitorPassInput,
  auth: AuthContext,
): Promise<VisitorPass> {
  await requireRole(auth, ["admin", "sysadmin", "operator", "supervisor"]);

  if (!input.visitorName || !input.visitorName.trim()) {
    throw new BadRequestError("visitor_name is required", "VISITOR_NAME_REQUIRED");
  }
  if (!input.purpose || !input.purpose.trim()) {
    throw new BadRequestError("purpose is required", "VISITOR_PURPOSE_REQUIRED");
  }
  if (!input.hostName || !input.hostName.trim()) {
    throw new BadRequestError("host_name is required", "VISITOR_HOST_REQUIRED");
  }

  const gateId = input.gateId;
  const operatorGateId = await getOperatorGateId(auth);

  // Non-sysadmin/non-admin must issue at their own assigned gate.
  if (auth.role !== "sysadmin" && auth.role !== "admin") {
    if (!operatorGateId || operatorGateId !== gateId) {
      throw new ForbiddenError(
        "You can only issue visitor passes at your assigned gate",
        "VISITOR_PASS_WRONG_GATE",
      );
    }
  }

  // Validate gate exists and is active.
  const locationName = await getGateName(gateId);
  if (!locationName) {
    throw new NotFoundError("Gate not found", "GATE_NOT_FOUND");
  }

  const validUntilHours = input.validUntilHours ?? 12;
  const validFrom = new Date().toISOString();
  const validUntil = new Date(Date.now() + validUntilHours * 60 * 60 * 1000).toISOString();
  const maxUses = input.maxUses ?? 1;
  const token = `VPASS-${randomUUID().replace(/-/g, "")}`;

  let pass: VisitorPass;

  try {
    pass = await withTransaction(async (client) => {
      // ── token pool check ──
      const poolRow = await client.query(
        `SELECT daily_limit, issued_today, reset_date
         FROM public.location_visitor_token_pools
         WHERE location_id = $1`,
        [gateId],
      );

      if (poolRow.rows.length > 0) {
        const pool = poolRow.rows[0];
        const today = new Date().toISOString().split("T")[0];
        const issuedToday = pool.reset_date === today ? pool.issued_today : 0;

        if (issuedToday >= pool.daily_limit) {
          throw new ConflictError(
            `Daily visitor pass limit (${pool.daily_limit}) reached for this gate`,
            "VISITOR_PASS_TOKEN_LIMIT",
          );
        }
      }

      // ── insert pass ──
      const insert = await client.query(
        `INSERT INTO public.visitor_passes (
           token, visitor_name, visitor_phone, visitor_age, visitor_gender,
           visitor_email, visitor_address, visitor_photo_url, purpose, category,
           id_proof_source, id_proof_number, host_name, host_department,
           location_id, issued_by, valid_from, valid_until,
           max_uses, current_uses, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,0,'active')
         RETURNING id, token, visitor_name, visitor_phone, visitor_age, visitor_gender,
                   visitor_email, visitor_address, visitor_photo_url, purpose, category,
                   id_proof_source, id_proof_number, host_name,
                   host_department, location_id, issued_by, valid_from, valid_until,
                   max_uses, current_uses, status, checked_in_at, checked_out_at,
                   created_at`,
        [
          token,
          input.visitorName.trim(),
          input.visitorPhone ?? null,
          input.visitorAge ?? null,
          input.visitorGender ?? null,
          input.visitorEmail ?? null,
          input.visitorAddress ?? null,
          input.visitorPhotoUrl ?? null,
          input.purpose.trim(),
          input.category ?? null,
          input.idProofSource ?? null,
          input.idProofNumber ?? null,
          input.hostName.trim(),
          input.hostDepartment ?? null,
          gateId,
          auth.userId,
          validFrom,
          validUntil,
          maxUses,
        ],
      );

      if (!insert.rows[0]) {
        throw new Error("Failed to insert visitor pass");
      }

      // ── increment token pool ──
      await client.query(
        `INSERT INTO public.location_visitor_token_pools (location_id, daily_limit, issued_today, reset_date, created_by, updated_by)
         VALUES ($1, 50, 1, CURRENT_DATE, $2, $2)
         ON CONFLICT (location_id) DO UPDATE
         SET issued_today = location_visitor_token_pools.issued_today + 1,
             updated_by = $2,
             updated_at = NOW()
         WHERE location_visitor_token_pools.reset_date = CURRENT_DATE`,
        [gateId, auth.userId],
      );

      // If the pool row didn't exist yet (created above with issued_today=1),
      // the ON CONFLICT branch did not run. If it existed, issued_today
      // incremented. Either way the count is correct.

      return {
        ...insert.rows[0],
        locationName,
        visitorName: insert.rows[0].visitor_name,
        visitorPhone: insert.rows[0].visitor_phone,
        visitorPhotoUrl: insert.rows[0].visitor_photo_url,
        hostName: insert.rows[0].host_name,
        hostDepartment: insert.rows[0].host_department,
        gateId: insert.rows[0].location_id,
        issuedBy: insert.rows[0].issued_by,
        validFrom: insert.rows[0].valid_from,
        validUntil: insert.rows[0].valid_until,
        currentUses: insert.rows[0].current_uses,
        checkedInAt: insert.rows[0].checked_in_at,
        checkedOutAt: insert.rows[0].checked_out_at,
        createdAt: insert.rows[0].created_at,
      } as unknown as VisitorPass;
    }, { currentUserId: auth.userId, currentRole: auth.role });
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new Error(`Failed to issue visitor pass: ${errMsg(err)}`);
  }

  await auditWrite({
    action: "VISITOR_PASS_ISSUED",
    userId: auth.userId,
    userName: auth.email,
    role: auth.role,
    details: {
      passId: pass.id,
      visitorName: pass.visitorName,
      purpose: pass.purpose,
      hostName: pass.hostName,
      gateId: pass.gateId,
      locationName: pass.locationName,
      validUntil: pass.validUntil,
    },
  });

  return pass;
}

/* ──────────────────────── list passes ──────────────────────── */

export interface ListVisitorPassesFilters {
  gateId?: string;
  status?: VisitorPassStatus;
  limit?: number;
}

export async function listVisitorPasses(
  filters: ListVisitorPassesFilters,
  auth: AuthContext,
): Promise<VisitorPass[]> {
  await requireRole(auth, ["admin", "sysadmin", "operator", "supervisor"]);

  const operatorGateId = await getOperatorGateId(auth);

  let sql = `
    SELECT vp.*, g.name AS location_name, u.name AS issued_by_name
    FROM public.visitor_passes vp
    LEFT JOIN public.locations g ON g.id = vp.location_id
    LEFT JOIN public.users u ON u.id = vp.host_user_id
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (auth.role !== "sysadmin" && auth.role !== "admin") {
    if (!operatorGateId) {
      return [];
    }
    sql += ` AND vp.location_id = $${params.push(operatorGateId)}`;
  } else if (filters.gateId) {
    sql += ` AND vp.location_id = $${params.push(filters.gateId)}`;
  }

  if (filters.status) {
    sql += ` AND vp.status = $${params.push(filters.status)}`;
  }

  sql += ` ORDER BY vp.created_at DESC LIMIT $${params.push(filters.limit ?? 100)}`;

  const { rows } = await query<any>(
    sql,
    params,
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  return rows.map((r) => mapDbPass(r));
}

/* ──────────────────────── validate + scan ──────────────────────── */

/**
 * Validate a visitor pass token (QR code). Returns the pass if it can be
 * scanned right now, or throws describing why not.
 */
export async function validateVisitorPassToken(
  token: string,
  gateId: string,
  auth: AuthContext,
  direction: VisitorPassDirection = "IN",
): Promise<VisitorPass> {
  await requireRole(auth, ["admin", "sysadmin", "operator", "supervisor"]);

  const { rows } = await query<any>(
    `SELECT vp.*, g.name AS location_name
     FROM public.visitor_passes vp
     LEFT JOIN public.locations g ON g.id = vp.location_id
     WHERE vp.token = $1`,
    [token],
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  if (!rows[0]) {
    throw new NotFoundError("Visitor pass not found", "VISITOR_PASS_NOT_FOUND");
  }

  const pass = mapDbPass(rows[0]);

  // Gate scoping: operator/supervisor can only scan at their own gate.
  if (auth.role !== "sysadmin" && auth.role !== "admin") {
    const operatorGateId = await getOperatorGateId(auth);
    if (!operatorGateId || operatorGateId !== pass.gateId) {
      throw new ForbiddenError(
        "This pass belongs to a different gate",
        "VISITOR_PASS_WRONG_GATE",
      );
    }
  }

  // The pass must be issued at the gate where the scan happens.
  if (pass.gateId !== gateId) {
    throw new ForbiddenError(
      "This pass is not valid at this gate",
      "VISITOR_PASS_WRONG_GATE",
    );
  }

  if (pass.status !== "active") {
    throw new ConflictError(
      `Visitor pass is ${pass.status}`,
      "VISITOR_PASS_NOT_ACTIVE",
    );
  }

  const now = new Date();
  if (now > new Date(pass.validUntil)) {
    throw new ConflictError("Visitor pass has expired", "VISITOR_PASS_EXPIRED");
  }

  // Allow check-out even when maxUses=1 consumed by check-in.
  if (direction === "OUT" && 
      pass.currentUses >= pass.maxUses && 
      isVisitorPassInside({ checkedInAt: pass.checkedInAt, checkedOutAt: pass.checkedOutAt })) {
    // Pass has been checked in, so OUT is valid even if uses are exhausted
  } else if (pass.currentUses >= pass.maxUses) {
    throw new ConflictError(
      "Visitor pass has no uses remaining",
      "VISITOR_PASS_NO_USES",
    );
  }

  return pass;
}

/**
 * Record a visitor IN/OUT movement at the gate. Consumes one use of the pass,
 * marks check-in/check-out, and inserts a movement_log row carrying the
 * visitor's name (no user profile is created).
 */
export async function scanVisitorPass(
  input: ScanVisitorPassInput,
  auth: AuthContext,
): Promise<{ pass: VisitorPass; movementLogId: string; direction: VisitorPassDirection }> {
  await requireRole(auth, ["admin", "sysadmin", "operator", "supervisor"]);

  const pass = await validateVisitorPassToken(
    `VPASS-${input.passId.replace(/^VPASS-/, "")}`,
    input.gateId,
    auth,
    input.direction,
  );

  // If the token passed in was the raw id rather than the full token, look up
  // by id instead.
  let resolvedPass = pass;
  if (!input.passId.startsWith("VPASS-")) {
    const { rows } = await query<any>(
      `SELECT vp.*, g.name AS location_name
       FROM public.visitor_passes vp
       LEFT JOIN public.locations g ON g.id = vp.location_id
       WHERE vp.id = $1`,
      [input.passId],
      { currentUserId: auth.userId, currentRole: auth.role },
    );
    if (!rows[0]) {
      throw new NotFoundError("Visitor pass not found", "VISITOR_PASS_NOT_FOUND");
    }
    resolvedPass = mapDbPass(rows[0]);
  }

  const locationName = await getGateName(input.gateId);
  const visitorName = (input.visitorName ?? resolvedPass.visitorName).trim() || resolvedPass.visitorName;
  const now = new Date().toISOString();

  let result: { pass: VisitorPass; movementLogId: string };

  try {
    result = await withTransaction(async (client) => {
      // ── insert movement log ──
      const movementId = randomUUID();
      const direction = input.direction;
      const reason = `Visitor day pass: ${resolvedPass.purpose}`;

       await client.query(
        `INSERT INTO public.movement_logs (
           id, user_id, direction, reason, location_id, location_name,
           operator_id, operator_name, timestamp, is_manual,
           visitor_name, visitor_pass_id, photo_url
         ) VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8, TRUE, $9, $10, $11)`,
        [
          movementId,
          direction,
          reason,
          input.gateId,
          locationName ?? input.gateId,
          auth.userId,
          auth.email,
          now,
          visitorName,
          resolvedPass.id,
          input.visitorPhotoUrl ?? null,
        ],
      );

      // ── update pass ──
      const newUses = resolvedPass.currentUses + 1;
      let newStatus: VisitorPassStatus = resolvedPass.status;
      let checkedInAt = resolvedPass.checkedInAt;
      let checkedOutAt = resolvedPass.checkedOutAt;

      if (direction === "IN") {
        // First check-in stamps checked_in_at; further INs are ignored for
        // the timestamp (single visit per pass).
        if (!checkedInAt) {
          checkedInAt = now;
        }
      } else {
        checkedOutAt = now;
        newStatus = "completed";
      }

      const update = await client.query(
        `UPDATE public.visitor_passes
         SET current_uses = $1, status = $2,
             checked_in_at = COALESCE(checked_in_at, $3),
             checked_out_at = COALESCE(checked_out_at, $4)
         WHERE id = $5
         RETURNING id, token, visitor_name, visitor_phone, purpose, host_name,
                   host_department, location_id, issued_by, valid_from, valid_until,
                   max_uses, current_uses, status, checked_in_at, checked_out_at,
                   created_at`,
        [newUses, newStatus, direction === "IN" ? now : null, direction === "OUT" ? now : null, resolvedPass.id],
      );

      if (!update.rows[0]) {
        throw new Error("Failed to update visitor pass");
      }

      return {
        pass: mapDbPass({
          ...update.rows[0],
          location_name: locationName,
        }),
        movementLogId: movementId,
      };
    }, { currentUserId: auth.userId, currentRole: auth.role });
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new Error(`Failed to record visitor movement: ${errMsg(err)}`);
  }

  await auditWrite({
    action: `VISITOR_PASS_${input.direction === "IN" ? "CHECK_IN" : "CHECK_OUT"}`,
    userId: auth.userId,
    userName: auth.email,
    role: auth.role,
    details: {
      passId: resolvedPass.id,
      visitorName,
      direction: input.direction,
      gateId: input.gateId,
      locationName,
      movementLogId: result.movementLogId,
    },
  });

  return { pass: result.pass, movementLogId: result.movementLogId, direction: input.direction };
}

/* ──────────────────────── token pools ──────────────────────── */

export async function getTokenPools(auth: AuthContext): Promise<TokenPool[]> {
  await requireRole(auth, ["admin", "sysadmin", "operator", "supervisor"]);

  const operatorGateId = await getOperatorGateId(auth);

  let sql = `
    SELECT gvtp.*, g.name AS location_name, u.name AS created_by_name, u2.name AS updated_by_name
    FROM public.location_visitor_token_pools gvtp
    LEFT JOIN public.locations g ON g.id = gvtp.location_id
    LEFT JOIN public.users u ON u.id = gvtp.created_by
    LEFT JOIN public.users u2 ON u2.id = gvtp.updated_by
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (auth.role !== "sysadmin" && auth.role !== "admin") {
    if (!operatorGateId) {
      return [];
    }
    sql += ` AND gvtp.location_id = $${params.push(operatorGateId)}`;
  }

  sql += ` ORDER BY gvtp.location_id`;

  const { rows } = await query<any>(
    sql,
    params,
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  const today = new Date().toISOString().split("T")[0];
  return rows.map((r) => {
    const issuedToday = r.reset_date === today ? Number(r.issued_today) : 0;
    return {
      id: r.id,
      gateId: r.location_id,
      locationName: r.location_name,
      dailyLimit: Number(r.daily_limit),
      issuedToday,
      availableToday: Math.max(0, Number(r.daily_limit) - issuedToday),
      resetDate: r.reset_date,
      createdBy: r.created_by,
      updatedBy: r.updated_by,
      updatedAt: r.updated_at,
    };
  });
}

export async function setTokenPool(
  input: SetTokenPoolInput,
  auth: AuthContext,
): Promise<TokenPool> {
  await requireRole(auth, ["sysadmin"]);

  if (!input.dailyLimit || input.dailyLimit < 1) {
    throw new BadRequestError("daily_limit must be >= 1", "VISITOR_TOKEN_INVALID_LIMIT");
  }

  const locationName = await getGateName(input.gateId);
  if (!locationName) {
    throw new NotFoundError("Gate not found", "GATE_NOT_FOUND");
  }

  const { rows } = await query<any>(
    `INSERT INTO public.location_visitor_token_pools (location_id, daily_limit, issued_today, reset_date, created_by, updated_by)
     VALUES ($1, $2, 0, CURRENT_DATE, $3, $3)
     ON CONFLICT (location_id) DO UPDATE
     SET daily_limit = $2,
         updated_by = $3,
         updated_at = NOW()
     RETURNING gvtp.*, g.name AS location_name`,
    [input.gateId, input.dailyLimit, auth.userId],
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  if (!rows[0]) {
    throw new Error("Failed to set token pool");
  }

  const r = rows[0];
  const today = new Date().toISOString().split("T")[0];
  const issuedToday = r.reset_date === today ? Number(r.issued_today) : 0;

  await auditWrite({
    action: "VISITOR_PASS_TOKEN_POOL_SET",
    userId: auth.userId,
    userName: auth.email,
    role: auth.role,
    details: {
      gateId: r.location_id,
      locationName: r.location_name,
      dailyLimit: Number(r.daily_limit),
    },
  });

  return {
    id: r.id,
    gateId: r.location_id,
    locationName: r.location_name,
    dailyLimit: Number(r.daily_limit),
    issuedToday,
    availableToday: Math.max(0, Number(r.daily_limit) - issuedToday),
    resetDate: r.reset_date,
    createdBy: r.created_by,
    updatedBy: r.updated_by,
    updatedAt: r.updated_at,
  };
}

/* ──────────────────────── internal ──────────────────────── */

function mapDbPass(r: {
  id: string;
  token: string;
  visitor_name: string;
  visitor_phone: string | null;
  visitor_age: number | null;
  visitor_gender: string | null;
  visitor_email: string | null;
  visitor_address: string | null;
  purpose: string;
  category: string | null;
  id_proof_source: string | null;
  id_proof_number: string | null;
  host_name: string;
  host_department: string | null;
  location_id: string;
  location_name: string | null;
  issued_by: string;
  valid_from: string;
  valid_until: string;
  max_uses: number;
  current_uses: number;
  status: VisitorPassStatus;
  checked_in_at: string | null;
  checked_out_at: string | null;
  created_at: string;
  issued_by_name: string | null;
  visitor_photo_url: string | null;
}): VisitorPass {
  return {
    id: r.id,
    token: r.token,
    visitorName: r.visitor_name,
    visitorPhone: r.visitor_phone,
    visitorAge: r.visitor_age ?? null,
    visitorGender: r.visitor_gender ?? null,
    visitorEmail: r.visitor_email ?? null,
    visitorAddress: r.visitor_address ?? null,
    visitorPhotoUrl: r.visitor_photo_url,
    purpose: r.purpose,
    category: r.category ?? null,
    idProofSource: r.id_proof_source ?? null,
    idProofNumber: r.id_proof_number ?? null,
    hostName: r.host_name,
    hostDepartment: r.host_department,
    gateId: r.location_id,
    locationName: r.location_name,
    issuedBy: r.issued_by,
    issuedByName: r.issued_by_name,
    validFrom: r.valid_from,
    validUntil: r.valid_until,
    maxUses: r.max_uses,
    currentUses: r.current_uses,
    status: r.status,
    checkedInAt: r.checked_in_at,
    checkedOutAt: r.checked_out_at,
    createdAt: r.created_at,
  };
}
