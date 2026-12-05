// src/config/roles/hostel.ts
// Hostel — legacy alias for hostel_manager.
//
// `hostel` is a legacy role key that maps to the hostel-manager experience.
// The config here is a thin re-export of HOSTEL_MANAGER_CONFIG with the
// `id` field overridden so ROLE_CONFIGS indexes it under "hostel".
//
// Permission grants are enforced separately by withAuthorization();
// this config controls presentation only — not an authorization grant.
//
// TODO: Confirm with domain owner that `hostel` is semantically equivalent
// to `hostel_manager` and not a distinct hostel-officer role. If distinct,
// replace this re-export with a standalone config.

import { HOSTEL_MANAGER_CONFIG } from "./hostel_manager";
import type { RoleConfig } from "./types";

export const HOSTEL_CONFIG: RoleConfig = {
  ...HOSTEL_MANAGER_CONFIG,
  id: "hostel",
  label: "Hostel (Legacy)",
};
