"use client";
import { useAuthStore } from "@/stores/authStore";
import PrincipalGovernanceView from "@/components/principal/PrincipalGovernanceView";

/**
 * /principal/governance/regulations — the principal (owner) governance
 * workbench: concurrent-regulation pulse from the live catalog + step-up /
 * co-approver quorum publish & rollback.
 */
export default function PrincipalRegulationsPage() {
  const user = useAuthStore((s) => s.user);
  return (
    <div className="p-4">
      <PrincipalGovernanceView userId={user?.id ?? "unknown"} />
    </div>
  );
}
