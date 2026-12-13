"use client";

import { useState } from "react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Tabs } from "@/components/ui/tabs";
import { OccupancyHeatmap } from "@/components/admin/OccupancyHeatmap";
import { CampusDigitalTwin } from "@/components/admin/CampusDigitalTwin";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { RolePresenceSunburst, DepartmentPresenceBars } from "@/components/presence/infographics/RolePresenceSunburst";
import { PresenceCommandCenter } from "@/components/presence/PresenceCommandCenter";
import { GateMonitorConsole } from "@/components/monitoring/GateMonitorConsole";

export default function OccupancyPage() {
  const [activeTab, setActiveTab] = useState<"console" | "heatmap" | "digital-twin">("console");

  return (
    
      <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4 sm:space-y-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Live campus presence and the digital twin view"
        why="Occupancy data here drives curfew exceptions, exam-day access rules, and space planning."
        contextLabel="Live campus presence and the digital twin view"
        statusSummary="Review current live campus presence and the digital twin view state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
        <PageHeader
          title="Occupancy & Twin"
          subtitle="Live campus presence and the digital twin view"
        />

        {/* Gate Monitor Console — KPIs + gate×role matrix + scan feed + anomalies */}
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="mb-3 text-sm font-semibold">Gate Monitor Console</h2>
          <p className="mb-4 text-xs text-text-muted">Live KPIs, gate × role presence matrix, recent scans, and open anomalies. Click any cell to drill down.</p>
          <GateMonitorConsole role="admin" />
        </section>

        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="mb-3 text-sm font-semibold">People Presence — backend-derived (taxonomy + uncategorized)</h2>
          <p className="mb-3 text-xs text-text-muted">Click any ring/bar/person; uncategorized people appear in the side-rail. Zero hardcoded filters.</p>
          <PresenceCommandCenter />
        </section>
        <WidgetBoundary title="Occupancy & Twin">
          <Tabs
            value={activeTab}
            onValueChange={(val) => {
              if (val) setActiveTab(val as "heatmap" | "digital-twin");
            }}
          >
            <Tabs.List className="border-b border-border gap-4 bg-transparent p-0 rounded-none">
              <Tabs.Tab
                value="heatmap"
                className={`pb-2 text-sm font-semibold border-b-2 transition-all ${
                  activeTab === "heatmap"
                    ? "border-action-success text-action-success"
                    : "border-transparent text-text-secondary"
                }`}
              >
                Live Presence Matrix
              </Tabs.Tab>
              <Tabs.Tab
                value="digital-twin"
                className={`pb-2 text-sm font-semibold border-b-2 transition-all ${
                  activeTab === "digital-twin"
                    ? "borderunit-c text-unit-c"
                    : "border-transparent text-text-secondary"
                }`}
              >
                2D Digital Twin Map
              </Tabs.Tab>
            </Tabs.List>

            <Tabs.Panel value="heatmap" className="pt-4">
              <OccupancyHeatmap />
            </Tabs.Panel>
            <Tabs.Panel value="digital-twin" className="pt-4">
              <CampusDigitalTwin />
            </Tabs.Panel>
          </Tabs>
        </WidgetBoundary>
      </div>
    
    

  );
}
