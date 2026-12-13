import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

// Settings are config-backed. Unsupported server-side keys are read-only /
// marked pending in the UI.
export async function GET() {
  return ok({
    accountMatching: { strategy: "verified_email_then_institutional_id", autoLink: false },
    registrationPolicy: { selfServe: false, approvalRequired: true },
    provisioningDefaults: { defaultStatus: "provisioned", defaultAcademicYear: "2026-30" },
    sessionPolicy: { sessionTtlHours: 8, maxConcurrent: 5, idleTimeoutMin: 30 },
    loginRestrictions: { maxFailedAttempts: 5, lockoutMin: 15 },
    auditRetentionDays: 365,
    notifications: { onSuspend: true, onImport: true, onProviderChange: false },
    pendingServerIntegration: ["loginRestrictions", "auditRetentionDays"],
  });
}
