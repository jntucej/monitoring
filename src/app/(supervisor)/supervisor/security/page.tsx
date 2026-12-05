"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useState } from "react";
import Link from "next/link";
import { PlacesEditor } from "@/components/security/PlacesEditor";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { ShiftPublisher } from "@/components/security/ShiftPublisher";
import { LiveMap } from "@/components/security/LiveMap";
import { GateLogsPanel } from "@/components/security/GateLogsPanel";
import { GuardStatsPanel } from "@/components/security/GuardStatsPanel";
import { OpsCompliancePanel } from "@/components/security/OpsCompliancePanel";

type TabKey = "live" | "gates" | "shifts" | "places" | "stats" | "ops";

export default function SupervisorSecurityPage() {
  const [tab, setTab] = useState<TabKey>("live");

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <Breadcrumbs items={[{ label: "Supervisor", href: "/supervisor" }, { label: "Security", href: "/supervisor/security" }, { label: "Security ops" }]} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-foreground">Campus Security & Shift Operations</h1>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["live", "Live"],
              ["gates", "Gate Logs & CSV"],
              ["shifts", "Shifts & Handover"],
              ["places", "Places (Geo)"],
              ["stats", "Guard Stats"],
              ["ops", "Ops & Protocols"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 py-1.5 text-xs font-semibold uppercase border ${
                tab === k
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "live" && <LiveMap />}
      {tab === "gates" && <GateLogsPanel />}
      {tab === "shifts" && <ShiftPublisher />}
      {tab === "places" && <PlacesEditor />}
      {tab === "stats" && <GuardStatsPanel />}
      {tab === "ops" && <OpsCompliancePanel />}
      {/* Drill-down navigation */}
      <div className="flex flex-wrap gap-2 pt-2">
        <Link href="/supervisor/home" className="text-xs text-action-primary underline">Home →</Link>
        <Link href="/supervisor" className="text-xs text-action-primary underline">Approvals →</Link>
        <Link href="/supervisor/security/presence" className="text-xs text-action-primary underline">Presence →</Link>
        <Link href="/supervisor/gates" className="text-xs text-action-primary underline">Gates →</Link>
        <Link href="/supervisor/home" className="text-xs text-action-primary underline">Home →</Link>
      </div>      <DrillDownNav links={ [
  { href: "/supervisor/home", label: "Home" },
  { href: "/supervisor/shift/live", label: "Live Shift" },
  { href: "/supervisor/team/posts", label: "Team Posts" },
  { href: "/supervisor/security", label: "Security" },
  { href: "/supervisor/gates/live", label: "Live Gates" },
  { href: "/supervisor/reports", label: "Reports" },
] } />

    </div>
  );
}
