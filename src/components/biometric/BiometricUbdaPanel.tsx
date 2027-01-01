"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  UBDA_CAPABILITIES,
  UBDA_MODALITIES,
  UBDA_PROTOCOLS,
} from "@/lib/biometric/ubda";
import type {
  BiometricDevice,
  BiometricDeviceProtocol,
} from "@/lib/biometric/contracts/types";
import type { UbdaModality } from "@/lib/biometric/ubda";
import { biometricApi, formatWhen, statusTone } from "./api";

export interface UbdaOnboardInput {
  device_code: string;
  name: string;
  vendor: string;
  model: string;
  firmware_version?: string | null;
  protocol: BiometricDeviceProtocol;
  endpoint_ref?: string | null;
  modalities: UbdaModality[];
  capabilities: string[];
  gate_id?: string | null;
  simulated?: boolean;
}

export interface UbdaOnboardResult {
  device: BiometricDevice;
  compatibility_status: string;
}

export interface UbdaSnapshot {
  vocabularies: {
    capabilities: string[];
    modalities: string[];
    protocols: string[];
    compatibility_statuses: string[];
  };
  devices: Array<BiometricDevice & { compatibility_status: string }>;
}

export function BiometricUbdaPanel() {
  const [snapshot, setSnapshot] = useState<UbdaSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [onboarded, setOnboarded] = useState<UbdaOnboardResult | null>(null);

  const [deviceCode, setDeviceCode] = useState("");
  const [name, setName] = useState("");
  const [vendor, setVendor] = useState("");
  const [model, setModel] = useState("");
  const [firmware, setFirmware] = useState("");
  const [protocol, setProtocol] = useState<BiometricDeviceProtocol>("HTTP_REST");
  const [endpointRef, setEndpointRef] = useState("");
  const [selectedModalities, setSelectedModalities] = useState<UbdaModality[]>([]);
  const [selectedCapabilities, setSelectedCapabilities] = useState<string[]>([]);
  const [simulated, setSimulated] = useState(true);

  const load = useCallback(async () => {
    try {
      setSnapshot(await biometricApi<UbdaSnapshot>("/api/biometric/ubda"));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load UBDA registry");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 30_000);
    return () => clearInterval(timer);
  }, [load]);

  async function onboard(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOnboarded(null);
    try {
      const body: UbdaOnboardInput = {
        device_code: deviceCode.trim(),
        name: name.trim(),
        vendor: vendor.trim(),
        model: model.trim(),
        firmware_version: firmware.trim() || null,
        protocol,
        endpoint_ref: endpointRef.trim() || null,
        modalities: selectedModalities,
        capabilities: selectedCapabilities,
        simulated,
      };
      const result = await biometricApi<{
        device: BiometricDevice;
        device_secret: string;
        compatibility_status: string;
      }>("/api/biometric/devices", {
        method: "POST",
        body: JSON.stringify(body),
      });
      setOnboarded({
        device: result.device,
        compatibility_status: result.compatibility_status,
      });
      setDeviceCode("");
      setName("");
      setVendor("");
      setModel("");
      setFirmware("");
      setEndpointRef("");
      setSelectedModalities([]);
      setSelectedCapabilities([]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Onboarding failed");
    } finally {
      setBusy(false);
    }
  }

  function toggleModality(m: UbdaModality) {
    setSelectedModalities((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m],
    );
  }

  function toggleCapability(c: string) {
    setSelectedCapabilities((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c],
    );
  }

  if (loading && !snapshot) {
    return <p className="text-sm text-text-muted">Loading UBDA registry…</p>;
  }

  if (error && !snapshot) {
    return (
      <div role="alert" className="rounded-md border border-action-danger/30 bg-action-danger/10 p-3 text-sm text-action-danger">
        {error}
      </div>
    );
  }

  if (!snapshot) return null;

  const { vocabularies, devices } = snapshot;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-text-primary">
            Universal Biometric Device Adapter
          </h2>
          <p className="text-xs text-text-muted">
            Closed capability/protocol vocabularies and per-device compatibility
            status. Simulated devices are labeled; no hardware claim is made.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="surface-card rounded-lg border border-border bg-bg-surface p-3">
          <p className="text-xs font-medium uppercase text-text-muted">Protocols</p>
          <div className="mt-2 flex flex-wrap gap-1">
            {vocabularies.protocols.map((p) => (
              <span key={p} className="rounded bg-bg-elevated px-1.5 py-0.5 text-xs text-text-primary">
                {p}
              </span>
            ))}
          </div>
        </div>
        <div className="surface-card rounded-lg border border-border bg-bg-surface p-3">
          <p className="text-xs font-medium uppercase text-text-muted">Modalities</p>
          <div className="mt-2 flex flex-wrap gap-1">
            {vocabularies.modalities.map((m) => (
              <span key={m} className="rounded bg-bg-elevated px-1.5 py-0.5 text-xs text-text-primary">
                {m}
              </span>
            ))}
          </div>
        </div>
        <div className="surface-card rounded-lg border border-border bg-bg-surface p-3">
          <p className="text-xs font-medium uppercase text-text-muted">Capabilities</p>
          <p className="mt-2 text-xs text-text-muted">
            {vocabularies.capabilities.length} closed names. Unknown names are
            rejected at negotiation.
          </p>
        </div>
        <div className="surface-card rounded-lg border border-border bg-bg-surface p-3">
          <p className="text-xs font-medium uppercase text-text-muted">Compatibility</p>
          <div className="mt-2 flex flex-wrap gap-1">
            {vocabularies.compatibility_statuses.map((s) => (
              <span key={s} className="rounded bg-bg-elevated px-1.5 py-0.5 text-xs text-text-primary">
                {s}
              </span>
            ))}
          </div>
          <p className="mt-2 text-xs text-text-muted">
            <ShieldCheck className="mr-1 inline h-3 w-3 text-action-primary" />
            No `UNIVERSALLY_COMPATIBLE` status exists.
          </p>
        </div>
      </div>

      <form
        onSubmit={onboard}
        className="surface-card grid gap-3 rounded-lg border border-border bg-bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Input label="Device code" value={deviceCode} onChange={(e) => setDeviceCode(e.target.value)} required placeholder="UBDA-NORTH-01" />
        <Input label="Display name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="North gate face terminal" />
        <Input label="Vendor" value={vendor} onChange={(e) => setVendor(e.target.value)} required placeholder="ACME Corp" />
        <Input label="Model" value={model} onChange={(e) => setModel(e.target.value)} required placeholder="FaceX-3000" />
        <Input label="Firmware version (optional)" value={firmware} onChange={(e) => setFirmware(e.target.value)} placeholder="1.2.3" />
        <label className="flex flex-col text-xs font-medium uppercase text-text-muted">
          Protocol
          <select
            value={protocol}
            onChange={(e) => setProtocol(e.target.value as BiometricDeviceProtocol)}
            className="mt-1 h-11 rounded-md border border-border bg-bg-surface px-3 text-sm normal-case text-text-primary"
          >
            {UBDA_PROTOCOLS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <Input label="Endpoint ref (opaque, no URL)" value={endpointRef} onChange={(e) => setEndpointRef(e.target.value)} placeholder="endpoint:site1-gate1" />
        <label className="flex items-center gap-2 text-xs font-medium uppercase text-text-muted">
          <input type="checkbox" checked={simulated} onChange={(e) => setSimulated(e.target.checked)} className="h-4 w-4 rounded border-border" />
          Mark as simulated
        </label>

        <div className="sm:col-span-2">
          <p className="mb-1 text-xs font-medium uppercase text-text-muted">Modalities</p>
          <div className="flex flex-wrap gap-1">
            {UBDA_MODALITIES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => toggleModality(m)}
                className={`rounded px-2 py-1 text-xs ${selectedModalities.includes(m) ? "bg-action-primary/15 text-action-primary" : "bg-bg-elevated text-text-muted"}`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="sm:col-span-2">
          <p className="mb-1 text-xs font-medium uppercase text-text-muted">Capabilities</p>
          <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
            {UBDA_CAPABILITIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => toggleCapability(c)}
                className={`rounded px-1.5 py-0.5 text-[11px] ${selectedCapabilities.includes(c) ? "bg-action-primary/15 text-action-primary" : "bg-bg-elevated text-text-muted"}`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-end">
          <Button type="submit" loading={busy} disabled={!deviceCode.trim() || !name.trim() || !vendor.trim() || !model.trim() || selectedModalities.length === 0 || selectedCapabilities.length === 0} className="w-full">
            Onboard device
          </Button>
        </div>
      </form>

      {onboarded && (
        <div className="rounded-md border border-action-primary/30 bg-action-primary/10 p-3 text-sm">
          <p className="font-semibold text-text-primary">
            Device <span className="font-mono">{onboarded.device.device_code}</span> onboarded as{" "}
            <span className="rounded-full px-2 py-0.5 text-xs font-medium bg-bg-elevated">
              {onboarded.compatibility_status}
            </span>
          </p>
          <p className="mt-1 text-xs text-text-muted">
            {onboarded.device.simulated
              ? "Simulated reference adapter — no hardware compatibility claim."
              : "Documentation-verified only; hardware validation still required before any compatibility claim."}
          </p>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-bg-elevated text-xs uppercase text-text-muted">
            <tr>
              <th className="p-3">Device</th>
              <th className="p-3">Protocol</th>
              <th className="p-3">Adapter</th>
              <th className="p-3">Modalities</th>
              <th className="p-3">Capabilities</th>
              <th className="p-3">Status</th>
              <th className="p-3">Last seen</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {devices.map((device) => (
              <tr key={device.id}>
                <td className="p-3">
                  <p className="font-medium text-text-primary">{device.name}</p>
                  <p className="font-mono text-xs text-text-muted">{device.device_code}</p>
                  {device.simulated && (
                    <span className="mt-1 inline-block rounded bg-action-warning/15 px-1.5 py-0.5 text-xs text-action-warning">
                      Simulated — no hardware claim
                    </span>
                  )}
                </td>
                <td className="p-3 text-xs text-text-muted">{device.protocol ?? "—"}</td>
                <td className="p-3 font-mono text-xs text-text-muted">{device.adapter_id ?? "—"}</td>
                <td className="p-3 text-xs text-text-muted">
                  {device.modalities?.length ? device.modalities.join(", ") : "—"}
                </td>
                <td className="p-3 text-xs text-text-muted">
                  {device.capabilities?.length ? device.capabilities.length : 0}
                </td>
                <td className="p-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusTone(device.compatibility_status)}`}>
                    {device.compatibility_status}
                  </span>
                </td>
                <td className="p-3 text-xs text-text-muted">{formatWhen(device.last_seen_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-text-muted">
        Onboarding a new manufacturer only requires a new Rust `AdapterPlugin`
        under `services/biometric-gateway/src/adapters/` plus this contract —
        no CEJOS authorization, identity, storage or UI changes. See{" "}
        <code className="rounded bg-bg-elevated px-1 font-mono">docs/ubda-vendor-onboarding.md</code>.
      </p>
    </div>
  );
}
