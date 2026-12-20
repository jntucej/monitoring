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
  profileSections: [
    { key: "professional", title: "Hostel authority", fields: ["designation", "official_email"] },
    { key: "relationships", title: "Hostel relationships", fields: ["supervises", "escalates_to"] },
    { key: "contact", title: "Official contact", fields: ["official_email", "official_phone", "office_location"] },
  ],
  onboarding: {
    steps: [
      { target: "occupancy", title: "Block occupancy overview", body: "Review per-block occupancy, pending allocations, and maintenance flags." },
      { target: "leave-queue", title: "Hostel leave approvals", body: "Approve or reject resident leave passes routed to the chief warden queue." },
      { target: "incidents", title: "Hostel incident triage", body: "Review and escalate hostel incidents (curfew breaches, discipline, maintenance)." },
    ],
  },
};
