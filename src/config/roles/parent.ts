// src/config/roles/parent.ts
// Parent — inherits Guardian presentation;
// parent-student relationship scope.
//
// Reuses guardian dashboard components and /guardian route.
// Permission grants are enforced separately by withAuthorization();
// this config controls presentation only — not an authorization grant.

import { GUARDIAN_CONFIG } from "./guardian";
import type { RoleConfig } from "./types";

export const PARENT_CONFIG: RoleConfig = {
  ...GUARDIAN_CONFIG,
  id: "parent",
  label: "Parent",
  // Parent inherits all Guardian capabilities + presentation overrides.
  // Permission grants are enforced separately by withAuthorization().
};
