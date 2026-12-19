"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";


import React, { useState } from "react";
import { GateDeviceTracker, GateDevice } from "@/components/admin/GateDeviceTracker";
import { AlertCircle, Plus, CheckCircle2, Lock, Wrench, Moon, Check } from "lucide-react";
import Link from "next/link";
import { getAuthHeaders } from "@/lib/utils";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { EntityInspector } from "@/components/shared/EntityInspector";
import { gateInspection } from "@/components/shared/inspectionModels";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { AnalyticsChartCard } from "@/components/admin/shared/analytics/AnalyticsChartCard";

interface AdminGate {
  id: string;
  locationCode: string;
  gateCode: string; // legacy alias required by GateModel; mirrors locationCode
  name: string;
  location: string;
  type: string;
  isActive: boolean;
  audience: string | null;
  createdAt: string;
}

const SENTINEL_GATE_CODE = "UNKNOWN";

export default function AdminGatesPage() {
  const [devices, setDevices] = useState<GateDevice[]>([]);
  const [gates, setGates] = useState<AdminGate[]>([]);
  const [loadingDevices, setLoadingDevices] = useState<boolean>(true);
  const [loadingGates, setLoadingGates] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Gate Operations Mode state
  const [gateMode, setGateMode] = useState<"OPEN" | "CURFEW" | "MAINTENANCE">("OPEN");
  const [updatingMode, setUpdatingMode] = useState<boolean>(false);
  const [activeGate, setActiveGate] = useState<AdminGate | null>(null);

  /** Standardized inspection model for a gate (the registry). */
  const gateInspectionModel = activeGate ? gateInspection(activeGate) : null;

  const fetchGateMode = async () => {
    try {
      const res = await fetch("/api/operator/mode", { cache: "no-store" });
      const json = await res.json();
      if (json?.success && json?.data?.mode) {
        setGateMode(json.data.mode);
      }
    } catch {}
  };

  const handleSetGateMode = async (newMode: "OPEN" | "CURFEW" | "MAINTENANCE") => {
    if (newMode === gateMode || updatingMode) return;
    setUpdatingMode(true);
    try {
      const res = await fetch("/api/operator/mode", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ mode: newMode, reason: `Set to ${newMode} via Admin Console` }),
      });
      const json = await res.json();
      if (json?.success) {
        setGateMode(newMode);
      } else {
        setError(json?.error?.message || "Failed to update gate mode");
      }
    } catch {
      setError("Network error updating gate mode");
    } finally {
      setUpdatingMode(false);
    }
  };

  // Create form
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({ locationCode: "", name: "", location: "", type: "standard", audience: "all" });

  const fetchDevices = async () => {
    try {
      setLoadingDevices(true);
      const res = await fetch("/api/gate/devices", {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const data = await res.json();
      if (data?.success) {
        const devices = data.data?.devices ?? data.devices ?? (Array.isArray(data.data) ? data.data : []);
        setDevices(Array.isArray(devices) ? devices : []);
      } else {
        const msg = typeof data.error === "string" ? data.error : data.error?.message || "Failed to fetch gate telemetry";
        setError(msg);
      }
    } catch {
      setError("Network or server error loading gate telemetry");
    } finally {
      setLoadingDevices(false);
    }
  };

  const fetchGates = async () => {
    try {
      setLoadingGates(true);
      const res = await fetch("/api/admin/gates", {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const data = await res.json();
      if (data.success) {
        const rawGates = Array.isArray(data.data) ? data.data : (Array.isArray(data?.items) ? data.items : (Array.isArray(data?.data?.items) ? data.data.items : []));
        // Map the API response (location_code) into the AdminGate shape,
        // filling the legacy gateCode alias expected by GateModel.
        setGates(
          rawGates.map((g: Record<string, unknown>) => ({
            ...g,
            locationCode: (g.location_code ?? g.locationCode ?? g.gateCode ?? "") as string,
            gateCode: (g.location_code ?? g.locationCode ?? g.gateCode ?? "") as string,
          })) as AdminGate[]
        );
      } else {
        const msg = typeof data.error === "string" ? data.error : data.error?.message || "Failed to load gates";
        setError(msg);
      }
    } catch {
      setError("Network or server error loading gates");
    } finally {
      setLoadingGates(false);
    }
  };

  useLiveRefresh(fetchDevices, { intervalMs: 20000 /* R15: name this profile */ /* R15: name this profile */ });
  useLiveRefresh(fetchGates, { intervalMs: 30000 });
  useLiveRefresh(fetchGateMode, { intervalMs: 15000 });

  const createGate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/gates", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          locationCode: createForm.locationCode.trim(),
          name: createForm.name.trim() || createForm.locationCode.trim(),
          location: createForm.location.trim() || "Campus",
          type: createForm.type,
          audience: createForm.audience,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setCreateForm({ locationCode: "", name: "", location: "", type: "standard", audience: "all" });
        setShowCreate(false);
        await fetchGates();
      } else {
        setError(typeof data.error === "string" ? data.error : data.error?.message || "Failed to create gate");
      }
    } catch {
      setError("Network or server error creating gate");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Manage and monitor gates for campus operations."
        why="Use this view to troubleshoot scanner faults or review unusual movement patterns at one gate."
        contextLabel="Gates"
        statusSummary="Review current gates state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
      <AnalyticsChartCard
        label="Gate Activity"
        value={gates.length}
        hint="Active gates and device status"
        href="/admin/gates"
        data={gates.map((g) => ({ name: g.name, value: 1 }))}
        xKey="name"
        series={[{ key: "value", label: "Gates", color: "#3b82f6" }]}
        type="bar"
        allowedTypes={["bar", "pie", "radial"]}
      />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-text-primary">Gates</h1>
          <p className="text-sm text-text-muted">
            Manage gate roster, create gates, and monitor real-time terminal status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="surface-card flex items-center gap-2 px-3.5 py-2 min-h-11 bg-action-success hover:bg-action-success text-white text-xs font-bold shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          {showCreate ? "Hide Create Form" : "Create Gate"}
        </button>
      </div>

      {error && (
        <div className="surface-card p-4 bg-rose-500/10 text-action-danger text-sm flex items-center gap-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Campus Gate Operations Mode */}
      <WidgetBoundary title="Campus Gate Operations Mode">
        <div className="surface-card p-5 bg-bg-surface space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wider">
                Current Operating State
              </p>
              <div className="flex items-center gap-2 mt-1">
                <span
                  className={`px-3 py-1 text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 "OPEN" "text-action-success" "CURFEW" "text-action-warning" "text-action-danger" "OPEN" "text-action-success" "CURFEW" "text-action-warning" "text-action-danger"`}
                >
                  {gateMode === "OPEN" && <Check className="w-3.5 h-3.5" />}
                  {gateMode === "CURFEW" && <Moon className="w-3.5 h-3.5" />}
                  {gateMode === "MAINTENANCE" && <Wrench className="w-3.5 h-3.5" />}
                  {gateMode}
                </span>
                <span className="text-xs text-text-muted">
                  {gateMode === "OPEN" && "All campus gates operating normally. Scans allowed."}
                  {gateMode === "CURFEW" && "Night curfew active. Scans require supervisor override."}
                  {gateMode === "MAINTENANCE" && "Gate maintenance in progress. Routine scans paused."}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={updatingMode}
                onClick={() => handleSetGateMode("OPEN")}
                className={`px-3 py-2 min-h-11 text-xs font-bold transition flex items-center gap-1.5 "OPEN" "text-white "text-text-muted hover:text-text-primary" "OPEN" "text-white" "text-text-muted hover:text-text-primary"`}
              >
                <Check className="w-3.5 h-3.5" />
                Normal (OPEN)
              </button>
              <button
                type="button"
                disabled={updatingMode}
                onClick={() => handleSetGateMode("CURFEW")}
                className={`px-3 py-2 min-h-11 text-xs font-bold transition flex items-center gap-1.5 "CURFEW" "text-white "text-text-muted hover:text-text-primary" "CURFEW" "text-white" "text-text-muted hover:text-text-primary"`}
              >
                <Moon className="w-3.5 h-3.5" />
                Curfew
              </button>
              <button
                type="button"
                disabled={updatingMode}
                onClick={() => handleSetGateMode("MAINTENANCE")}
                className={`px-3 py-2 min-h-11 text-xs font-bold transition flex items-center gap-1.5 "MAINTENANCE" "text-white "text-text-muted hover:text-text-primary" "MAINTENANCE" "text-white" "text-text-muted hover:text-text-primary"`}
              >
                <Wrench className="w-3.5 h-3.5" />
                Maintenance
              </button>
            </div>
          </div>
        </div>
      </WidgetBoundary>

      {/* Create form */}
      {showCreate && (
        <WidgetBoundary title="Create Gate">
          <form onSubmit={createGate} className="surface-card p-5 bg-bg-surface space-y-4">
            <h2 className="font-bold text-sm text-text-primary">New Gate</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="block">
                <span className="text-xs font-semibold text-text-muted">Gate Code *</span>
                <input
                  value={createForm.locationCode}
                  onChange={(e) => setCreateForm({ ...createForm, locationCode: e.target.value })}
                  required
                  placeholder="e.g. G-MAIN"
                  className="surface-card mt-1 w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm text-text-primary outline-none focus:"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-text-muted">Name</span>
                <input
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder="Main Gate"
                  className="surface-card mt-1 w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm text-text-primary outline-none focus:"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-text-muted">Location</span>
                <input
                  value={createForm.location}
                  onChange={(e) => setCreateForm({ ...createForm, location: e.target.value })}
                  placeholder="Campus"
                  className="surface-card mt-1 w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm text-text-primary outline-none focus:"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-text-muted">Type</span>
                <select
                  value={createForm.type}
                  onChange={(e) => setCreateForm({ ...createForm, type: e.target.value })}
                  className="surface-card mt-1 w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm text-text-primary outline-none focus:"
                >
                  <option value="standard">standard</option>
                  <option value="staff">staff</option>
                  <option value="student">student</option>
                  <option value="emergency">emergency</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-text-muted">Audience</span>
                <select
                  value={createForm.audience}
                  onChange={(e) => setCreateForm({ ...createForm, audience: e.target.value })}
                  className="surface-card mt-1 w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm text-text-primary outline-none focus:"
                >
                  <option value="all">all</option>
                  <option value="staff">staff</option>
                  <option value="student">student</option>
                </select>
              </label>
            </div>
            <button
              type="submit"
              disabled={creating || !createForm.locationCode.trim()}
              className="surface-card px-4 py-2 min-h-11 bg-action-success hover:bg-action-success disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {creating ? "Creating..." : "Create Gate"}
            </button>
          </form>
        </WidgetBoundary>
      )}

      {/* Gate roster */}
      <WidgetBoundary title="Gate Roster">
        {loadingGates && gates.length === 0 ? (
          <PageLoading />
        ) : (
          <div className="overflow-x-auto bg-bg-surface border border-border">
            <table className="w-full text-xs text-left border-collapse min-w160">
              <thead>
                <tr className="border-b border-border text-text-muted uppercase tracking-wider font-semibold">
                  <th className="pb-3 px-4">Code</th>
                  <th className="pb-3 px-4">Name</th>
                  <th className="pb-3 px-4">Location</th>
                  <th className="pb-3 px-4">Type</th>
                  <th className="pb-3 px-4">Audience</th>
                  <th className="pb-3 px-4">Status</th>
                  <th className="pb-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {gates.length === 0 && !loadingGates ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-text-muted">
                      No gates found. Use the form above to create one.
                    </td>
                  </tr>
                ) : (
                  gates.map((g) => {
                    const isSentinel = g.locationCode.toUpperCase() === SENTINEL_GATE_CODE;
                    return (
                      <tr key={g.id} onClick={() => setActiveGate(g)}
                          className="hover:bg-bg-elevated/50 transition-colors cursor-pointer">
                        <td className="py-3 px-4 font-mono font-bold text-text-primary">
                          <span className="flex items-center gap-1.5">
                            {isSentinel && <Lock className="size-3.5 text-action-warning" />}
                            {g.locationCode}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-text-primary">{g.name}</td>
                        <td className="py-3 px-4 text-text-muted">{g.location}</td>
                        <td className="py-3 px-4 text-text-muted">{g.type}</td>
                        <td className="py-3 px-4 text-text-muted">{g.audience ?? "all"}</td>
                        <td className="py-3 px-4">
                          <span className={`inline-block px-2 py-0.5 text-xs font-bold "text-action-success" "text-action-danger" "text-action-success" "text-action-danger"`}>
                            {g.isActive ? "ACTIVE" : "INACTIVE"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-text-muted">
                          <Link
                            href={`/admin/gates/${g.id}`}
                            className="surface-card px-2.5 py-1 min-h-11 inline-flex items-center bg-bg-elevated text-xs font-semibold text-text-primary hover:bg-bg-base transition"
                          >
                            Details & Status
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </WidgetBoundary>

      <WidgetBoundary title="Gate Telemetry & Device Status">
        {loadingDevices && devices.length === 0 ? (
          <PageLoading />
        ) : (
          <GateDeviceTracker devices={devices} />
        )}
      </WidgetBoundary>

      <EntityInspector inspection={gateInspectionModel} onClose={() => setActiveGate(null)} />      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}
