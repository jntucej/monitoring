"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useMemo } from "react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageHeader } from "@/components/admin/shared/PageHeader";

import { PageLoading } from "@/components/shared/LoadingStates";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import {
  Cpu,
  DoorOpen,
  Radio,
  MapPin,
  Clock,
  Lock,
  AlertCircle,
  Wifi,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
/* ── response shape (mirrors /api/admin/gate-device-configuration) ────────── */

interface GateSchedule {
  day_of_week: number;
  open_time: string;
  close_time: string;
  is_active: boolean;
}

interface GateRow {
  id: string;
  location_code: string;
  name: string;
  location: string;
  type: string;
  is_active: boolean;
  latitude: number | null;
  longitude: number | null;
  allowed_radius_meters: number | null;
  schedules: GateSchedule[];
}

interface DeviceVerification {
  device_type: string;
  enabled: boolean;
  scope: string;
  scope_id: string | null;
}

interface GateDeviceConfigData {
  gates: GateRow[];
  device_verification: DeviceVerification[];
  note?: string;
}

const DEVICE_LABELS: Record<string, string> = {
  thumb: "Thumbprint",
  face: "Face",
  barcode: "Barcode",
  qr: "QR Code",
};

const DAY_LABELS = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function AdminGateDeviceConfigurationInner() {
  const res = useApiResource<{ success: boolean; data: GateDeviceConfigData }>("/api/admin/gate-device-configuration", { ttlMs: 30_000 });

  usePolling(
    () => {
      clearCache("/api/admin/gate-device-configuration");
      return res.refresh();
    },
    { intervalMs: 60_000 }
  );

  const gates = res.data?.data?.gates ?? [];
  const deviceVerification = res.data?.data?.device_verification ?? [];
  const loading = res.loading && !res.data;

  const activeGates = useMemo(() => gates.filter((g) => g.is_active), [gates]);
  const totalScheduleEntries = useMemo(
    () => gates.reduce((sum, g) => sum + g.schedules.length, 0),
    [gates]
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Gate roster, schedules, and per-device settings"
        why="Changes to device pairing and firmware here take effect on the next scanner sync cycle."
        contextLabel="Gate roster, schedules, and per-device settings"
        statusSummary="Review current gate roster, schedules, and per-device settings state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
      <PageHeader
        title="Gate & Device Configuration"
        subtitle="Gate roster, schedules, and per-device settings"
      />
      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <WidgetBoundary title="Gate Roster">
          <div className="surface-card bg-bg-elevated p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-text-muted">
              <DoorOpen className="w-3.5 h-3.5 text-action-success" /> Gate Roster
            </div>
            <div className="mt-1.5 text-xl font-black text-white tabular-nums">
              {loading ? <span className="inline-block w-10 h-5 rounded bg-bg-elevated animate-pulse" /> : activeGates.length}
            </div>
            <p className="mt-0.5 text-xs text-text-muted">Active gates configured</p>
          </div>
        </WidgetBoundary>

        <WidgetBoundary title="Schedules">
          <div className="surface-card bg-bg-elevated p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-text-muted">
              <Clock className="w-3.5 h-3.5 text-action-primary" /> Schedule Entries
            </div>
            <div className="mt-1.5 text-xl font-black text-white tabular-nums">
              {loading ? <span className="inline-block w-10 h-5 rounded bg-bg-elevated animate-pulse" /> : totalScheduleEntries}
            </div>
            <p className="mt-0.5 text-xs text-text-muted">Gate opening windows defined</p>
          </div>
        </WidgetBoundary>

        <WidgetBoundary title="Devices">
          <div className="surface-card bg-bg-elevated p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-text-muted">
              <Cpu className="w-3.5 h-3.5 text-action-warning" /> Device Modes
            </div>
            <div className="mt-1.5 text-xl font-black text-white tabular-nums">
              {loading
                ? <span className="inline-block w-10 h-5 rounded bg-bg-elevated animate-pulse" />
                : deviceVerification.filter((dv) => dv.enabled).length}
            </div>
            <p className="mt-0.5 text-xs text-text-muted">Verification modes enabled</p>
          </div>
        </WidgetBoundary>
      </div>

      {/* Gate configuration cards */}
      <WidgetBoundary title="Gate Configuration">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="surface-card bg-bg-elevated p-4 space-y-2 animate-pulse">
                <div className="h-4 w-32 rounded bg-bg-elevated" />
                <div className="h-3 w-40 rounded bg-bg-elevated" />
                <div className="h-3 w-24 rounded bg-bg-elevated" />
              </div>
            ))
          ) : gates.length === 0 ? (
            <div className="surface-card col-span-full bg-bg-elevated p-8 text-center">
              <DoorOpen className="w-6 h-6 text-text-muted mx-auto mb-2" />
              <p className="text-sm text-text-muted">No gates configured yet.</p>
              <Link
                href="/admin/gates"
                className="mt-3 inline-block text-xs font-semibold text-action-success hover:text-action-success"
              >
                View gate telemetry →
              </Link>
            </div>
          ) : (
            gates.map((gate) => (
              <div
                key={gate.id}
                className={`rounded-xl border p-4 space-y-3 ${
                  gate.is_active
                    ? "bg-bg-elevated border-border"
                    : "bg-bg-surface/40 border-border/60 opacity-70"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-action-success shrink-0" />
                      <span className="truncate">{gate.name}</span>
                    </p>
                    <p className="text-xs text-text-muted">{gate.location_code} · {gate.location}</p>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-bold uppercase shrink-0 ${
                      gate.is_active ? "bg-emerald-500/15 text-action-success" : "bg-bg-elevated text-text-muted"
                    }`}
                  >
                    {gate.is_active ? "Active" : "Disabled"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="surface-card bg-bg-surface/60 p-2.5">
                    <p className="text-text-muted mb-0.5">Geofence</p>
                    <p className="text-text-secondary tabular-nums">
                      {gate.latitude != null && gate.longitude != null
                        ? `${gate.latitude.toFixed(4)}, ${gate.longitude.toFixed(4)}`
                        : "Not set"}
                    </p>
                  </div>
                  <div className="surface-card bg-bg-surface/60 p-2.5">
                    <p className="text-text-muted mb-0.5">Radius</p>
                    <p className="text-text-secondary tabular-nums">
                      {gate.allowed_radius_meters != null ? `${gate.allowed_radius_meters} m` : "Default"}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-text-muted mb-1.5 flex items-center gap-1">
                    <Clock className="size-3.5" /> Schedules
                  </p>
                  {gate.schedules.length === 0 ? (
                    <p className="text-xs text-text-muted">No schedule entries</p>
                  ) : (
                    <ul className="space-y-1">
                      {gate.schedules.slice(0, 4).map((s) => (
                        <li key={`${s.day_of_week}-${s.open_time}`} className="flex items-center gap-2 text-xs">
                          <span className="w-8 text-text-muted font-medium">{DAY_LABELS[s.day_of_week] || `D${s.day_of_week}`}</span>
                          <span className="text-text-secondary tabular-nums">
                            {s.open_time?.slice(0, 5)} – {s.close_time?.slice(0, 5)}
                          </span>
                          {!s.is_active && (
                            <span className="text-xs text-text-muted uppercase">off</span>
                          )}
                        </li>
                      ))}
                      {gate.schedules.length > 4 && (
                        <li className="text-xs text-text-muted">+{gate.schedules.length - 4} more</li>
                      )}
                    </ul>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </WidgetBoundary>

      {/* Device verification modes */}
      <WidgetBoundary title="Device Verification Modes">
        <div className="rounded-2xl border border-border bg-bg-elevated overflow-hidden">
          {loading ? (
            <div className="p-4 space-y-2">
              <div className="h-4 rounded bg-bg-elevated animate-pulse" />
              <div className="h-4 rounded bg-bg-elevated animate-pulse" />
            </div>
          ) : deviceVerification.length === 0 ? (
            <div className="p-8 text-center">
              <Radio className="w-6 h-6 text-text-muted mx-auto mb-2" />
              <p className="text-sm text-text-muted">No device verification modes configured.</p>
              <p className="mt-1 text-xs text-text-muted">Modes are provisioned by the platform team.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {deviceVerification.map((dv) => (
                <div key={dv.device_type} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {dv.enabled ? (
                      <Wifi className="w-4 h-4 text-action-success shrink-0" />
                    ) : (
                      <WifiOff className="w-4 h-4 text-text-muted shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">
                        {DEVICE_LABELS[dv.device_type] || dv.device_type}
                      </p>
                      <p className="text-xs text-text-muted">
                        Scope: {dv.scope === "global" ? "Campus-wide" : `${dv.scope}${dv.scope_id ? " (scoped)" : ""}`}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-bold uppercase shrink-0 ${
                      dv.enabled ? "bg-emerald-500/15 text-action-success" : "bg-bg-elevated text-text-muted"
                    }`}
                  >
                    {dv.enabled ? "Enabled" : "Disabled"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </WidgetBoundary>

      {/* Read-only notice */}
      <div className="surface-card bg-amber-500/[0.06] p-4 flex items-start gap-3">
        <Lock className="w-4 h-4 text-action-warning shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-action-warning flex items-center gap-1.5">
            Read-only view <AlertCircle className="w-3.5 h-3.5 opacity-70" />
          </p>
          <p className="mt-1 text-xs text-text-muted">
            Gate geofences, schedules and device verification modes are locked for admins — editing
            requires sysadmin access. Live hardware telemetry and operator assignments stay under the{" "}
            <Link href="/admin/gates" className="text-action-success hover:underline">Gates</Link> section.
          </p>
        </div>
      </div>
      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}

export default function AdminGateDeviceConfigurationPage() {
  return (
    
      <Suspense fallback={<PageLoading />}>
        <AdminGateDeviceConfigurationInner />
      </Suspense>
    
    

  );
}
