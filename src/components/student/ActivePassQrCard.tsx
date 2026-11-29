"use client";

import { useEffect, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Clock, QrCode, WifiOff, Info, Check } from "lucide-react";
import { useCatalog } from "@/hooks/useCatalog";
import type { StudentState } from "@/hooks/useStudentState";

/**
 * ActivePassQrCard — the pinned, offline-first outing pass card.
 *
 * Renders the active gate pass QR (from /api/student/state) with a live
 * curfew countdown driven by deadlineWatchDueAt. The QR token is persisted
 * to localStorage so the pass still renders on a weak hostel-gate network.
 *
 * Privacy: only the student's own pass + a static QR token — no GPS, no
 * geofence, no biometric reader state.
 */

const LS_KEY = "student_active_pass_qr";

export interface ActivePassQrCardProps {
  state: StudentState;
}

function usePassPersistence(state: StudentState) {
  const p = state.gate.activePass;
  if (p) {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ ...p, savedAt: Date.now() }));
    } catch { /* storage full / SSR — best-effort */ }
  }
  return p;
}

function useCountdown(dueAt: string | null): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  if (!dueAt) return "";
  const ms = new Date(dueAt).getTime() - now;
  if (ms <= 0) return "Overdue";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
}

export function ActivePassQrCard({ state }: ActivePassQrCardProps) {
  const { catalog } = useCatalog();

  // Resolve the live pass (with an offline localStorage fallback). Kept as
  // a plain function so the hook list below is unconditional; localStorage
  // reads are wrapped in try/catch for SSR safety.
  const activePass = usePassPersistence(state);
  type PassLike = NonNullable<StudentState["gate"]["activePass"]>;
  const [cachedPass, setCachedPass] = useState<PassLike | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as PassLike;
      // Only promote the cached copy into state on a timer tick so the
      // setState never fires synchronously during the commit phase.
      const id = setTimeout(
        () => {
          if (new Date(parsed.to).getTime() > Date.now()) setCachedPass(parsed);
        },
        0,
      );
      return () => clearTimeout(id);
    } catch { /* ignore malformed cache */ }
  }, []);

  const pass = activePass ?? cachedPass;

  // Hooks must stay unconditional (rules-of-hooks): compute the due date
  // even when there is no pass so useCountdown is called every render.
  const due = pass ? pass.deadlineWatchDueAt ?? pass.to : null;
  const countdown = useCountdown(due);

  if (!pass) return null;

  // 5-step authorization chain — the reference's governance_matrix stepper.
  // Roles are the catalog's approval flow when configured, otherwise the
  // default JJR23 chain (no institutional constant hardcoding: the labels
  // mirror config_pass_types.approvalFlow when present).
  const flow =
    catalog?.passTypes?.find((pt) => pt.code)?.approvalFlow ??
    "STUDENT_REQUEST > PARENT_CLEARANCE > DEPUTY_WARDEN > CHIEF_WARDEN > BIOMETRIC_GATE_EXIT";
  const steps = flow
    .split(">")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((label) => {
      const key = label.toLowerCase().replace(/[^a-z0-9]+/g, "_");
      return { key, label };
    });
  const currentIdx = Math.min(
    Math.max(pass.approvalStep - 1, 0),
    steps.length - 1,
  );

  return (
    <Card className="w-full border-sky-500/40 bg-sky-50/40">
      <CardHeader>
        <div className="flex w-full items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <QrCode className="h-4 w-4 text-sky-600" />
            Active Pass — {pass.reason || "Gate Pass"}
          </CardTitle>
          <Badge variant="dayout" dot={false}>
            {pass.status.replace(/_/g, " ")}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Non-blocking hardware reconciliation notice (reference hostel view) */}
        {state.gate.anomalyTag && (
          <div className="flex items-start gap-3 rounded-xl border border-sky-300 bg-sky-50 p-3.5">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
            <div className="text-xs">
              <p className="font-semibold text-sky-900">
                Non-Blocking Gate Reconciliation
              </p>
              <p className="mt-0.5 text-sky-700">{state.gate.anomalyTag}</p>
            </div>
          </div>
        )}

        <div className="flex items-start gap-4">
          <div className="flex flex-col items-center gap-2">
            <QRCodeCanvas value={pass.qrCode || pass.id} size={96} />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-bg-elevated px-2.5 py-0.5 text-[11px] font-semibold text-text-secondary">
              <WifiOff className="h-3 w-3" />
              Offline copy cached
            </span>
          </div>
          <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              Curfew Deadline Watch
            </p>
            <p className="text-xl font-bold text-text-primary">{countdown}</p>
            <p className="text-xs text-text-secondary">
              {due ? new Date(due).toLocaleString("en-IN", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              }) : "—"}
              {" · "}
              1-minute sweep monitors return punch against the biometric gate.
            </p>
            <div className="flex items-center gap-1.5 text-xs text-text-secondary">
              <Clock className="h-4 w-4 shrink-0" />
              <span className="truncate">
                Flash this at the gate — offline copy is saved on this device.
              </span>
            </div>
          </div>
        </div>

        {/* 5-step authorization chain (governance_matrix) */}
        {steps.length > 1 && (
          <div>
            <p className="mb-3 text-xs font-semibold text-text-secondary">
              5-Step Authorization Chain (governance_matrix)
            </p>
            <div className="space-y-2.5">
              {steps.map((step, idx) => {
                const done = idx < currentIdx || pass.approvalStep >= steps.length;
                const isCurrent = idx === currentIdx && pass.approvalStep < steps.length;
                return (
                  <div
                    key={step.key}
                    className={`flex items-center justify-between rounded-xl border p-3 ${
                      done
                        ? "border-emerald-300 bg-emerald-50/40"
                        : isCurrent
                          ? "border-indigo-300 bg-indigo-50/40"
                          : "border-border opacity-60"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                          done
                            ? "bg-emerald-600 text-white"
                            : isCurrent
                              ? "bg-indigo-600 text-white"
                              : "bg-bg-elevated text-text-muted"
                        }`}
                      >
                        {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-text-primary">{step.label}</p>
                        <p className="text-[11px] text-text-muted">{step.key}</p>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-text-muted">
                      {done ? "Verified" : isCurrent ? "Ready at Gate" : "Pending"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
