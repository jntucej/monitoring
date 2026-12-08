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
  // `caller.userId` is reserved for ownership-gated actions; every action
  // currently exposed is role-gated and the server re-checks stage authority.
  void caller.userId;

  const high: Record<string, RecordActionDef[]> = {
    // A permission/approval ticket — real route is /api/permissions/[ticket]
    // (PATCH with { action }) + dedicated /revoke. Stage authorization is
    // enforced server-side; the tier here is only the outer floor.
    permission: [
      { label: "Approve", endpoint: "/api/permissions/:id", method: "PATCH", body: { action: "APPROVE" }, can: ({ tier }) => tier >= 50, note: "stage authority" },
      { label: "Reject", endpoint: "/api/permissions/:id", method: "PATCH", body: { action: "REJECT" }, can: ({ tier }) => tier >= 50, destructive: true },
      { label: "Revoke", endpoint: "/api/permissions/:id/revoke", method: "POST", can: ({ tier }) => tier >= 55, destructive: true, note: "warden+" },
    ],
    // A pass — GET /api/passes (own/parent-scoped) lists; revoke via the
    // permission ticket's revoke path.
    pass: [
      { label: "Revoke pass", endpoint: "/api/permissions/:id/revoke", method: "POST", can: ({ tier }) => tier >= 55, destructive: true, note: "caretaker+" },
    ],
    // A hostel incident — view-only here. Resolving an incident goes through
    // the chief-warden escalation flow (POST with an explicit DEBAR/SUSPEND
    // decision), which needs a decision form, not a single button.
    incident: [],
    // Maintenance window — /api/admin/maintenance GET/POST/PATCH/DELETE
    // (admin/sysadmin). PATCH carries the id in the body; DELETE takes ?id=.
    maintenance: [
      { label: "Disable window", endpoint: "/api/admin/maintenance", method: "PATCH", body: { enabled: false }, can: ({ tier }) => tier >= 95, destructive: true },
      { label: "Delete window", endpoint: "/api/admin/maintenance?id=:id", method: "DELETE", can: ({ tier }) => tier >= 95, destructive: true, note: "admin+" },
    ],
    integration: [
      { label: "Test connection", endpoint: "/api/integrations/test", method: "POST", can: ({ tier }) => tier >= 95, note: "admin+" },
      { label: "Sync now", endpoint: "/api/integrations/:id/sync", method: "POST", can: ({ tier }) => tier >= 95 },
      { label: "Delete", endpoint: "/api/integrations/:id", method: "DELETE", can: ({ tier }) => tier >= 95, destructive: true, note: "admin+" },
    ],
    webhook: [
      { label: "Disable", endpoint: "/api/admin/webhooks", method: "PATCH", body: { enabled: false }, can: ({ tier }) => tier >= 95 },
      { label: "Delete", endpoint: "/api/admin/webhooks?id=:id", method: "DELETE", can: ({ tier }) => tier >= 95, destructive: true },
    ],
    notification: [
      { label: "Mark read", endpoint: "/api/admin/notifications", method: "PATCH", body: { read_at: true }, can: ({ tier }) => tier >= 95 },
      { label: "Delete", endpoint: "/api/admin/notifications?id=:id", method: "DELETE", can: ({ tier }) => tier >= 95, destructive: true },
    ],
    // Flag mutations are keyed by the flag key (the record id).
    feature_flag: [
      { label: "Enable flag", endpoint: "/api/admin/platform/feature-flags/:id", method: "PATCH", body: { enabled: true }, can: ({ tier, record }) => tier >= 95 && record.enabled !== true },
      { label: "Disable flag", endpoint: "/api/admin/platform/feature-flags/:id", method: "PATCH", body: { enabled: false }, can: ({ tier, record }) => tier >= 95 && record.enabled === true, destructive: true },
    ],
    // Account status — /api/admin/users/[id] PATCH (withAdminMutation).
    user: [
      { label: "Suspend", endpoint: "/api/admin/users/:id", method: "PATCH", body: { status: "SUSPENDED" }, can: ({ tier }) => tier >= 95, destructive: true, note: "admin+" },
      { label: "Reactivate", endpoint: "/api/admin/users/:id", method: "PATCH", body: { status: "ACTIVE" }, can: ({ tier }) => tier >= 95 },
      { label: "Deprovision", endpoint: "/api/admin/users/:id", method: "PATCH", body: { status: "DEPROVISIONED" }, can: ({ tier }) => tier >= 95, destructive: true, note: "admin+" },
    ],
    // Duty patterns — /api/admin/shifts (admin/sysadmin). PATCH body id,
    // DELETE ?id=. Creating a shift needs a person/weekday/time form, so it
    // is not offered as a blind one-click action.
    shift: [
      { label: "Disable shift", endpoint: "/api/admin/shifts", method: "PATCH", body: { enabled: false }, can: ({ tier }) => tier >= 95 },
      { label: "Delete shift", endpoint: "/api/admin/shifts?id=:id", method: "DELETE", can: ({ tier }) => tier >= 95, destructive: true },
    ],
    // Departments — collection PATCH (body id) / DELETE (?id=).
    department: [
      { label: "Delete department", endpoint: "/api/admin/departments?id=:id", method: "DELETE", can: ({ tier }) => tier >= 95, destructive: true, note: "admin+" },
    ],
    // A teaching group — HOD (own department) / admin can activate/deactivate.
    // Body uses the API's camelCase UpdateClassInput.
    class: [
      { label: "Deactivate", endpoint: "/api/classes/:id", method: "PATCH", body: { isActive: false }, can: ({ role }) => ["hod", "admin", "sysadmin"].includes(role), destructive: true },
      { label: "Activate", endpoint: "/api/classes/:id", method: "PATCH", body: { isActive: true }, can: ({ role }) => ["hod", "admin", "sysadmin"].includes(role) },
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
  // Floors mirror the read authorization of each record type's canonical
  // endpoint. If a BFF only allows admin/sysadmin to read, the page must not
  // offer the view to lower tiers (it would render a misleading "no source").
  const map: Record<string, number> = {
    user: 25, // any authenticated campus role can view a person's record
    permission: 30,
    pass: 10, // pass readers include visitors/operators; data is self-scoped
    incident: 65, // deputy_warden+ (hostel-manager incidents GET)
    maintenance: 95, // admin/sysadmin BFF
    integration: 95, // admin/sysadmin BFF
    webhook: 95, // admin/sysadmin BFF
    notification: 25, // own feed for everyone; admin feed for admin+
    feature_flag: 95, // admin/sysadmin BFF
    shift: 95, // admin/sysadmin BFF
    department: 95, // admin/sysadmin BFF
    class: 45, // faculty/hod/admin/sysadmin (classes GET)
  };
  return map[recordType] ?? 30;
}