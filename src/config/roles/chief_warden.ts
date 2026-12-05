// src/config/roles/chief_warden.ts
// Chief Warden — inherits Hostel Manager presentation;
// hostel-leadership scope (institutional hostel authority).
//
// Reuses hostel-manager dashboard components and /principal/approvals route.
// Permission grants are enforced separately by withAuthorization();
// this config controls presentation only — not an authorization grant.

import { HOSTEL_MANAGER_CONFIG } from "./hostel_manager";
import type { RoleConfig } from "./types";

export const CHIEF_WARDEN_CONFIG: RoleConfig = {
  ...HOSTEL_MANAGER_CONFIG,
  id: "chief_warden",
  label: "Chief Warden",
};
