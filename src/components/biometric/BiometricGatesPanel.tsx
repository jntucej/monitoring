"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { BiometricControllerType, BiometricGate } from "@/lib/biometric/contracts/types";
import { biometricApi, statusTone } from "./api";

export function BiometricGatesPanel() {
  const [gates, setGates] = useState<BiometricGate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [gateCode, setGateCode] = useState("");
  const [name, setName] = useState("");
  const [controllerType, setControllerType] = useState<BiometricControllerType>("manual");
  const [requiredConfidence, setRequiredConfidence] = useState("0.85");
  const [reviewRequired, setReviewRequired] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await biometricApi<{ gates: BiometricGate[] }>("/api/biometric/gates");
      setGates(data.gates);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load gates");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 30_000);
    return () => clearInterval(timer);
  }, [load]);

  async function patchGate(gate: BiometricGate, patch: Record<string, unknown>, label: string) {
    setBusy(`${label}:${gate.id}`);
    setError(null);
    try {
      await biometricApi<{ gate: BiometricGate }>("/api/biometric/gates", {
        method: "PATCH",
        body: JSON.stringify({ gate_id: gate.id, ...patch }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update gate");
    } finally {
      setBusy(null);
    }
  }

  async function createGate(e: React.FormEvent) {
    e.preventDefault();
    setBusy("create");
    setError(null);
    try {
      const confidence = Number(requiredConfidence);
      await biometricApi<{ gate: BiometricGate }>("/api/biometric/gates", {
        method: "POST",
        body: JSON.stringify({
          gate_code: gateCode.trim(),
          name: name.trim(),
          controller_type: controllerType,
          required_confidence: Number.isFinite(confidence) ? confidence : 0.85,
          review_required: reviewRequired,
        }),
      });
      setGateCode("");
      setName("");
      setReviewRequired(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create gate");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-text-primary">Biometric gates</h2>
          <p className="text-xs text-text-muted">
            Configuration only. Physical links are optional logical references; no vendor protocol is assumed.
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

      <form onSubmit={createGate} className="surface-card grid gap-3 rounded-lg border border-border bg-bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5">
        <Input label="Gate code" value={gateCode} onChange={(e) => setGateCode(e.target.value)} required placeholder="BIO-NORTH-IN" />
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="North gate" />
        <label className="flex flex-col text-xs font-medium uppercase text-text-muted">
          Controller
          <select
            value={controllerType}
            onChange={(e) => setControllerType(e.target.value as BiometricControllerType)}
            className="mt-1 h-11 rounded-md border border-border bg-bg-surface px-3 text-sm normal-case text-text-primary"
          >
            <option value="manual">manual (queue only)</option>
            <option value="simulated">simulated (test adapter)</option>
          </select>
        </label>
        <Input
          label="Required confidence"
          type="number"
          min="0"
          max="1"
          step="0.01"
          value={requiredConfidence}
          onChange={(e) => setRequiredConfidence(e.target.value)}
        />
        <div className="flex flex-col justify-end gap-2">
          <label className="flex items-center gap-2 text-xs text-text-muted">
            <input
              type="checkbox"
              checked={reviewRequired}
              onChange={(e) => setReviewRequired(e.target.checked)}
            />
            Require manual review
          </label>
          <Button type="submit" loading={busy === "create"} disabled={!gateCode.trim() || !name.trim()}>
            Create gate
          </Button>
        </div>
      </form>

      {loading ? (
        <p className="text-sm text-text-muted">Loading gates…</p>
      ) : gates.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-text-muted">
          No biometric gates configured yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-bg-elevated text-xs uppercase text-text-muted">
              <tr>
                <th className="p-3">Gate</th>
                <th className="p-3">Controller</th>
                <th className="p-3">Confidence</th>
                <th className="p-3">Directions</th>
                <th className="p-3">Review</th>
                <th className="p-3">Status</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {gates.map((gate) => (
                <tr key={gate.id}>
                  <td className="p-3">
                    <p className="font-medium text-text-primary">{gate.name}</p>
                    <p className="font-mono text-xs text-text-muted">{gate.gate_code}</p>
                  </td>
                  <td className="p-3 text-xs text-text-muted">{gate.controller_type}</td>
                  <td className="p-3 font-mono text-xs">{gate.required_confidence.toFixed(2)}</td>
                  <td className="p-3 text-xs text-text-muted">{gate.allow_directions.join(", ")}</td>
                  <td className="p-3 text-xs text-text-muted">{gate.review_required ? "Required" : "No"}</td>
                  <td className="p-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusTone(gate.is_active ? "ACTIVE" : "DISABLED")}`}>
                      {gate.is_active ? "ACTIVE" : "INACTIVE"}
                    </span>
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy === `active:${gate.id}`}
                        onClick={() => void patchGate(gate, { is_active: !gate.is_active }, "active")}
                      >
                        {gate.is_active ? "Deactivate" : "Activate"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={busy === `review:${gate.id}`}
                        onClick={() => void patchGate(gate, { review_required: !gate.review_required }, "review")}
                      >
                        {gate.review_required ? "Disable review" : "Require review"}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
