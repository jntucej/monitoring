"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

import { Suspense, useCallback, useEffect, useState } from "react";
import { OperatorWidgetBoundary } from "@/components/operator/shared/OperatorWidgetBoundary";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";

import { useAuthStore } from "@/stores/authStore";
import { usePolling } from "@/hooks/usePolling";
import { getAuthHeaders } from "@/lib/utils";
import {
  Loader2,
  Wrench,
  Moon,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";

type GateMode = "OPEN" | "CURFEW" | "MAINTENANCE";

function ModeCard({

  label,
  description,
  icon: Icon,
  color,
  selected,
  disabled,
  onClick,
}: {
  mode: GateMode;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  selected: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || selected}
      className={`w-full min-h-11 text-left rounded-xl border p-4 transition-all ${
        selected
          ? `${color} border-current bg-current/10`
          : "border-border bg-bg-elevated hover:border-border"
      } ${disabled && !selected ? "opacity-40 cursor-not-allowed" : ""}`}
    >
      <div className="flex items-center gap-3">
        <Icon className={`w-4 h-4 shrink-0 ${selected ? "text-current" : "text-text-muted"}`} />
        <div className="min-w-0">
          <p className={`text-sm font-bold ${selected ? "text-current" : "text-text-primary"}`}>{label}</p>
          <p className={`text-xs mt-0.5 ${selected ? "text-current/80" : "text-text-muted"}`}>{description}</p>
        </div>
        {selected && <ShieldCheck className="w-4 h-4 shrink-0 ml-auto" />}
      </div>
    </button>
  );
}

function OperatorModeInner() {
  const user = useAuthStore((s) => s.user);
  const [mode, setMode] = useState<GateMode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pendingMode, setPendingMode] = useState<GateMode | null>(null);
  const [submitMsg, setSubmitMsg] = useState<string | null>(null);

  const loadMode = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/operator/mode", { headers: getAuthHeaders(), cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.success) {
        setMode(json.data?.mode || "OPEN");
      } else {
        setError(json.error?.message || "Could not load gate mode");
      }
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadMode(); }, [loadMode]);

  usePolling(loadMode, { intervalMs: 15_000, enabled: !!user });

  const handleSetMode = async (newMode: GateMode) => {
    if (newMode === mode) return;
    setSubmitting(true);
    setSubmitMsg(null);
    setError(null);
    try {
      const res = await fetch("/api/operator/mode", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ mode: newMode, reason: reason.trim() || undefined }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setMode(newMode);
        setSubmitMsg(`Gate mode set to ${newMode}.`);
        setReason("");
      } else {
        setError(json.error?.message || "Failed to set mode");
      }
    } catch {
      setError("Network error");
    } finally {
      setSubmitting(false);
    }
  };

  const modes: { mode: GateMode; label: string; description: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { mode: "OPEN", label: "Normal", description: "Routine scans allowed. No curfew or maintenance restrictions.", icon: ShieldCheck },
    { mode: "CURFEW", label: "Curfew", description: "Night curfew active. Override reason required for student exits.", icon: Moon },
    { mode: "MAINTENANCE", label: "Maintenance", description: "Scheduled maintenance in progress. Routine scans temporarily blocked.", icon: Wrench },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-5 py-6 min-w-0">
      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Manage gate operational states between standard scanning, curfew strictness, and maintenance"
        contextLabel="Terminal Operation Mode"
        statusTone={mode === "OPEN" ? "ok" : mode === "CURFEW" ? "warn" : mode === "MAINTENANCE" ? "critical" : "info"}
        statusPill={mode ?? "Loading"}
        statusSummary={
          mode
            ? `All gates are currently in ${mode} mode. Switching mode requires confirmation.`
            : "Switch terminal operational mode or review emergency perimeter lockdown protocols."
        }
        why="Changing operating mode alters validator constraints such as enforcing hostel curfew passes or locking barriers during maintenance."
        primaryAction={{ label: "Gate Desk", href: "/operator" }}
        secondaryAction={{ label: "Operator Announcements", href: "/operator/announcements" }}
      />
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-text-primary">Gate Mode</h2>
        <p className="text-xs text-text-muted mt-1 min-w-0">
          Change the gate operating mode. Active mode applies to all gates.
        </p>
      </div>

      {error && (
        <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger flex items-center gap-2 min-w-0">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span className="truncate">{error}</span>
          <button type="button" onClick={() => void loadMode()} className="ml-auto min-h-11 inline-flex items-center text-xs font-semibold hover:underline shrink-0">Retry</button>
        </div>
      )}

      {submitMsg && (
        <div className="surface-card bg-emerald-500/10 p-3 text-sm text-action-success min-w-0">
          {submitMsg}
        </div>
      )}

      <OperatorWidgetBoundary title="Current Mode">
        <div className="surface-card bg-bg-elevated p-4 min-w-0">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-text-muted min-w-0">
              <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none shrink-0" />
              Loading…
            </div>
          ) : mode ? (
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 text-action-primary shrink-0" />
              <div>
                <p className="text-sm font-bold text-text-primary">
                  {modes.find((m) => m.mode === mode)?.label || mode}
                </p>
                <p className="text-xs text-text-muted mt-0.5">
                  {modes.find((m) => m.mode === mode)?.description}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-text-muted">Unable to determine gate mode.</p>
          )}
        </div>
      </OperatorWidgetBoundary>

      <OperatorWidgetBoundary title="Change Mode">
        <div className="space-y-3 min-w-0">
          {modes.map((m) => (
            <ModeCard
              key={m.mode}
              mode={m.mode}
              label={m.label}
              description={m.description}
              icon={m.icon}
              color={
                m.mode === "OPEN" ? "text-action-success border-action-success"
                : m.mode === "CURFEW" ? "text-action-primary border-action-primary"
                : "text-action-warning border-action-warning"
              }
              selected={mode === m.mode}
              disabled={submitting}
              onClick={() => setPendingMode(m.mode)}
            />
          ))}
          {pendingMode && (
            <div className="surface-card bg-bg-surface p-4 space-y-3">
              <p className="text-xs font-semibold text-text-primary">
                Confirm switching all gates to <span className="text-action-warning">{pendingMode}</span> mode?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    const target = pendingMode;
                    setPendingMode(null);
                    void handleSetMode(target);
                  }}
                  className="min-h-11 rounded-lg bg-action-primary px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {submitting ? "Switching…" : `Confirm ${pendingMode}`}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingMode(null)}
                  className="min-h-11 rounded-lg bg-bg-elevated px-4 py-2 text-xs font-medium text-text-secondary"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="space-y-1.5 pt-2 min-w-0">
            <label htmlFor="mode-reason" className="text-xs font-semibold text-text-muted uppercase tracking-wide">
              Reason (optional)
            </label>
            <input
              id="mode-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Scheduled system update"
              disabled={submitting}
              className="surface-card w-full min-h-11 px-3 py-2.5 bg-bg-base text-sm text-text-primary placeholder-[var(--text-muted)] focus:ring-2 focus:ringfocus-ring outline-none disabled:opacity-50"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              const selected = modes.find((m) => m.mode === mode);
              if (selected) void handleSetMode(selected.mode);
            }}
            disabled={submitting || !mode}
            className="surface-card w-full min-h-11 inline-flex items-center justify-center bg-action-primary px-4 py-2.5 text-sm font-bold text-black hover:brightness-110 disabled:opacity-40 transition disabled:cursor-not-allowed"
          >
            {submitting ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                Applying…
              </span>
            ) : (
              "Apply Mode"
            )}
          </button>
        </div>
      </OperatorWidgetBoundary>
      <DrillDownNav links={ [
  { href: "/operator", label: "Home" },
] } />

    </div>
  );
}

export default function OperatorModePage() {
  return (
    <Suspense fallback={<OperatorPageLoading />}>
      <OperatorModeInner />
    </Suspense>
  );
}
