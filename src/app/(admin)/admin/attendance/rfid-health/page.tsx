"use client";

import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { Cpu, Loader2, RefreshCw, CheckCircle2, AlertTriangle, Activity } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BiometricDevicesPanel } from "@/components/biometric/BiometricDevicesPanel";

interface GateRow {
  id: string;
  location_code: string;
  name: string;
  location: string;
  type: string;
  is_active: boolean;
  audience: string;
  created_at: string;
}

interface DeviceRow {
  id: string;
  device_type: string;
  enabled: boolean;
  scope: string;
  scope_id: string | null;
  created_at: string;
  updated_at: string;
}

interface Overview {
  gates: GateRow[];
  devices: DeviceRow[];
  items: DeviceRow[];
}

export default function AdminRfidHealthPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/gates/devices/overview", {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      setData(body.data as Overview);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load RFID health");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const gates = data?.gates ?? [];
  const devices = data?.devices ?? [];
  const activeGates = gates.filter((g) => g.is_active).length;
  const enabledDevices = devices.filter((d) => d.enabled).length;
  // Derive health from actual gate/device configuration rather than always
  // reporting OK. There is no live ingestion heartbeat in this endpoint.
  const hasConfiguration = gates.length > 0 || devices.length > 0;
  const health: "unconfigured" | "degraded" | "healthy" = !hasConfiguration
    ? "unconfigured"
    : gates.length === 0
      ? "degraded"
      : devices.length === 0
        ? "degraded"
        : activeGates === 0 || enabledDevices === 0
          ? "degraded"
          : "healthy";
  const healthLabel =
    health === "healthy" ? "OK" : health === "degraded" ? "CHECK" : "N/A";
  const healthTone =
    health === "healthy"
      ? "text-action-success"
      : health === "degraded"
        ? "text-action-warning"
        : "text-text-muted";
  const healthDetail =
    health === "healthy"
      ? `${activeGates}/${gates.length} gates active · ${enabledDevices}/${devices.length} devices enabled`
      : health === "degraded"
        ? activeGates === 0
          ? "No active gates"
          : enabledDevices === 0
            ? "No enabled devices"
            : "Incomplete reader setup"
        : "No gates or devices configured";

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4 pb-24">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Link href="/admin/attendance" className="text-text-muted hover:text-text-primary">
            <Cpu className="h-4 w-4 rotate-180" />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-text-primary">RFID &amp; Biometric ingestion health</h1>
            <p className="text-xs text-text-muted">Gate devices, readers and ingestion status (RFID + biometric, independent surfaces)</p>
          </div>
        </div>
        <Button size="sm" variant="secondary" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {error && !loading && (
        <div className="rounded-xl border border-action-danger/30 bg-action-danger/5 p-4 text-sm text-action-danger">
          {error}
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-[10px] text-text-muted uppercase tracking-wide">Gates</p>
            <p className="text-2xl font-bold tabular-nums text-text-primary mt-1">{gates.length}</p>
            <p className="text-[10px] text-action-success mt-1">{activeGates} active</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[10px] text-text-muted uppercase tracking-wide">Devices</p>
            <p className="text-2xl font-bold tabular-nums text-text-primary mt-1">{devices.length}</p>
            <p className="text-[10px] text-action-success mt-1">{enabledDevices} enabled</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[10px] text-text-muted uppercase tracking-wide">Reader types</p>
            <p className="text-2xl font-bold tabular-nums text-text-primary mt-1">
              {new Set(devices.map((d) => d.device_type)).size}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[10px] text-text-muted uppercase tracking-wide">Status</p>
            <p className={`text-2xl font-bold tabular-nums mt-1 flex items-center gap-1 ${healthTone}`}>
              <Activity className="h-5 w-5" /> {healthLabel}
            </p>
            <p className="text-[10px] text-text-muted mt-1">{healthDetail}</p>
          </CardContent>
        </Card>
      </div>

      {/* Gates table */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Cpu className="h-4 w-4" /> Gates
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading && gates.length === 0 ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}
            </div>
          ) : gates.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">No gates configured.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-text-muted border-b border-border">
                    <th className="py-2 pr-3 font-medium">Code</th>
                    <th className="py-2 pr-3 font-medium">Name</th>
                    <th className="py-2 pr-3 font-medium">Location</th>
                    <th className="py-2 pr-3 font-medium">Type</th>
                    <th className="py-2 pr-3 font-medium">Audience</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {gates.map((g) => (
                    <tr key={g.id} className="border-b border-border/50 hover:bg-bg-base/40">
                      <td className="py-2 pr-3 font-mono text-text-secondary">{g.location_code}</td>
                      <td className="py-2 pr-3 text-text-primary">{g.name}</td>
                      <td className="py-2 pr-3 text-text-muted">{g.location}</td>
                      <td className="py-2 pr-3 text-text-muted">{g.type}</td>
                      <td className="py-2 pr-3 text-text-muted">{g.audience}</td>
                      <td className="py-2">
                        <Badge className={`text-[10px] ${g.is_active ? "bg-action-success/10 text-action-success border border-action-success/25" : "bg-action-danger/10 text-action-danger border border-action-danger/25"}`}>
                          {g.is_active ? "ACTIVE" : "INACTIVE"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Devices table */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Activity className="h-4 w-4" /> Device verification settings
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading && devices.length === 0 ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}
            </div>
          ) : devices.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">No device settings configured.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-text-muted border-b border-border">
                    <th className="py-2 pr-3 font-medium">Type</th>
                    <th className="py-2 pr-3 font-medium">Scope</th>
                    <th className="py-2 pr-3 font-medium">Enabled</th>
                    <th className="py-2 font-medium">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {devices.map((d) => (
                    <tr key={d.id} className="border-b border-border/50 hover:bg-bg-base/40">
                      <td className="py-2 pr-3 text-text-primary font-medium">{d.device_type}</td>
                      <td className="py-2 pr-3 text-text-muted">{d.scope}{d.scope_id ? ` · ${d.scope_id}` : ""}</td>
                      <td className="py-2 pr-3">
                        {d.enabled ? (
                          <CheckCircle2 className="h-4 w-4 text-action-success" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-action-warning" />
                        )}
                      </td>
                      <td className="py-2 pr-3 text-text-muted tabular-nums">
                        {d.updated_at ? new Date(d.updated_at).toLocaleString() : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="mt-6 rounded-xl border border-border bg-bg-surface p-4">
        <div className="mb-3">
          <h2 className="text-base font-semibold text-text-primary">Biometric devices</h2>
          <p className="text-xs text-text-muted">
            Independent biometric module — device provisioning, health, and
            UBDA capability registry. Does not modify or gate the RFID flow above.
          </p>
        </div>
        <BiometricDevicesPanel />
      </div>
    </div>
  );
}
