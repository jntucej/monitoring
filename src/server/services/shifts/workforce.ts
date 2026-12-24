import { query } from "@/lib/postgres";
import type { Role } from "@/lib/roles";

/**
 * Shared workforce & shift domain for the Supervisor Operations Command
 * Centre. Every value here is derived from real rows — no synthesized
 * statistics.
 */

/** Roles eligible to hold guard/security posts (from the role registry). */
export const DUTY_ELIGIBLE_ROLES = [
  "operator",
  "supervisor",
  "worker",
  "staff",
  "caretaker",
  "deputy_warden",
  "hostel_manager",
] as const;

export type DutyEligibleRole = (typeof DUTY_ELIGIBLE_ROLES)[number];

/**
 * A single post with its live occupancy state computed server-side.
 * `elapsedSec` / `remainingSec` are derived from server-recorded timestamps
 * so the UI timer counts down without rewriting the start time.
 */
export interface PostOccupancy {
  postId: string;
  code: string;
  name: string;
  locationName: string | null;
  kind: string;
  minGuards: number;
  maxGuards: number;
  /** Current holder (active duty session or checked-in assignment). */
  holderId: string | null;
  holderName: string | null;
  holderRole: string | null;
  holderPhoto: string | null;
  dutyStartedAt: string | null;
  scheduledEndAt: string | null;
  lastCheckedInAt: string | null;
  lastVerifiedPresenceAt: string | null;
  incomingOperatorId: string | null;
  incomingOperatorName: string | null;
  state:
    | "available"
    | "assigned"
    | "awaiting_arrival"
    | "occupied"
    | "handover_pending"
    | "overdue"
    | "uncovered"
    | "temporarily_unavailable";
  elapsedSec: number | null;
  remainingSec: number | null;
}

export interface WorkforceStats {
  totalPosts: number;
  occupied: number;
  available: number;
  uncovered: number;
  activeOperators: number;
  pendingHandovers: number;
  overdueDuties: number;
  needsAttention: number;
}

interface PostRow {
  id: string;
  code: string;
  name: string;
  kind: string;
  min_guards: number;
  max_guards: number;
  location_id: string | null;
  active: boolean;
}

/**
 * Load the live post-occupancy board. Sources:
 *  - security_posts (institutional duty posts)
 *  - shift_post_assignments (checked_in = current holder; handover_from = chain)
 *  - shift_handover_requests (pending)
 *  - security_guard_locations (last verified presence)
 *  - security_shifts (scheduled end for the active shift)
 * All queries are defensive: a missing table returns an empty set rather
 * than 500-ing the whole board.
 */
export async function loadPostOccupancy(): Promise<{
  posts: PostOccupancy[];
  stats: WorkforceStats;
}> {
  const nowMs = Date.now();
  const [postsRes, holdersRes, handoversRes, presenceRes, shiftRes, activeOpsRes] =
    await Promise.all([
      query<PostRow>(
        `SELECT id, code, name, kind, min_guards, max_guards, location_id, active
           FROM public.security_posts
          WHERE active = TRUE
          ORDER BY code ASC`
      ).catch(() => ({ rows: [] as PostRow[] })),
      query<{
        post_id: string;
        operator_id: string;
        operator_name: string;
        operator_role: string;
        photo_url: string | null;
        checked_in_at: string | null;
        checked_out_at: string | null;
        status: string;
      }>(
        `SELECT spa.post_id,
                u.id::text AS operator_id, u.name AS operator_name, u.role AS operator_role,
                u.photo_url, spa.checked_in_at, spa.checked_out_at, spa.status
           FROM public.shift_post_assignments spa
           JOIN public.users u ON u.id = spa.operator_id
          WHERE spa.status = 'checked_in'
            AND spa.checked_out_at IS NULL`
      ).catch(() => ({ rows: [] as any[] })),
      query<{
        id: string;
        post_id: string;
        to_operator_id: string;
        to_name: string;
        status: string;
      }>(
        `SELECT h.id::text, h.post_id::text, h.to_operator_id::text,
                u2.name AS to_name, h.status
           FROM public.shift_handover_requests h
           LEFT JOIN public.users u2 ON u2.id = h.to_operator_id
          WHERE h.status = 'pending'`
      ).catch(() => ({ rows: [] as any[] })),
      query<{
        user_id: string;
        updated_at: string;
      }>(
        `SELECT user_id::text AS user_id, updated_at::text AS updated_at
           FROM public.security_guard_locations`
      ).catch(() => ({ rows: [] as any[] })),
      query<{
        id: string;
        starts_at: string;
        ends_at: string;
        status: string;
      }>(
        `SELECT id::text, starts_at::text, ends_at::text, status
           FROM public.security_shifts
          WHERE status IN ('active','published')
            AND ends_at > NOW()
          ORDER BY starts_at DESC LIMIT 5`
      ).catch(() => ({ rows: [] as any[] })),
      query<{ n: string }>(
        `SELECT COUNT(*)::text AS n FROM public.users
          WHERE role = ANY($1::text[]) AND status = 'ACTIVE'`,
        [DUTY_ELIGIBLE_ROLES as unknown as string[]]
      ).catch(() => ({ rows: [{ n: "0" }] })),
    ]);

  const holderByPost = new Map<string, (typeof holdersRes.rows)[number]>();
  for (const h of holdersRes.rows) {
    if (!holderByPost.has(h.post_id)) holderByPost.set(h.post_id, h);
  }
  const incomingByPost = new Map<string, (typeof handoversRes.rows)[number]>();
  for (const h of handoversRes.rows) {
    if (!incomingByPost.has(h.post_id)) incomingByPost.set(h.post_id, h);
  }
  const presenceByOperator = new Map<string, (typeof presenceRes.rows)[number]>();
  for (const p of presenceRes.rows) presenceByOperator.set(p.user_id, p);

  // Location names for posts (campus_locations may not exist in every env).
  const postLocation = new Map<string, string>();
  const locIds = postsRes.rows
    .map((p) => p.location_id)
    .filter((v): v is string => !!v);
  if (locIds.length > 0) {
    const locRes = await query<{ id: string; name: string }>(
      `SELECT id::text AS id, name FROM public.campus_locations WHERE id = ANY($1::uuid[])`,
      [locIds]
    ).catch(() => ({ rows: [] as { id: string; name: string }[] }));
    for (const l of locRes.rows) postLocation.set(l.id, l.name);
  }

  const activeShift = shiftRes.rows[0] ?? null;
  const activeShiftEndMs = activeShift ? new Date(activeShift.ends_at).getTime() : null;

  const posts: PostOccupancy[] = postsRes.rows.map((p) => {
    const holder = holderByPost.get(p.id) ?? null;
    const incoming = incomingByPost.get(p.id) ?? null;
    const presence = holder ? presenceByOperator.get(holder.operator_id) ?? null : null;

    let state: PostOccupancy["state"];
    if (!holder && p.min_guards > 0 && !incoming) {
      state = "uncovered";
    } else if (!holder && incoming) {
      state = "assigned";
    } else if (holder && incoming) {
      state = "handover_pending";
    } else if (
      holder &&
      !presence &&
      holder.checked_in_at &&
      nowMs - new Date(holder.checked_in_at).getTime() < 5 * 60_000
    ) {
      state = "awaiting_arrival";
    } else if (holder && activeShiftEndMs && activeShiftEndMs < nowMs) {
      state = "overdue";
    } else if (holder) {
      state = "occupied";
    } else {
      state = "available";
    }

    const startedAt = holder?.checked_in_at ?? null;
    const startMs = startedAt ? new Date(startedAt).getTime() : null;
    const elapsedSec =
      startMs != null ? Math.max(0, Math.floor((nowMs - startMs) / 1000)) : null;
    const remainingSec =
      activeShiftEndMs != null
        ? Math.max(0, Math.floor((activeShiftEndMs - nowMs) / 1000))
        : null;

    return {
      postId: p.id,
      code: p.code,
      name: p.name,
      locationName: p.location_id ? postLocation.get(p.location_id) ?? null : null,
      kind: p.kind,
      minGuards: p.min_guards,
      maxGuards: p.max_guards,
      holderId: holder?.operator_id ?? null,
      holderName: holder?.operator_name ?? null,
      holderRole: holder?.operator_role ?? null,
      holderPhoto: holder?.photo_url ?? null,
      dutyStartedAt: startedAt,
      scheduledEndAt: activeShift?.ends_at ?? null,
      lastCheckedInAt: holder?.checked_in_at ?? null,
      lastVerifiedPresenceAt: presence?.updated_at ?? null,
      incomingOperatorId: incoming?.to_operator_id ?? null,
      incomingOperatorName: incoming?.to_name ?? null,
      state,
      elapsedSec,
      remainingSec,
    };
  });

  const stats: WorkforceStats = {
    totalPosts: posts.length,
    occupied: posts.filter((p) => p.state === "occupied").length,
    available: posts.filter(
      (p) => p.state === "available" || p.state === "assigned"
    ).length,
    uncovered: posts.filter((p) => p.state === "uncovered").length,
    activeOperators: Number(activeOpsRes.rows[0]?.n ?? 0),
    pendingHandovers: handoversRes.rows.length,
    overdueDuties: posts.filter((p) => p.state === "overdue").length,
    needsAttention: posts.filter(
      (p) => p.state === "overdue" || p.state === "uncovered"
    ).length,
  };

  return { posts, stats };
}

/**
 * Check schedule conflicts for a candidate operator. Returns overlapping
 * assignment ids (empty array = no conflict).
 */
export async function findScheduleConflicts(
  operatorId: string,
  startsAt: string,
  endsAt: string
): Promise<string[]> {
  const res = await query<{ id: string }>(
    `SELECT id::text AS id FROM public.shift_post_assignments
      WHERE operator_id = $1::uuid
        AND status IN ('assigned','checked_in')
        AND checked_out_at IS NULL
        AND starts_at < $3::timestamptz
        AND ends_at > $4::timestamptz`,
    [operatorId, startsAt, endsAt]
  ).catch(() => ({ rows: [] as { id: string }[] }));
  return res.rows.map((r) => r.id);
}

/**
 * Verify a candidate can hold a post: role eligibility + active account.
 * The backend decides — membership in a dropdown is never sufficient.
 */
export async function isDutyEligible(operatorId: string): Promise<{
  eligible: boolean;
  role: string | null;
  name: string | null;
  photoUrl: string | null;
  status: string | null;
}> {
  const res = await query<{
    id: string;
    name: string;
    role: string;
    status: string;
    photo_url: string | null;
  }>(
    `SELECT id::text, name, role, status, photo_url
       FROM public.users WHERE id = $1::uuid`,
    [operatorId]
  ).catch(() => ({ rows: [] as any[] }));
  const u = res.rows[0];
  if (!u) return { eligible: false, role: null, name: null, photoUrl: null, status: null };
  const eligible =
    u.status === "ACTIVE" &&
    (DUTY_ELIGIBLE_ROLES as readonly string[]).includes(u.role);
  return {
    eligible,
    role: u.role,
    name: u.name,
    photoUrl: u.photo_url,
    status: u.status,
  };
}

/** List eligible duty holders (for assignment/handover pickers). */
export async function listEligibleOperators(role?: string, limit = 200) {
  const where = role
    ? `WHERE u.role = $2 AND u.status = 'ACTIVE'`
    : `WHERE u.status = 'ACTIVE' AND u.role = ANY($1::text[])`;
  const params = role
    ? [DUTY_ELIGIBLE_ROLES as unknown as string[], role]
    : [DUTY_ELIGIBLE_ROLES as unknown as string[]];
  const res = await query<{
    id: string;
    name: string;
    role: string;
    photo_url: string | null;
    staff_category: string | null;
  }>(
    `SELECT u.id::text, u.name, u.role, u.photo_url, ed.staff_category
       FROM public.users u
       LEFT JOIN public.employee_details ed ON ed.user_id = u.id
       ${where}
      ORDER BY u.name ASC
      LIMIT $${role ? 3 : 2}`,
    role ? [...params, limit] : [...params, limit]
  ).catch(() => ({ rows: [] as any[] }));
  return res.rows;
}
