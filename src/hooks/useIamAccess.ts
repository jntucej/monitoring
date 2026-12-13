"use client";

/**
 * useIamAccess — read the current caller's identity-module capabilities.
 *
 * Returns the same answer the API enforces (`withIamAuth`), so a screen can hide
 * an action the server would reject. Hiding is UX, not security: the endpoint
 * still checks the capability.
 */

import { useAuthStore } from "@/stores/authStore";
import { hasIamPermission, type IamPermission } from "@/lib/identity/iam-policy";

export function useIamAccess() {
  const role = useAuthStore((s) => s.role);
  return {
    role,
    can: (permission: IamPermission) => hasIamPermission(role, permission),
  };
}
