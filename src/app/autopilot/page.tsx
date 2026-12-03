"use client";

import { SakugaPageShell } from "@/components/student/SakugaPageShell";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { AutopilotControlCenter } from "@/components/autopilot/AutopilotControlCenter";

export default function AutopilotPage() {
  return (
    <SakugaPageShell>
      <div className="space-y-4">
        <ContextSituationBar
          roleLabel="SysAdmin & Engineering"
          purpose="Control and monitor AUTOPILOT runtime missions, policy gates, and model execution telemetry"
          contextLabel="AUTOPILOT Control Plane"
          statusSummary="Rust-powered autonomic core operating within Debian hardware limits and tenant isolation bounds."
          why="Observing live control plane telemetry and policy gates ensures autonomous actions comply with institutional regulations and security boundaries."
          primaryAction={{ label: "Workflow Studio", href: "/sysadmin/workflows" }}
          secondaryActions={[
            { label: "Approval Center", href: "/sysadmin/approvals" },
            { label: "Agent Universe", href: "/sysadmin/agents" },
          ]}
        />
        <AutopilotControlCenter />
      </div>
    </SakugaPageShell>
  );
}
