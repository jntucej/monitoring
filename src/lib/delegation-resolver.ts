// src/lib/delegation-resolver.ts
//
// Resolution kernel: "who actually acts for person X right now?"
//
// A senior (HOD / VP / Principal) can be in a dual capacity:
//   - teaching a subject while holding their administrative rank
//   - acting as another role's owner (e.g. VP acting as EEE HOD)
//   - having assigned a faculty below them to check/verify their work
//
// This module answers, for a given user + moment:
//   - their active faculty_delegations (who they've delegated to)
//   - active delegations WHERE they are the delegatee (who delegated to them)
//   - their teaching load (class_periods they're assigned to)
//
// It reads only; it never mutates. Callers use it to:
//   - substitute the effective actor in attendance / approval flows
//   - render "Acting HOD" / "Also teaches CSE-1A" badges on the hierarchy
//     map and faculty directory.

import { query } from "@/lib/postgres";

export interface ActingCapacity {
  /** Relationship type from hierarchy_relationships. */
  relationship: string;
  /** Human label, e.g. "Also teaches CSE-1A" or "Acting EEE HOD". */
  label: string | null;
  /** Scope (department code, class id, etc.) if the row carries one. */
  scope: string | null;
  /** Expiry ISO string, or null if open-ended. */
  expiresAt: string | null;
}

export interface DelegationForUser {
  /** The user who delegated the duty (the senior). */
  delegatorId: string;
  delegatorName: string | null;
  delegatorRole: string | null;
  /** The user currently acting on their behalf (the junior faculty). */
  delegateId: string;
  delegateName: string | null;
  delegateLabel: string | null;
  leaveType: string | null;
  windowStart: string;
  windowEnd: string | null;
  handoverNotes: string | null;
  status: string;
}

export interface DelegationResolution {
  userId: string;
  /** Delegations this user has made (they're the senior on leave / acting). */
  delegatedOut: DelegationForUser[];
  /** Delegations made TO this user (they're the acting check). */
  delegatedIn: DelegationForUser[];
  /** Acting-capacity / dual-role relationships from the hierarchy graph. */
  actingCapacities: ActingCapacity[];
  /** Number of active class periods this user teaches. */
  teachingPeriods: number;
  /** True when any delegation covers "now". */
  isActingNow: boolean;
}

const nowSql = () => new Date().toISOString();

export async function resolveDelegation(
  userId: string,
  asOf?: string
): Promise<DelegationResolution> {
  const ts = asOf ?? nowSql();

  const { rows: outRows } = await query<{
    id: string;
    faculty_id: string;
    faculty_name: string | null;
    faculty_role: string | null;
    delegate_faculty_id: string;
    delegate_label: string | null;
    leave_type: string | null;
    window_start: string;
    window_end: string | null;
    handover_notes: string | null;
    status: string;
  }>(
    `SELECT fd.id,
            fd.faculty_id,
            f.name AS faculty_name,
            f.role AS faculty_role,
            fd.delegate_faculty_id,
            fd.delegate_label,
            fd.leave_type,
            fd.window_start,
            fd.window_end,
            fd.handover_notes,
            fd.status
       FROM public.faculty_delegations fd
       LEFT JOIN public.users f ON f.id = fd.faculty_id
      WHERE fd.faculty_id = $1::uuid
        AND fd.status = 'active'
        AND fd.window_start <= $2::timestamptz
        AND (fd.window_end IS NULL OR fd.window_end > $2::timestamptz)
      ORDER BY fd.window_start DESC`,
    [userId, ts],
  ).catch(() => ({ rows: [] as never[] }));

  const { rows: inRows } = await query<{
    id: string;
    faculty_id: string;
    faculty_name: string | null;
    faculty_role: string | null;
    delegate_faculty_id: string;
    delegate_label: string | null;
    leave_type: string | null;
    window_start: string;
    window_end: string | null;
    handover_notes: string | null;
    status: string;
  }>(
    `SELECT fd.id,
            fd.faculty_id,
            f.name AS faculty_name,
            f.role AS faculty_role,
            fd.delegate_faculty_id,
            fd.delegate_label,
            fd.leave_type,
            fd.window_start,
            fd.window_end,
            fd.handover_notes,
            fd.status
       FROM public.faculty_delegations fd
       LEFT JOIN public.users f ON f.id = fd.faculty_id
      WHERE fd.delegate_faculty_id = $1::uuid
        AND fd.status = 'active'
        AND fd.window_start <= $2::timestamptz
        AND (fd.window_end IS NULL OR fd.window_end > $2::timestamptz)
      ORDER BY fd.window_start DESC`,
    [userId, ts],
  ).catch(() => ({ rows: [] as never[] }));

  const mapOut = (r: (typeof outRows)[number]): DelegationForUser => ({
    delegatorId: r.faculty_id,
    delegatorName: r.faculty_name,
    delegatorRole: r.faculty_role,
    delegateId: r.delegate_faculty_id,
    delegateName: r.delegate_label,
    delegateLabel: r.delegate_label,
    leaveType: r.leave_type,
    windowStart: r.window_start,
    windowEnd: r.window_end,
    handoverNotes: r.handover_notes,
    status: r.status,
  });

  const { rows: capRows } = await query<{
    relationship: string;
    description: string | null;
    scope_id: string | null;
    effective_to: string | null;
  }>(
    `SELECT h.relationship, h.description, h.scope_id, h.effective_to
       FROM public.hierarchy_relationships h
      WHERE h.source_id = $1::uuid
        AND h.status = 'active'
        AND h.relationship IN ('delegates_to','acts_on_behalf_of','coordinates_with')
        AND (h.effective_to IS NULL OR h.effective_to > $2::timestamptz)
      ORDER BY h.effective_from DESC`,
    [userId, ts],
  ).catch(() => ({ rows: [] as never[] }));

  const { rows: teachRows } = await query<{ n: number }>(
    `SELECT count(*)::int AS n
       FROM public.class_periods
      WHERE faculty_id = $1::uuid
        AND (slot_status IS NULL OR slot_status NOT IN ('cancelled','completed'))`,
    [userId],
  ).catch(() => ({ rows: [{ n: 0 }] }));

  const delegatedOut = outRows.map(mapOut);
  const delegatedIn = inRows.map(mapOut);

  const actingCapacities: ActingCapacity[] = capRows.map((r) => ({
    relationship: r.relationship,
    label: r.description,
    scope: r.scope_id,
    expiresAt: r.effective_to,
  }));

  const teachingPeriods = teachRows[0]?.n ?? 0;
  const isActingNow =
    delegatedOut.length > 0 ||
    delegatedIn.length > 0 ||
    actingCapacities.length > 0;

  return {
    userId,
    delegatedOut,
    delegatedIn,
    actingCapacities,
    teachingPeriods,
    isActingNow,
  };
}
