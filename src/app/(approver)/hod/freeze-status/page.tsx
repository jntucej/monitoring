"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useApiResource } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Lock, Unlock, AlertTriangle, Shield, Clock } from "lucide-react";

interface FreezeState {
  frozen: boolean;
  frozenBy?: string;
  frozenAt?: string;
  reason?: string;
}

export function HodFreezeStatus() {
  const { data: campus } = useApiResource<{ data: FreezeState }>(
    "/api/admin/lockdown/state",
    { ttlMs: 15_000 },
  );

  const { data: visitors } = useApiResource<{ data: { frozen: boolean } }>(
    "/api/visitors/freeze",
    { ttlMs: 15_000 },
  );

  const campusFrozen = campus?.data?.frozen ?? false;
  const visitorFrozen = visitors?.data?.frozen ?? false;

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="View current freeze and lockdown state across campus."
        why="Know when movement is restricted so you can plan classes and gate access."
        contextLabel="Freeze & Lockdown Status"
        statusTone={campusFrozen ? "critical" : "info"}
        statusSummary={campusFrozen ? "Campus is in lockdown" : "No active lockdown"}
        primaryAction={{ label: "Dashboard", href: "/hod/dashboard" }}
        secondaryActions={[{ label: "Pulse", href: "/hod/pulse" }]}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              {campusFrozen ? <Lock className="h-4 w-4 text-rose-600" /> : <Unlock className="h-4 w-4 text-emerald-600" />}
              Campus Lockdown
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${campusFrozen ? "text-rose-600" : "text-emerald-600"}`}>
              {campusFrozen ? "ACTIVE" : "Cleared"}
            </div>
            {campusFrozen && campus?.data?.frozenBy && (
              <p className="text-xs text-text-muted mt-1">
                By {campus.data.frozenBy} at {campus.data.frozenAt}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Shield className="h-4 w-4 text-indigo-600" />
              Visitor Freeze
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${visitorFrozen ? "text-rose-600" : "text-emerald-600"}`}>
              {visitorFrozen ? "Frozen" : "Normal"}
            </div>
            <p className="text-xs text-text-muted mt-1">
              {visitorFrozen ? "Visitor intake is paused. No new check-ins." : "Visitor intake is operating normally."}
            </p>
          </CardContent>
        </Card>
      </div>

      {campusFrozen && (
        <Card className="border-rose-200 bg-rose-50">
          <div className="flex items-center gap-2 text-rose-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <div>
              <div className="text-sm font-semibold">Lockdown Active</div>
              <p className="text-xs">
                Gate movement is restricted. Students with passes are blocked.
                Review affected classes in <strong>Today's Schedule</strong>.
              </p>
            </div>
          </div>
        </Card>
      )}

      <p className="text-xs text-text-muted">
        Lockdown state is managed by admin/sysadmin. Use this page to monitor, not to override.
        To lift a lockdown, escalate through the <strong>Principal</strong> or <strong>Security</strong>.
      </p>
    <DrillDownNav links={[
  { href: "/hod/home", label: "Home" },
  { href: "/hod/approvals", label: "Approvals" },
  { href: "/hod/faculty/directory", label: "Faculty" },
  { href: "/hod/students", label: "Students" },
  { href: "/hod/classes", label: "Classes" }
]} />
</div>
  );
}

export default function HodFreezeStatusPage() {
  return <HodFreezeStatus />;
}
