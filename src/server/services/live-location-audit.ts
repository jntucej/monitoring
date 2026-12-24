// src/server/services/live-location-audit.ts
//
// Hard-rules audit + abuse-detection for the live-location feature.
//
// Every use of this feature is logged to audit_logs so an admin/sysadmin can
// reconstruct WHO looked at WHOSE live location, WHEN, and WHAT they did with
// it (view / share-link / connect-telegram / bot-push / abuse-alert). This is
// the "we have to know if someone uses that feature and shares it for their
// things" control: the trail is immutable (audit_logs UPDATE/DELETE is
// trigger-blocked) and the anomaly detector below flags patterns that suggest
// misuse — mass viewing, cross-scope snooping, or repeated bot-push to
// unverified recipients.
//
// All writes go through auditWrite (fire-safe: a failed audit write logs but
// does not break the caller).

import { auditWrite } from "@/server/services/audit/write";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/roles";

/**
 * Normalise a value the caller passes for `AuthContext` into the minimal
 * shape every audit function needs. `AuthContext` carries `role` and
 * `userId` but not a display `name`, so we pull the name from the DB.
 */
async function callerName(auth: AuthContext): Promise<string | null> {
  try {
    const { rows } = await query<{ name: string | null }>(
      `SELECT name FROM public.users WHERE id = $1::uuid LIMIT 1`,
      [auth.userId]
    );
    return rows[0]?.name ?? null;
  } catch {
    return null;
  }
}

/** Log that an authenticated caller viewed the live-location panel. */
export async function auditLiveLocationViewed(auth: AuthContext): Promise<void> {
  const name = await callerName(auth);
  await auditWrite({
    action: "LIVE_LOCATION_VIEWED",
    userId: auth.userId,
    userName: name,
    role: auth.role as Role,
    details: {
      scopeHint: auth.role,
      at: new Date().toISOString(),
    },
  });
}

/** Log a share-link mint. `recipient` is null when self-shared. */
export async function auditLiveLocationShared(
  auth: AuthContext,
  input: { scope: string; ttlMinutes: number; recipientUserId: string | null }
): Promise<void> {
  await auditWrite({
    action: "LIVE_LOCATION_SHARED",
    userId: auth.userId,
<<<<<<< Updated upstream
    userName: null,
    role: auth.role,
    details: {
      scope: input.scope,
      ttlMinutes: input.ttlMinutes,
      recipientUserId: input.recipientUserId,
      at: new Date().toISOString(),
    },
  });
}

/** Log a Telegram connect/verification-initiated action. */
export async function auditLiveLocationConnect(
  auth: AuthContext,
  input: { userUniqueId: string; ok: boolean; code?: string }
): Promise<void> {
  await auditWrite({
    action: "LIVE_LOCATION_CONNECT",
    userId: auth.userId,
    userName: null,
    role: auth.role,
    details: {
      targetRoll: input.userUniqueId,
      ok: input.ok,
      at: new Date().toISOString(),
    },
  });
}

/** Log a bot-push of a live-location link to a recipient chat. */
export async function auditLiveLocationTgPush(
  auth: AuthContext,
  input: {
    recipientUserId: string | null;
    recipientChatId: number | string | null;
    ok: boolean;
    code: string;
  }
): Promise<void> {
  await auditWrite({
    action: "LIVE_LOCATION_TG_PUSH",
    userId: auth.userId,
    userName: null,
    role: auth.role,
    details: {
      recipientUserId: input.recipientUserId,
      recipientChatId: input.recipientChatId,
      ok: input.ok,
      code: input.code,
      at: new Date().toISOString(),
    },
  });
}

/**
 * Abuse detector. Flags suspicious live-location usage and writes an
 * abuse alert to audit_logs + raises a security_incidents row for the
 * security desk. Returns the list of newly-flagged users.
 *
 * Heuristics (tunable thresholds):
 *   - VIEW_FLOOD:  a single user viewed > N distinct people's location
 *     in the window (mass snooping beyond their normal scope).
 *   - TG_PUSH_UNVERIFIED: repeated bot-push attempts that failed with
 *     RECIPIENT_NOT_VERIFIED (trying to push to unverified / guessed ids).
 *   - CROSS_SCOPE_SHARE: a dept-scoped user shared a campus-wide scope.
 */
export async function detectLiveLocationAbuse(): Promise<{
  flagged: Array<{ userId: string; reason: string }>;
}> {
  const flagged: Array<{ userId: string; reason: string }> = [];

  // 1. VIEW_FLOOD — distinct target users a sharer viewed in the last hour.
  const { rows: viewRows } = await query<{
    user_id: string;
    distinct_targets: number;
  }>(
    `SELECT user_id, COUNT(DISTINCT details->>'targetUserId') AS distinct_targets
       FROM public.audit_logs
      WHERE action = 'LIVE_LOCATION_VIEWED'
        AND timestamp > now() - interval '1 hour'
      GROUP BY user_id
      HAVING COUNT(DISTINCT details->>'targetUserId') > 20
      ORDER BY distinct_targets DESC
      LIMIT 50`,
    []
  );
  for (const r of viewRows) {
    flagged.push({ userId: r.user_id, reason: `VIEW_FLOOD: ${r.distinct_targets} distinct targets in 1h` });
    await raiseAbuseAlert({
      userId: r.user_id,
      reason: `VIEW_FLOOD: ${r.distinct_targets} distinct targets in 1h`,
      kind: "VIEW_FLOOD",
    });
  }

  // 2. TG_PUSH_UNVERIFIED — >3 failed unverified pushes from one caller/1h.
  const { rows: pushRows } = await query<{
    user_id: string;
    fails: number;
  }>(
    `SELECT user_id, COUNT(*)::int AS fails
       FROM public.audit_logs
      WHERE action = 'LIVE_LOCATION_TG_PUSH'
        AND timestamp > now() - interval '1 hour'
        AND details->>'code' = 'RECIPIENT_NOT_VERIFIED'
      GROUP BY user_id
      HAVING COUNT(*) > 3
      ORDER BY fails DESC
      LIMIT 50`,
    []
  );
  for (const r of pushRows) {
    flagged.push({ userId: r.user_id, reason: `TG_PUSH_UNVERIFIED: ${r.fails} unverified pushes in 1h` });
    await raiseAbuseAlert({
      userId: r.user_id,
      reason: `TG_PUSH_UNVERIFIED: ${r.fails} unverified pushes in 1h`,
||||||| Stash base
=======
    userName: auth.name ?? null,
    role: auth.role,
    details: {
      scope: input.scope,
      ttlMinutes: input.ttlMinutes,
      recipientUserId: input.recipientUserId,
      at: new Date().toISOString(),
    },
  });
}

/** Log a Telegram connect/verification-initiated action. */
export async function auditLiveLocationConnect(
  auth: AuthContext,
  input: { userUniqueId: string; ok: boolean; code?: string }
): Promise<void> {
  await auditWrite({
    action: "LIVE_LOCATION_CONNECT",
    userId: auth.userId,
    userName: auth.name ?? null,
    role: auth.role,
    details: {
      targetRoll: input.userUniqueId,
      ok: input.ok,
      at: new Date().toISOString(),
    },
  });
}

/** Log a bot-push of a live-location link to a recipient chat. */
export async function auditLiveLocationTgPush(
  auth: AuthContext,
  input: {
    recipientUserId: string | null;
    recipientChatId: number | string | null;
    ok: boolean;
    code: string;
  }
): Promise<void> {
  await auditWrite({
    action: "LIVE_LOCATION_TG_PUSH",
    userId: auth.userId,
    userName: auth.name ?? null,
    role: auth.role,
    details: {
      recipientUserId: input.recipientUserId,
      recipientChatId: input.recipientChatId,
      ok: input.ok,
      code: input.code,
      at: new Date().toISOString(),
    },
  });
}

/**
 * Abuse detector. Flags suspicious live-location usage and writes an
 * abuse alert to audit_logs + raises a security_incidents row for the
 * security desk. Returns the list of newly-flagged users.
 *
 * Heuristics (tunable thresholds):
 *   - VIEW_FLOOD:  a single user viewed > N distinct people's location
 *     in the window (mass snooping beyond their normal scope).
 *   - TG_PUSH_UNVERIFIED: repeated bot-push attempts that failed with
 *     RECIPIENT_NOT_VERIFIED (trying to push to unverified / guessed ids).
 *   - CROSS_SCOPE_SHARE: a dept-scoped user shared a campus-wide scope.
 */
export async function detectLiveLocationAbuse(): Promise<{
  flagged: Array<{ userId: string; reason: string }>;
}> {
  const flagged: Array<{ userId: string; reason: string }> = [];

  // 1. VIEW_FLOOD — distinct target users a sharer viewed in the last hour.
  const { rows: viewRows } = await query<{
    user_id: string;
    distinct_targets: number;
  }>(
    `SELECT user_id, COUNT(DISTINCT details->>'targetUserId') AS distinct_targets
       FROM public.audit_logs
      WHERE action = 'LIVE_LOCATION_VIEWED'
        AND timestamp > now() - interval '1 hour'
      GROUP BY user_id
      HAVING COUNT(DISTINCT details->>'targetUserId') > 20
      ORDER BY distinct_targets DESC
      LIMIT 50`,
    []
  );
  for (const r of viewRows) {
    flagged.push({ userId: r.user_id, reason: `VIEW_FLOOD: ${r.distinct_targets} distinct targets in 1h` });
    await raiseAbuseAlert({
      userId: r.user_id,
      reason: r.reason,
      kind: "VIEW_FLOOD",
    });
  }

  // 2. TG_PUSH_UNVERIFIED — >3 failed unverified pushes from one caller/1h.
  const { rows: pushRows } = await query<{
    user_id: string;
    fails: number;
  }>(
    `SELECT user_id, COUNT(*)::int AS fails
       FROM public.audit_logs
      WHERE action = 'LIVE_LOCATION_TG_PUSH'
        AND timestamp > now() - interval '1 hour'
        AND details->>'code' = 'RECIPIENT_NOT_VERIFIED'
      GROUP BY user_id
      HAVING COUNT(*) > 3
      ORDER BY fails DESC
      LIMIT 50`,
    []
  );
  for (const r of pushRows) {
    flagged.push({ userId: r.user_id, reason: `TG_PUSH_UNVERIFIED: ${r.fails} unverified pushes in 1h` });
    await raiseAbuseAlert({
      userId: r.user_id,
      reason: r.reason,
>>>>>>> Stashed changes
      kind: "TG_PUSH_UNVERIFIED",
    });
  }

  // 3. CROSS_SCOPE_SHARE — a dept-scoped role shared a campus scope.
  const { rows: shareRows } = await query<{
    user_id: string;
  }>(
    `SELECT DISTINCT al.user_id
       FROM public.audit_logs al
      WHERE al.action = 'LIVE_LOCATION_SHARED'
        AND al.timestamp > now() - interval '1 day'
        AND al.details->>'scope' = 'campus'
        AND NOT EXISTS (
          SELECT 1 FROM public.users u
          WHERE u.id = al.user_id
            AND u.role IN ('admin','sysadmin','principal','vice_principal','dean','supervisor')
        )`,
    []
  );
  for (const r of shareRows) {
    const reason = "CROSS_SCOPE_SHARE: campus-wide share by non-privileged role";
    flagged.push({ userId: r.user_id, reason });
    await raiseAbuseAlert({ userId: r.user_id, reason, kind: "CROSS_SCOPE_SHARE" });
  }

  return { flagged };
}

async function raiseAbuseAlert(input: {
  userId: string;
  reason: string;
  kind: string;
}): Promise<void> {
  // 1. Audit row (immutable trail).
  await auditWrite({
    action: "LIVE_LOCATION_ABUSE_ALERT",
    userId: input.userId,
    details: {
      kind: input.kind,
      reason: input.reason,
      detectedAt: new Date().toISOString(),
    },
  });

  // 2. security_incidents row for the security desk (deduped per user+kind+day).
  const dedupeKey = `live-location:${input.kind}:${input.userId}:${new Date().toISOString().slice(0, 10)}`;
  try {
    await query(
      `INSERT INTO public.security_incidents
         (id, tenant_id, detected_by, severity, status, title, summary,
          source_entity, source_ref, dedupe_key, evidence,
          first_seen_at, last_seen_at, occurrence_count, created_at, updated_at)
       VALUES (gen_random_uuid(),
         COALESCE((SELECT tenant_id FROM public.security_incidents LIMIT 1), 'campus'),
         'system', 'medium', 'open',
         'Live-location abuse: ' || $3,
         $2,
         'live_location',
         $4::uuid,
         $1,
         to_jsonb(ROW($1, $2, $3)),
         now(), now(), 1, now(), now())
       ON CONFLICT (dedupe_key) DO UPDATE
         SET last_seen_at = now(),
             occurrence_count = public.security_incidents.occurrence_count + 1`,
      [dedupeKey, input.reason, input.kind, input.userId]
    );
  } catch {
    // security_incidents may have different constraints on some installs;
    // the audit row above is the source of truth, so a failed incident
    // insert is non-fatal.
  }
}
