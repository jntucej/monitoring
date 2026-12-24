"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { DataTable } from "@/components/ui/DataTable";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Plus, AlertCircle } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { getAuthHeaders } from "@/lib/utils";

type DeviceType = "gate_reader" | "cctv_camera" | "nvr" | "kiosk";

type DeviceRow = {
  id: string;
  device_id: string;
  device_type: DeviceType;
  manufacturer: string | null;
  model: string | null;
  firmware: string | null;
  ip_address: string | null;
  mac_address: string | null;
  gate_id: string | null;
  direction_config: string[];
  offline_buffering: boolean;
  registered_at: string;
  updated_at: string;
  capabilities: {
    network_reachable: boolean;
    onvif_supported: boolean | "UNKNOWN";
    onvif_profile: string | null;
    rtsp_available: boolean | "UNKNOWN";
    line_crossing_analytics: boolean | "UNKNOWN";
    tamper_detection: boolean | "UNKNOWN";
    face_recognition: boolean;
    discovered_at: string | null;
    updated_at: string | null;
  };
  health: {
    state: "online" | "offline" | "unknown";
    last_successful_event: unknown;
    buffered_event_count: number;
    network_reachable: boolean;
    recorded_at: unknown;
  } | undefined;
};

type ApiDevice = {
  id: string;
  device_id: string;
  device_type: DeviceType;
  manufacturer: string | null;
  model: string | null;
  firmware: string | null;
  ip_address: string | null;
  mac_address: string | null;
  gate_id: string | null;
  direction_config: string[];
  offline_buffering: boolean;
  registered_at: string;
  updated_at: string;
  capabilities: {
    network_reachable: boolean;
    onvif_supported: boolean | "UNKNOWN";
    onvif_profile: string | null;
    rtsp_available: boolean | "UNKNOWN";
    line_crossing_analytics: boolean | "UNKNOWN";
    tamper_detection: boolean | "UNKNOWN";
    face_recognition: boolean;
    discovered_at: string | null;
    updated_at: string | null;
  };
  health?: {
    state: "online" | "offline" | "unknown";
    last_successful_event: unknown;
    buffered_event_count: number;
    network_reachable: boolean;
    recorded_at: unknown;
  };
};

function toDeviceRow(d: ApiDevice): DeviceRow {
  return {
    id: d.id,
    device_id: d.device_id,
    device_type: d.device_type,
    manufacturer: d.manufacturer,
    model: d.model,
    firmware: d.firmware,
    ip_address: d.ip_address,
    mac_address: d.mac_address,
    gate_id: d.gate_id,
    direction_config: d.direction_config ?? [],
    offline_buffering: d.offline_buffering,
    registered_at: d.registered_at,
    updated_at: d.updated_at,
    capabilities: {
      network_reachable: d.capabilities.network_reachable ?? false,
      onvif_supported: d.capabilities.onvif_supported ?? "UNKNOWN",
      onvif_profile: d.capabilities.onvif_profile ?? null,
      rtsp_available: d.capabilities.rtsp_available ?? "UNKNOWN",
      line_crossing_analytics:
        d.capabilities.line_crossing_analytics ?? "UNKNOWN",
      tamper_detection: d.capabilities.tamper_detection ?? "UNKNOWN",
      face_recognition: d.capabilities.face_recognition === true,
      discovered_at: d.capabilities.discovered_at ?? null,
      updated_at: d.capabilities.updated_at ?? null,
    },
    health: d.health
      ? {
          state: d.health.state,
          last_successful_event: d.health.last_successful_event ?? null,
          buffered_event_count: d.health.buffered_event_count ?? 0,
          network_reachable: d.health.network_reachable ?? false,
          recorded_at: d.health.recorded_at ?? null,
        }
      : undefined,
  };
}

function capabilityCell(v: boolean | "UNKNOWN") {
  return v === "UNKNOWN" ? "UNKNOWN" : v ? "Yes" : "No";
}

function capabilityClass(v: boolean | "UNKNOWN") {
  if (v === "UNKNOWN") return "text-text-muted italic";
  return v ? "text-action-success" : "text-action-error";
}

export default function AdminDevicesPage() {
  const { addToast } = useToast();
  const [data, setData] = useState<DeviceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Register form state.
  const [registering, setRegistering] = useState(false);
  const [form, setForm] = useState({
    device_id: "",
    device_type: "gate_reader" as DeviceType,
    manufacturer: "",
    model: "",
    firmware: "",
    ip_address: "",
    mac_address: "",
    gate_id: "",
    direction_config: ["IN"] as ("IN" | "OUT")[],
    offline_buffering: false,
    notes: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        "/api/devices?include_health=true",
        { headers: getAuthHeaders(), cache: "no-store" },
      );
      if (!res.ok) {
        throw new Error(`Unable to load device inventory (${res.status})`);
      }
      const body = (await res.json()) as { devices: ApiDevice[]; total: number };
      setData((body.devices ?? []).map(toDeviceRow));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load devices";
      setError(msg);
      addToast({ title: "Device inventory load failed", message: msg, variant: "error" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegistering(true);
    try {
      const res = await fetch("/api/devices", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          device_type: form.device_type,
          direction_config: form.direction_config,
        }),
      });
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}));
        throw new Error(detail.error ?? `Registration failed (${res.status})`);
      }
      await res.json();
      setRegistering(false);
      setForm({
        device_id: "", device_type: "gate_reader", manufacturer: "", model: "",
        firmware: "", ip_address: "", mac_address: "", gate_id: "",
        direction_config: ["IN"] as ("IN" | "OUT")[], offline_buffering: false, notes: "",
      });
      addToast({ title: "Device registered", message: "Capabilities default to UNKNOWN until discovered.", variant: "success" });
      await load();
    } catch (err) {
      setRegistering(false);
      const msg = err instanceof Error ? err.message : "Registration failed";
      addToast({ title: "Registration failed", message: msg, variant: "error" });
    }
  };

  const columns = useMemo(() => [
    {
      header: "Device",
      accessor: (d: DeviceRow) => (
        <div className="text-sm font-medium">{d.device_id}</div>
      ),
      sticky: true,
    },
    {
      header: "Type",
      accessor: (d: DeviceRow) => <span className="text-xs capitalize">{d.device_type.replace("_", " ")}</span>,
    },
    {
      header: "Gate",
      accessor: (d: DeviceRow) => (
        <span className="text-xs text-text-muted">{d.gate_id ?? "—"}</span>
      ),
    },
    {
      header: "Direction",
      accessor: (d: DeviceRow) => (
        <span className="text-xs text-text-muted">{d.direction_config.join(",")}</span>
      ),
    },
    {
      header: "ONVIF",
      accessor: (d: DeviceRow) => (
        <span className={`text-xs font-medium ${capabilityClass(d.capabilities.onvif_supported)}`}>
          {capabilityCell(d.capabilities.onvif_supported)}
        </span>
      ),
    },
    {
      header: "RTSP",
      accessor: (d: DeviceRow) => (
        <span className={`text-xs font-medium ${capabilityClass(d.capabilities.rtsp_available)}`}>
          {capabilityCell(d.capabilities.rtsp_available)}
        </span>
      ),
    },
    {
      header: "Line crossing",
      accessor: (d: DeviceRow) => (
        <span className={`text-xs font-medium ${capabilityClass(d.capabilities.line_crossing_analytics)}`}>
          {capabilityCell(d.capabilities.line_crossing_analytics)}
        </span>
      ),
    },
    {
      header: "Face recog.",
      accessor: () => (
        <span className="text-xs font-medium text-text-muted italic">Off</span>
      ),
    },
    {
      header: "Health",
      accessor: (d: DeviceRow) => {
        const h = d.health;
        if (!h) return <span className="text-xs text-text-muted italic">unknown</span>;
        const cls =
          h.state === "online" ? "text-action-success" :
            h.state === "offline" ? "text-action-error" : "text-text-muted italic";
        return (
          <span className={`text-xs font-medium ${cls}`}>
            {h.state} {h.buffered_event_count > 0 ? `(${h.buffered_event_count} queued)` : ""}
          </span>
        );
      },
    },
  ], []);

  return (
    <div className="space-y-5">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Hardware inventory, capability report, and degraded-mode health"
        why="Every device capability is reported as UNKNOWN until actually discovered — nothing is ever fabricated. Face recognition is OFF by default."
        contextLabel="Gate device inventory & capability registry"
        statusSummary={data.length ? `${data.length} device(s) registered; ${data.filter((d) => d.health?.state === "online").length} online` : "No devices registered yet"}
        primaryAction={{ label: "Gate Config", href: "/admin/gates" }}
        secondaryAction={{ label: "Admin Overview", href: "/admin" }}
      />
      <PageHeader
        title="Devices — Hardware Inventory & Capability"
        subtitle="Register gate readers, CCTV cameras, NVRs, and kiosks; view discovered capability (UNKNOWN = not yet verified) and degraded-mode health."
      />
      <WidgetBoundary title="Device inventory">
        {loading ? (
          <PageLoading />
        ) : error ? (
          <div className="rounded-lg border border-action-error bg-action-error/5 p-4 text-sm text-action-error">
            <AlertCircle className="w-4 h-4 mr-2" /> {error}
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 mb-3">
              <DataTable
                columns={columns}
                data={data}
                emptyMessage="No devices registered"
                keyExtractor={(d) => d.id}
                mobileLayout="table"
                stickyFirstColumn
              />
              <div className="flex flex-col gap-2">
                <Button
                  onClick={() => setForm((p) => ({ ...p, device_id: "", manufacturer: "", model: "", ip_address: "", gate_id: "", direction_config: ["IN"] as ("IN" | "OUT")[] }))}
                  variant="secondary"
                  size="sm"
                >
                  <Plus className="w-4 h-4 mr-2" /> Register device
                </Button>
              </div>
            </div>
            <div className="rounded-lg border bg-bg-surface p-4">
              <form onSubmit={handleRegister} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-text-muted mb-1">Device ID</label>
                  <Input value={form.device_id} onChange={(e) => setForm({ ...form, device_id: e.target.value })} required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Type</label>
                  <Select
                    options={[
                      { value: "gate_reader", label: "Gate reader" },
                      { value: "cctv_camera", label: "CCTV camera" },
                      { value: "nvr", label: "NVR" },
                      { value: "kiosk", label: "Kiosk" },
                    ]}
                    value={form.device_type}
                    onChange={(v: string) => setForm({ ...form, device_type: v as DeviceType })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-muted mb-1">Gate ID</label>
                  <Input value={form.gate_id} onChange={(e) => setForm({ ...form, gate_id: e.target.value })} />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-text-muted mb-1">Manufacturer / Model</label>
                  <div className="flex gap-2">
                    <Input value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} placeholder="Manufacturer" />
                    <Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="Model" />
                  </div>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-text-muted mb-1">IP / MAC</label>
                  <div className="flex gap-2">
                    <Input value={form.ip_address} onChange={(e) => setForm({ ...form, ip_address: e.target.value })} placeholder="IP" />
                    <Input value={form.mac_address} onChange={(e) => setForm({ ...form, mac_address: e.target.value })} placeholder="MAC" />
                  </div>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-text-muted mb-1">Direction</label>
                  <div className="flex gap-2 items-center">
                    <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={form.direction_config.includes("IN")}
                        onChange={(e) => setForm({ ...form, direction_config: e.target.checked ? (["IN"] as ("IN" | "OUT")[]) : [] })}
                      />
                      IN
                    </label>
                    <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={form.direction_config.includes("OUT")}
                        onChange={(e) => {
                          const cur = form.direction_config;
                          const next: ("IN" | "OUT")[] = e.target.checked
                            ? cur.includes("IN")
                              ? ["IN", "OUT"]
                              : ["OUT"]
                            : (cur.filter((x) => x !== "OUT") as ("IN" | "OUT")[]);
                          setForm({ ...form, direction_config: next });
                        }}
                      />
                      OUT
                    </label>
                  </div>
                </div>
                <div className="md:col-span-2 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.offline_buffering}
                    onChange={(e) => setForm({ ...form, offline_buffering: e.target.checked })}
                  />
                  <label className="text-xs text-text-muted cursor-pointer">Supports offline buffering</label>
                </div>
                <div className="md:col-span-2 flex items-end">
                  <Button type="submit" disabled={registering} loading={registering}>
                    {registering ? "Registering…" : "Register"}
                  </Button>
                </div>
              </form>
              <p className="mt-2 text-xs text-text-muted italic">
                Capabilities default to UNKNOWN (onvif_supported, rtsp_available, line_crossing_analytics,
                tamper_detection) until discovered; face_recognition is OFF by default and never enabled
                automatically. Health state is "unknown" until the device reports a heartbeat.
              </p>
            </div>
          </>
        )}
      </WidgetBoundary>
      <DrillDownNav links={[
        { href: "/admin/gates", label: "Gate configuration" },
        { href: "/admin/overview", label: "Overview" },
        { href: "/admin/audit-logs", label: "Audit logs" },
      ]} />
    </div>
  );
}
