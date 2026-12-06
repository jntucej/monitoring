// src/config/roles/capabilities-index.ts
//
// Auto-generated index of all RBAC capabilities across all 19 roles.
// Use this to:
//   1. Audit which role can do what (grep by capability id)
//   2. Find roles that share a capability (cross-role matrix)
//   3. Discover gaps (capability X is in role A but not role B)
//
// Keep in sync with the `capabilities` arrays in each role file.

import { STUDENT_CONFIG } from "./student";
import { GUARDIAN_CONFIG } from "./guardian";
import { PARENT_CONFIG } from "./parent";
import { FACULTY_CONFIG } from "./faculty";
import { HOD_CONFIG } from "./hod";
import { OIE_CONFIG } from "./oie";
import { PRINCIPAL_CONFIG } from "./principal";
import { VICE_PRINCIPAL_CONFIG } from "./vice_principal";
import { ADMIN_CONFIG } from "./admin";
import { SYSADMIN_CONFIG } from "./sysadmin";
import { OPERATOR_CONFIG } from "./operator";
import { SUPERVISOR_CONFIG } from "./supervisor";
import { DEPUTY_WARDEN_CONFIG } from "./deputy_warden";
import { HOSTEL_MANAGER_CONFIG } from "./hostel_manager";
import { MESS_INCHARGE_CONFIG } from "./mess_incharge";
import { CARETAKER_CONFIG } from "./caretaker";
import { STAFF_CONFIG } from "./staff";
import { WORKER_CONFIG } from "./worker";
import { VISITOR_CONFIG } from "./visitor";
import type { CapabilityEntry, RoleConfig } from "./types";

export interface RoleCapabilityMap {
  [role: string]: Array<{ id: string; label: string; kind: "security" | "ux" }>;
}

export function buildRoleCapabilityMap(): RoleCapabilityMap {
  const configs: RoleConfig[] = [
    STUDENT_CONFIG,
    GUARDIAN_CONFIG,
    PARENT_CONFIG,
    FACULTY_CONFIG,
    HOD_CONFIG,
    OIE_CONFIG,
    PRINCIPAL_CONFIG,
    VICE_PRINCIPAL_CONFIG,
    ADMIN_CONFIG,
    SYSADMIN_CONFIG,
    OPERATOR_CONFIG,
    SUPERVISOR_CONFIG,
    DEPUTY_WARDEN_CONFIG,
    HOSTEL_MANAGER_CONFIG,
    MESS_INCHARGE_CONFIG,
    CARETAKER_CONFIG,
    STAFF_CONFIG,
    WORKER_CONFIG,
    VISITOR_CONFIG,
  ];

  const map: RoleCapabilityMap = {};
  for (const cfg of configs) {
    map[cfg.id] = (cfg.capabilities ?? [])
      .filter((c): c is CapabilityEntry & { kind: "security" | "ux" } =>
        c.kind === "security" || c.kind === "ux")
      .map((c) => ({ id: c.id, label: c.label, kind: c.kind }));
  }
  return map;
}

/**
 * Find all roles that hold a given capability id.
 * Example: findRolesWith("attendance.amend") → ["admin", "faculty", "hod"]
 */
export function findRolesWith(capabilityId: string): string[] {
  const map = buildRoleCapabilityMap();
  return Object.entries(map)
    .filter(([, caps]) => caps.some((c) => c.id === capabilityId))
    .map(([role]) => role);
}

/**
 * Find all capabilities held by a role.
 * Example: getCapabilitiesFor("operator") → [scan, recent.view, status.view, ...]
 */
export function getCapabilitiesFor(role: string): Array<{ id: string; label: string; kind: "security" | "ux" }> {
  return buildRoleCapabilityMap()[role] ?? [];
}

/**
 * Check if a role has a capability.
 * Example: hasCapability("admin", "gates.manage") → true
 */
export function hasCapability(role: string, capabilityId: string): boolean {
  return getCapabilitiesFor(role).some((c) => c.id === capabilityId);
}
