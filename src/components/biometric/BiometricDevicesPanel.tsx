"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  BiometricDevice,
  BiometricDeviceHealth,
  BiometricDeviceStatus,
  BiometricGate,
} from "@/lib/biometric/contracts/types";
import { biometricApi, formatWhen, statusTone } from "./api";

const DEVICE_STATUSES: BiometricDeviceStatus[] = ["PENDING", "ACTIVE", "DISABLED", "REVOKED"];

export function BiometricDevicesPanel() {
  const [devices, setDevices] = useState<BiometricDevice[]>([]);
  const [gates, setGates] = useState<BiometricGate[]>([]);
  const [health, setHealth] = useState<BiometricDeviceHealth[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [issuedSecret, setIssuedSecret] = useState<{ deviceCode: string; secret: string } | null>(null);

  const [name, setName] = useState("");
  const [deviceCode, setDeviceCode] = useState("");
  const [gateId, setGateId] = useState("");
  const [status, setStatus] = useState<BiometricDeviceStatus>("ACTIVE");

  const load = useCallback(async () => {
    try {
      const [deviceData, gateData, healthData] = await Promise.all([
        biometricApi<{ devices: BiometricDevice[] }>("/api/biometric/devices"),
        biometricApi<{ gates: BiometricGate[] }>("/api/biometric/gates"),
        biometricApi<{ health: BiometricDeviceHealth[] }>("/api/biometric/health"),
      ]);
      setDevices(deviceData.devices);
      setGates(gateData.gates);
      setHealth(healthData.health);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load devices");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 15_000);
    return () => clearInterval(timer);
  }, [load]);

  async function provisionDevice(e: React.FormEvent) {
    e.preventDefault();
    setBusy("create");
    setError(null);
    try {
      const result = await biometricApi<{ device: BiometricDevice; device_secret: string }>(
        "/api/biometric/devices",
        {
          method: "POST",
          body: JSON.stringify({
            name,
            device_code: deviceCode.trim() || undefined,
            gate_id: gateId || null,
            status,
          }),
        },
      );
      setIssuedSecret({ deviceCode: result.device.device_code, secret: result.device_secret });
      setName("");
      setDeviceCode("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to provision device");
    } finally {
      setBusy(null);
    }
  }

  async function patchDevice(device: BiometricDevice, patch: Record<string, unknown>, label: string) {
    setBusy(`${label}:${device.id}`);
    setError(null);
    try {
      const result = await biometricApi<{ device: BiometricDevice; device_secret?: string }>(
        "/api/biometric/devices",
        {
          method: "PATCH",
          body: JSON.stringify({ device_id: device.id, ...patch }),
        },
      );
      if (result.device_secret) {
        setIssuedSecret({ deviceCode: result.device.device_code, secret: result.device_secret });
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update device");
    } finally {
      setBusy(null);
    }
  }

  const healthByDevice = new Map(health.map((item) => [item.device_id, item]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-text-primary">Biometric devices &amp; health</h2>
          <p className="text-xs text-text-muted">
            Separate from RFID / Gate Monitor devices. Secrets are shown once at provisioning or rotation.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-action-danger/30 bg-action-danger/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}

      {issuedSecret && (
        <div className="rounded-md border border-action-warning/40 bg-action-warning/10 p-3 text-sm">
          <p className="font-semibold text-text-primary">
            One-time credential for <span className="font-mono">{issuedSecret.deviceCode}</span>
          </p>
          <p className="mt-1 break-all rounded bg-bg-surface p-2 font-mono text-xs text-text-primary">
            {issuedSecret.secret}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void navigator.clipboard?.writeText(issuedSecret.secret)}
            >
              Copy secret
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setIssuedSecret(null)}>
              Dismiss
            </Button>
          </div>
          <p className="mt-2 text-xs text-text-muted">
            Copy this now. It is not retrievable again; store it in the gateway&apos;s secret manager.
          </p>
        </div>
      )}

      <form onSubmit={provisionDevice} className="surface-card grid gap-3 rounded-lg border border-border bg-bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="North gate terminal" />
        <Input label="Device code (optional)" value={deviceCode} onChange={(e) => setDeviceCode(e.target.value)} placeholder="BIO-NORTH-01" />
        <label className="flex flex-col text-xs font-medium uppercase text-text-muted">
          Gate
          <select
            value={gateId}
            onChange={(e) => setGateId(e.target.value)}
            className="mt-1 h-11 rounded-md border border-border bg-bg-surface px-3 text-sm normal-case text-text-primary"
          >
            <option value="">Unassigned</option>
            {gates.map((gate) => (
              <option key={gate.id} value={gate.id}>
                {gate.gate_code} — {gate.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col text-xs font-medium uppercase text-text-muted">
          Initial status
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as BiometricDeviceStatus)}
            className="mt-1 h-11 rounded-md border border-border bg-bg-surface px-3 text-sm normal-case text-text-primary"
          >
            {DEVICE_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <Button type="submit" loading={busy === "create"} disabled={!name.trim()} className="w-full">
            Provision device
          </Button>
        </div>
      </form>

      {loading ? (
        <p className="text-sm text-text-muted">Loading devices…</p>
      ) : devices.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-text-muted">
          <ShieldAlert className="mx-auto mb-2 h-5 w-5" />
          No biometric devices provisioned yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-bg-elevated text-xs uppercase text-text-muted">
              <tr>
                <th className="p-3">Device</th>
                <th className="p-3">Gate</th>
                <th className="p-3">Status</th>
                <th className="p-3">Health</th>
                <th className="p-3">Last seen</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {devices.map((device) => {
                const latest = healthByDevice.get(device.id);
                return (
                  <tr key={device.id}>
                    <td className="p-3">
                      <p className="font-medium text-text-primary">{device.name}</p>
                      <p className="font-mono text-xs text-text-muted">{device.device_code}</p>
                    </td>
                    <td className="p-3 text-xs text-text-muted">
                      <select
                        aria-label={`Gate assignment for ${device.device_code}`}
                        value={device.gate_id ?? ""}
                        disabled={busy === `gate:${device.id}`}
                        onChange={(e) =>
                          void patchDevice(
                            device,
                            { gate_id: e.target.value || null },
                            "gate",
                          )
                        }
                        className="h-8 rounded-md border border-border bg-bg-surface px-2 text-xs text-text-primary"
                      >
                        <option value="">Unassigned</option>
                        {gates.map((gate) => (
                          <option key={gate.id} value={gate.id}>
                            {gate.gate_code} — {gate.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusTone(device.status)}`}>
                        {device.status}
                      </span>
                    </td>
                    <td className="p-3 text-xs">
                      {latest ? (
                        <>
                          <span className={`rounded-full px-2 py-0.5 font-medium ${statusTone(latest.status)}`}>
                            {latest.status}
                          </span>
                          {latest.queue_depth !== null && (
                            <span className="ml-2 font-mono text-text-muted">q:{latest.queue_depth}</span>
                          )}
                        </>
                      ) : (
                        <span className="text-text-muted">No heartbeat</span>
                      )}
                    </td>
                    <td className="p-3 text-xs text-text-muted">{formatWhen(device.last_seen_at)}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        {device.status !== "ACTIVE" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busy === `active:${device.id}`}
                            onClick={() => void patchDevice(device, { status: "ACTIVE" }, "active")}
                          >
                            Activate
                          </Button>
                        )}
                        {device.status === "ACTIVE" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busy === `disable:${device.id}`}
                            onClick={() => void patchDevice(device, { status: "DISABLED" }, "disable")}
                          >
                            Disable
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          loading={busy === `rotate:${device.id}`}
                          onClick={() => void patchDevice(device, { rotate_credential: true }, "rotate")}
                        >
                          Rotate secret
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
