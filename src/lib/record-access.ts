// src/lib/record-access.ts
// Central "who can do what to which record" map.
//
// The app renders one STANDARD record page for every entity type (person,
// permission ticket, pass, event, incident, maintenance window, integration,
// notification, feature flag, …). That page shows the full record to anyone
// who may view it, and exposes ACTIONS only to the roles/ownership that are
// actually authorized to perform them (server-side authorization is the source
// of truth; this map only drives what the UI offers).
//
// Keeping it here (not in each component) means the whole app answers
// "can *I* manage *this*?" from one place.

import { getRoleTier } from "@/lib/alert-hierarchy";

export type RecordType =
  | "user"
  | "permission"
  | "pass"
  | "incident"
  | "maintenance"
  | "integration"
  | "webhook"
  | "notification"
  | "feature_flag"
  | "shift"
  | "department"
  | "class";

/** Build a canonical deep-link to a record's standard page. */
export function recordHref(type: RecordType, id: string): string {
  return `/record/${type}/${id}`;
}

export interface RecordActionDef {
  /** Short verb shown on the button. */
  label: string;
  /** The endpoint the action posts to (template with :id). */
  endpoint: string;
  /** HTTP verb. */
  method: "POST" | "PATCH" | "PUT" | "DELETE";
  /** Minimal body to send (may be filled by the caller at runtime). */
  body?: Record<string, unknown>;
  /**
   * May the current user perform this action? Receives the caller's role and
   * the record (which carries ownership like created_by / requester_user_id).
   * Return true only when both the role tier AND ownership allow it.
   */
  can: (ctx: { role: string; tier: number; record: Record<string, unknown> }) => boolean;
  /** Destructive actions get a confirm() in the UI. */
  destructive?: boolean;
  /** Optional human note, e.g. "owner only". */
  note?: string;
}

/**
 * Build the action set for a record type. Only actions whose `can()` passes
 * for the caller are returned — the UI renders exactly what they may do.
 */
export function actionsFor(
  recordType: string,
  record: Record<string, unknown>,
  caller: { role: string; userId: string },
): RecordActionDef[] {
  const tier = getRoleTier(caller.role);
  const isOwner =
    record.created_by === caller.userId ||
    record.createdBy === caller.userId ||
    record.requester_user_id === caller.userId ||
    record.requesterId === caller.userId;

  const high: Record<string, RecordActionDef[]> = {
    // A permission/approval ticket — real route is /api/permissions/[ticket]
    // (PATCH with { action }) + dedicated /revoke. Requester can withdraw own.
    permission: [
      { label: "Approve", endpoint: "/api/permissions/:id", method: "PATCH", body: { action: "APPROVE" }, can: ({ tier }) => tier >= 50, note: "stage authority" },
      { label: "Reject", endpoint: "/api/permissions/:id", method: "PATCH", body: { action: "REJECT" }, can: ({ tier }) => tier >= 50, destructive: true },
      { label: "Revoke", endpoint: "/api/permissions/:id/revoke", method: "POST", can: ({ tier }) => tier >= 55, destructive: true, note: "warden+" },
      { label: "Withdraw", endpoint: "/api/permissions/:id", method: "PATCH", body: { action: "WITHDRAW" }, can: () => isOwner, note: "owner only", destructive: true },
    ],
    // A pass — GET /api/passes lists; revoke via the ticket's revoke path.
    pass: [
      { label: "Revoke pass", endpoint: "/api/permissions/:id/revoke", method: "POST", can: ({ tier }) => tier >= 55, destructive: true, note: "caretaker+" },
    ],
    // An incident/alert — /api/alerts/:id PATCH { resolved } (admin/sysadmin/principal).
    incident: [
      { label: "Resolve", endpoint: "/api/alerts/:id", method: "PATCH", body: { resolved: true }, can: ({ tier }) => tier >= 40 },
    ],
    // Maintenance window — /api/admin/maintenance GET/POST/PATCH/DELETE.
    maintenance: [
      { label: "Disable window", endpoint: "/api/admin/maintenance", method: "PATCH", body: { enabled: false }, can: ({ tier }) => tier >= 55, destructive: true },
      { label: "Delete window", endpoint: "/api/admin/maintenance/:id", method: "DELETE", can: ({ tier }) => tier >= 90, destructive: true, note: "admin+" },
    ],
    integration: [
      { label: "Test connection", endpoint: "/api/integrations/:id/test", method: "POST", can: ({ tier }) => tier >= 90 },
      { label: "Sync now", endpoint: "/api/integrations/:id/sync", method: "POST", can: ({ tier }) => tier >= 90 },
      { label: "Delete", endpoint: "/api/integrations/:id", method: "DELETE", can: ({ tier }) => tier >= 95, destructive: true, note: "sysadmin+" },
    ],
    webhook: [
      { label: "Disable", endpoint: "/api/admin/webhooks", method: "PATCH", body: { enabled: false }, can: ({ tier }) => tier >= 55 },
      { label: "Delete", endpoint: "/api/admin/webhooks/:id", method: "DELETE", can: ({ tier }) => tier >= 90, destructive: true },
    ],
    notification: [
      { label: "Mark read", endpoint: "/api/admin/notifications", method: "PATCH", body: { read_at: true }, can: ({ tier }) => tier >= 20 },
      { label: "Delete", endpoint: "/api/admin/notifications/:id", method: "DELETE", can: ({ tier }) => tier >= 55, destructive: true },
    ],
    feature_flag: [
      { label: "Toggle", endpoint: "/api/admin/platform/feature-flags/:id", method: "PATCH", can: ({ tier }) => tier >= 90 },
    ],
    user: [
      { label: "Suspend", endpoint: "/api/admin/users/:id", method: "PATCH", body: { status: "SUSPENDED" }, can: ({ tier }) => tier >= 55, destructive: true, note: "warden+" },
      { label: "Reactivate", endpoint: "/api/admin/users/:id", method: "PATCH", body: { status: "ACTIVE" }, can: ({ tier }) => tier >= 55 },
      { label: "Deprovision", endpoint: "/api/admin/users/:id", method: "PATCH", body: { status: "DEPROVISIONED" }, can: ({ tier }) => tier >= 90, destructive: true, note: "admin+" },
    ],
    shift: [
      { label: "Add shift", endpoint: "/api/admin/shifts", method: "POST", can: ({ tier }) => tier >= 55, note: "warden+" },
      { label: "Disable shift", endpoint: "/api/admin/shifts/:id", method: "PATCH", body: { enabled: false }, can: ({ tier }) => tier >= 55 },
    ],
    department: [
      { label: "Rename", endpoint: "/api/admin/departments/:id", method: "PATCH", can: ({ tier }) => tier >= 55 },
      { label: "Delete", endpoint: "/api/admin/departments/:id", method: "DELETE", can: ({ tier }) => tier >= 90, destructive: true, note: "admin+" },
    ],
    // A teaching group — HOD/admin can reassign teacher / set room / capacity.
    class: [
      { label: "Update class", endpoint: "/api/classes/:id", method: "PATCH", can: ({ tier }) => tier >= 55, note: "HOD+" },
      { label: "Deactivate", endpoint: "/api/classes/:id", method: "PATCH", body: { is_active: false }, can: ({ tier }) => tier >= 55, destructive: true },
      { label: "Activate", endpoint: "/api/classes/:id", method: "PATCH", body: { is_active: true }, can: ({ tier }) => tier >= 55 },
    ],
  };

  const list = high[recordType] ?? [];
  return list.filter((a) => a.can({ role: caller.role, tier, record }));
}

/**
 * Can the caller VIEW this record type at all? The record page is open to any
 * signed-in user for their own records and to tiers at/above the record's
 * "floor tier". Returns the minimum tier needed to view (used by the page to
 * gate the whole body, not just the buttons).
 */
export function viewTierFor(recordType: string): number {
  const map: Record<string, number> = {
    user: 25, // any authenticated campus role can view a person's record
    permission: 30,
    pass: 30,
    incident: 40,
    maintenance: 40,
    integration: 90,
    webhook: 55,
    notification: 25,
    feature_flag: 90,
    shift: 40,
    department: 45,
    class: 45,
  };
  return map[recordType] ?? 30;
}