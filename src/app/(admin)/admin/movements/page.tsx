"use client";
import React from "react";
import { useRouter } from "next/navigation";
import { RolePresenceSunburst, GateVelocityHeatmap, DepartmentPresenceBars } from "@/components/presence/infographics/RolePresenceSunburst";
import { StackablePresenceInspector } from "@/components/presence/infographics/StackablePresenceInspector";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function AdminMovementsPage() {
  const router = useRouter();
  const [inspectorDept, setInspectorDept] = React.useState<string | null>(null);

  const rings = [
    { candidateType: "STUDENT" as const, label: "Students", insidePct: 0, avgNetMins: 0, targetMins: 480, href: "/admin/movements?role=STUDENT" },
    { candidateType: "FACULTY" as const, label: "Faculty", insidePct: 0, avgNetMins: 0, targetMins: 480, href: "/admin/movements?role=FACULTY" },
    { candidateType: "STAFF" as const, label: "Staff", insidePct: 0, avgNetMins: 0, targetMins: 480, href: "/admin/movements?role=STAFF" },
    { candidateType: "WORKER" as const, label: "Workers", insidePct: 0, avgNetMins: 0, targetMins: 480, href: "/admin/movements?role=WORKER" },
    { candidateType: "OPERATOR" as const, label: "Operators / Guards", insidePct: 0, avgNetMins: 0, targetMins: 480, href: "/admin/movements?role=OPERATOR" },
  ];

  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Admin"
        contextLabel="Movement & Presence Ledger"
        purpose="Unified 5-role movement and in-college presence ledger"
        why="Every GATE_IN/GATE_OUT punch, pass, and unmatched anomaly across all candidate groups."
        statusSummary="Click any ring or heatmap cell to drill into a person or gate-hour."
      />
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 text-sm font-semibold">People Presence — 5-role matrix</h2>
        <RolePresenceSunburst rings={rings} />
      </section>
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 text-sm font-semibold">Department presence vs. target</h2>
        <DepartmentPresenceBars rows={[]} onSelect={(label) => setInspectorDept(label)} />
      </section>
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 text-sm font-semibold">24-hour gate velocity</h2>
        <GateVelocityHeatmap data={[]} onCell={(gate, hour) => router.push(`/admin/movements?gate=${encodeURIComponent(gate)}&hour=${hour}`)} />
      </section>
      <StackablePresenceInspector open={!!inspectorDept} onClose={() => setInspectorDept(null)} title={inspectorDept ?? ""}>
        <p className="text-sm text-text-muted">
          Department-scoped presence drill for <span className="font-medium text-text-primary">{inspectorDept}</span>. Wire this to
          <code className="mx-1 rounded bg-bg-elevated px-1 font-mono text-xs">GET /api/presence/person/[id]/timeline</code>
          to load candidates and their daily timelines.
        </p>
      </StackablePresenceInspector>
    </div>
  );
}
