"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { Loader2, Moon, ShieldCheck, Wrench } from "lucide-react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { useAuthStore } from "@/stores/authStore";
import { usePolling } from "@/hooks/usePolling";
import { getAuthHeaders } from "@/lib/utils";

type GateMode = "OPEN" | "CURFEW" | "MAINTENANCE";

interface ModeOption {
  mode: GateMode;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  toneClass: string;
}

const MODES: ModeOption[] = [
  {
    mode: "OPEN",
    label: "Normal",
    description: "Routine scans allowed. No curfew or maintenance restrictions.",
    icon: ShieldCheck,
    toneClass: "border-action-success/40 bg-action-success/10 text-action-success",
  },
  {
    mode: "CURFEW",
    label: "Curfew",
    description: "Night curfew active. Override reason required for student exits.",
    icon: Moon,
    toneClass: "border-action-info/40 bg-action-info/10 text-action-info",
  },
  {
    mode: "MAINTENANCE",
    label: "Maintenance",
    description: "Scheduled maintenance in progress. Routine scans temporarily blocked.",
    icon: Wrench,
    toneClass: "border-action-warning/40 bg-action-warning/10 text-action-warning",
  },
];

function ModeCard({
  label,
  description,
  icon: Icon,
  toneClass,
  selected,
  disabled,
  onClick,
}: {
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  toneClass: string;
  selected: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || selected}
      aria-pressed={selected}
      className={`flex min-h-14 w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
        selected
          ? toneClass
          : "border-border bg-bg-elevated hover:bg-bg-surface"
      } ${disabled && !selected ? "cursor-not-allowed opacity-40" : ""}`}
    >
      <Icon
        className={`mt-0.5 size-4 shrink-0 ${selected ? "" : "text-text-muted"}`}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-text-primary">{label}</span>
        <span className="mt-0.5 block text-xs text-text-muted">{description}</span>
      </span>
      {selected && (
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      )}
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
      const res = await fetch("/api/operator/mode", {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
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

  useEffect(() => {
    void loadMode();
  }, [loadMode]);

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

  const currentOption = mode ? MODES.find((m) => m.mode === mode) : null;

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Gate Mode"
        subtitle="Switch the gate operating mode between normal, curfew, and maintenance"
        breadcrumb={[{ label: "Operator", href: "/operator" }]}
        onRefresh={() => void loadMode()}
        refreshing={loading}
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Manage gate operational states between standard scanning, curfew strictness, and maintenance"
        contextLabel="Terminal Operation Mode"
        statusTone={
          mode === "OPEN"
            ? "ok"
            : mode === "CURFEW"
              ? "warn"
              : mode === "MAINTENANCE"
                ? "critical"
                : "info"
        }
        statusPill={mode ?? "Loading"}
        statusSummary={
          mode
            ? `All gates are currently in ${mode} mode. Switching mode requires confirmation.`
            : "Switch terminal operational mode or review emergency perimeter lockdown protocols."
        }
        why="Changing operating mode alters validator constraints such as enforcing hostel curfew passes or locking barriers during maintenance."
        primaryAction={{ label: "Gate Desk", href: "/operator" }}
        secondaryAction={{ label: "Notifications", href: "/operator/notifications" }}
      />

      {error && (
        <OperatorAlert
          tone="danger"
          action={
            <button
              type="button"
              onClick={() => void loadMode()}
              className={operatorButtonClass("secondary", "sm")}
            >
              Retry
            </button>
          }
        >
          {error}
        </OperatorAlert>
      )}

      {submitMsg && <OperatorAlert tone="success">{submitMsg}</OperatorAlert>}

      <OperatorCard title="Current mode" icon={ShieldCheck}>
        {loading ? (
          <div
            className="flex items-center gap-2 text-sm text-text-muted"
            role="status"
            aria-busy="true"
          >
            <Loader2
              className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            Loading…
          </div>
        ) : mode ? (
          <div className="flex items-start gap-3">
            <ShieldCheck
              className="mt-0.5 size-4 shrink-0 text-action-primary"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-text-primary">
                {currentOption?.label || mode}{" "}
                <span className="font-mono text-xs font-normal text-text-muted">({mode})</span>
              </p>
              <p className="mt-0.5 text-xs text-text-muted">{currentOption?.description}</p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-text-muted">Unable to determine gate mode.</p>
        )}
      </OperatorCard>

      <OperatorCard
        title="Change mode"
        description="Select a target mode, add an optional reason, then confirm"
      >
        <div className="space-y-3">
          <div className="space-y-2">
            {MODES.map((m) => (
              <ModeCard
                key={m.mode}
                label={m.label}
                description={m.description}
                icon={m.icon}
                toneClass={m.toneClass}
                selected={mode === m.mode}
                disabled={submitting}
                onClick={() => setPendingMode(m.mode)}
              />
            ))}
          </div>

          <div className="min-w-0 space-y-1.5">
            <label
              htmlFor="mode-reason"
              className="block text-xs font-semibold uppercase tracking-wide text-text-muted"
            >
              Reason (optional)
            </label>
            <input
              id="mode-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Scheduled system update"
              disabled={submitting}
              className="min-h-11 w-full rounded-lg border border-border bg-bg-base px-3 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring disabled:opacity-50"
            />
          </div>

          {pendingMode && (
            <div
              role="alertdialog"
              aria-label="Confirm gate mode change"
              className="space-y-3 rounded-xl border border-action-warning/30 bg-action-warning/10 p-4"
            >
              <p className="text-sm font-semibold text-text-primary">
                Switch all gates to{" "}
                <span className="font-mono text-action-warning">{pendingMode}</span> mode?
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    const target = pendingMode;
                    setPendingMode(null);
                    void handleSetMode(target);
                  }}
                  className={operatorButtonClass("primary", "md")}
                >
                  {submitting ? (
                    <>
                      <Loader2
                        className="size-4 animate-spin motion-reduce:animate-none"
                        aria-hidden="true"
                      />
                      Switching…
                    </>
                  ) : (
                    `Confirm ${pendingMode}`
                  )}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPendingMode(null)}
                  className={operatorButtonClass("secondary", "md")}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </OperatorCard>

      <DrillDownNav links={[{ href: "/operator", label: "Home" }]} />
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
