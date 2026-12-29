"use client";

import { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import { X, ShieldAlert, ShieldCheck, Clock, AlertTriangle, MapPin, User } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Student, Person, ExitReason } from "@/lib/types";
import { useAuthStore } from "@/stores/authStore";
import type { EntryButtonId, Recommendation } from "@/lib/operator-recommend";

interface ConfirmSheetProps {
  student: Student | null;
  recommendation: Recommendation | null;
  onConfirm: (direction: "IN" | "OUT", reason?: ExitReason, entryType?: "hosteller" | "day_scholar", buttonId?: EntryButtonId) => void;
  onCancel: () => void;
  /** ms before auto-confirm (null = manual only). */
  autoConfirmMs?: number | null;
  /** Current entry type from the operator store. */
  currentEntryType?: "hosteller" | "day_scholar" | null;
  /** Last out reason for context. */
  lastOutReason?: ExitReason | null;
  isOpen?: boolean;
}

/** Shape of /api/persons/:id response. */
interface PersonPayload {
  person: Person;
  campusStatus?: string;
  lastScan?: { direction: "IN" | "OUT"; timestamp: string; locationName?: string; reason?: string | null } | null;
  history?: Array<{ direction: "IN" | "OUT"; timestamp: string; locationName?: string; reason?: string | null }>;
}

/** One approved gate pass as returned by /api/permissions/approved. */
interface PassRow {
  id: string;
  ticket_number?: string;
  reason?: string | null;
  description?: string | null;
  from_date?: string | null;
  to_date?: string | null;
  status?: string;
  used_at?: string | null;
  allowed_location_ids?: string[] | null;
}

const EXIT_REASONS: Record<string, { label: string; reason: ExitReason }> = {
  daily_outing: { label: "Daily Outing", reason: "daily_outing" },
  day_pass: { label: "Day Pass", reason: "day_pass" },
  home_out: { label: "Home Out", reason: "home_out" },
  day_scholar_out: { label: "Day Scholar Out", reason: "day_scholar_out" },
  emergency: { label: "Emergency", reason: "emergency" },
  special_leave: { label: "Special Leave", reason: "special_leave" },
};

const ENTRY_BUTTON_LABELS: Record<EntryButtonId, string> = {
  return_to_hostel: "Return to Hostel",
  home_in: "Home In",
  day_scholar_in: "Day Scholar In",
};

export function ConfirmSheet({
  student,
  recommendation,
  onConfirm,
  onCancel,
  autoConfirmMs = null,
  isOpen = true,
}: ConfirmSheetProps) {
  const [person, setPerson] = useState<PersonPayload | null>(null);
  const [personLoading, setPersonLoading] = useState(false);

  // ── Fetch the person's full record (identity + last gate event) ──────
  useEffect(() => {
    if (!student || !isOpen) return;
    let cancelled = false;
    const load = async () => {
      setPersonLoading(true);
      try {
        const auth = useAuthStore.getState();
        const headers: Record<string, string> = {};
        if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
        if (auth.user?.currentSessionToken) headers["X-Session-Token"] = auth.user.currentSessionToken;
        const idParam = encodeURIComponent((student as Person).uniqueId || student.roll || "");
        const res = await fetch(`/api/persons/${idParam}`, { headers });
        const json = await res.json().catch(() => null);
        if (cancelled) return;
        if (res.ok && json?.success) setPerson(json.data as PersonPayload);
      } catch {
        // Non-fatal: fall back to the student object we already have.
      } finally {
        if (!cancelled) setPersonLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [student, isOpen]);

  // ── Pass details: fetch approved gate passes for the scanned person ─────
  const [passes, setPasses] = useState<PassRow[]>([]);
  const [passLoading, setPassLoading] = useState(false);
  const [passOpen, setPassOpen] = useState(false);

  useEffect(() => {
    if (!student || !isOpen) return;
    let cancelled = false;
    const load = async () => {
      setPassLoading(true);
      try {
        const auth = useAuthStore.getState();
        const headers: Record<string, string> = {};
        if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
        if (auth.user?.currentSessionToken) headers["X-Session-Token"] = auth.user.currentSessionToken;
        const idParam = encodeURIComponent((student as Person).uniqueId || student.roll || "");
        const res = await fetch(`/api/permissions/approved?roll=${encodeURIComponent(idParam)}`, { headers, cache: "no-store" });
        const json = await res.json().catch(() => null);
        if (cancelled) return;
        if (res.ok && json?.success) setPasses(json.data as PassRow[]);
      } catch {
        // Non-fatal — pass view is advisory, never blocks the scan.
      } finally {
        if (!cancelled) setPassLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [student, isOpen]);

  // Pass state summary used by the pass-status banner.
  const activePass =
    passes.find((p) => p.to_date && new Date(p.to_date).getTime() >= Date.now()) ?? null;
  const expiredPass = !activePass && passes.length > 0;
  const [countdown, setCountdown] = useState<number | null>(null);
  useEffect(() => {
    if (!autoConfirmMs || autoConfirmMs <= 0 || !student || !recommendation) return;
    if (student.flagStatus) return; // flagged → never auto-confirm
    const t = setTimeout(() => {
      setCountdown(null);
      onConfirm(
        recommendation.direction,
        recommendation.reason ?? undefined,
        recommendation.entryType ?? undefined,
        recommendation.entryButton ?? undefined,
      );
    }, autoConfirmMs);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoConfirmMs, student, recommendation]);

  if (!student || !isOpen) return null;

  const flagged = Boolean(student.flagStatus);
  const rec = recommendation;
  // Show only the recommended direction's CTA; show alternatives only when
  // the engine is uncertain (confidence < 0.7) or reconciliation is needed.
  const showAlternatives =
    rec ? (rec.confidence < 0.7 || rec.reconciliationRequired) && rec.alternatives.length > 0 : false;

  const personName = person?.person?.fullName || (student as Person).name || student.name || "Unknown";
  const personRoll = person?.person?.uniqueId || (student as Person).roll || student.roll;
  const campusStatus = person?.campusStatus ?? null;
  const lastGateEvent = person?.lastScan ?? null;
  const statusLabel = campusStatus === "IN" ? "On campus" : campusStatus === "OUT" ? "Off campus" : "Status unknown";

  const dirLabel = rec?.direction === "IN" ? "Entry (IN)" : "Exit (OUT)";
  const primaryCtaLabel = rec
    ? rec.entryButton
      ? ENTRY_BUTTON_LABELS[rec.entryButton]
      : rec.direction === "OUT" && rec.reason
        ? EXIT_REASONS[rec.reason]?.label ?? "Exit"
        : dirLabel
    : "Confirm";

  // CTA color follows direction: IN = green, OUT = amber.
  const ctaClass =
    rec?.direction === "IN"
      ? "bg-action-success hover:bg-action-success"
      : "bg-action-warning hover:bg-action-warning";

  const handlePrimary = useCallback(() => {
    if (!rec) return;
    onConfirm(rec.direction, rec.reason ?? undefined, rec.entryType ?? undefined, rec.entryButton ?? undefined);
  }, [onConfirm, rec]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40"
      onClick={onCancel}
      aria-hidden="true"
    >
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-2xl border-t border-border bg-bg-surface shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Scan confirmation"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Handle bar */}
        <div className="flex justify-center pt-3 pb-2">
          <div className="h-1.5 w-12 rounded-full bg-border" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-sm font-bold text-text-primary">Confirm Scan</h2>
          <button
            type="button"
            onClick={onCancel}
            className="flex size-11 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            aria-label="Cancel"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
          {/* Flag banner */}
          {flagged && (
            <div className="flex items-start gap-2 rounded-lg border border-action-danger/30 bg-action-danger/10 px-3 py-2 text-action-danger">
              <ShieldAlert className="size-4 shrink-0 mt-0.5" aria-hidden />
              <span className="text-xs leading-snug">
                <span className="font-extrabold uppercase tracking-wide">{student.flagStatus}</span>
                <span className="opacity-80"> — verify before releasing.</span>
              </span>
            </div>
          )}

          {/* Reconciliation banner (direction guessed from stale state) */}
          {rec?.reconciliationRequired && (
            <div className="flex items-start gap-2 rounded-lg border border-action-warning/30 border-l-2 border-l-action-warning bg-action-warning/10 px-3 py-2 text-action-warning">
              <AlertTriangle className="size-4 shrink-0 mt-0.5" aria-hidden />
              <span className="text-xs leading-snug">
                Direction is inferred from stale or missing scan history. Confirm the correct entry/exit before recording.
              </span>
            </div>
          )}

          {/* Gate-pass availability for pass-gated exits (home_out etc.) */}
          {(rec && rec.passStatus !== "not_required" && rec.passNote) || passes.length > 0 ? (
            <div
              className={`rounded-lg border border-l-2 px-3 py-2 ${
                activePass
                  ? "border-action-success/30 border-l-action-success bg-action-success/10 text-action-success"
                  : "border-action-danger/30 border-l-action-danger bg-action-danger/10 text-action-danger"
              }`}
            >
              <div className="flex items-start gap-2">
                {activePass ? (
                  <ShieldCheck className="size-4 shrink-0 mt-0.5" aria-hidden />
                ) : (
                  <ShieldAlert className="size-4 shrink-0 mt-0.5" aria-hidden />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-snug">
                    <span className="font-bold">
                      {activePass
                        ? "Approved pass on file"
                        : expiredPass
                          ? "Pass on file is expired"
                          : "No approved gate pass on file"}
                    </span>
                    {rec && rec.passStatus !== "not_required" && rec.passNote ? <> — {rec.passNote}</> : null}
                  </p>
                  {/* Pass details toggle */}
                  {passes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPassOpen((v) => !v)}
                      className="mt-1 text-xs font-semibold underline underline-offset-2 hover:opacity-80"
                    >
                      {passOpen ? "Hide pass details" : `View pass details (${passes.length})`}
                    </button>
                  )}
                </div>
              </div>

              {/* Pass detail rows — ticket, reason, validity window, status */}
              {passOpen && (
                <div className="mt-2 space-y-2 border-t border-current/10 pt-2">
                  {passes.map((p) => {
                    const from = p.from_date ? new Date(p.from_date) : null;
                    const to = p.to_date ? new Date(p.to_date) : null;
                    const hoursLeft = to ? Math.max(0, Math.round((to.getTime() - Date.now()) / 3_600_000)) : null;
                    const passExpired = to ? to.getTime() < Date.now() : false;
                    return (
                      <div
                        key={p.id}
                        className={`rounded-lg border px-2.5 py-2 ${
                          passExpired || p.used_at
                            ? "border-border bg-bg-elevated opacity-70"
                            : "border-action-success/30 bg-action-success/5"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold">
                            {p.ticket_number ?? p.id.slice(0, 8)}
                          </span>
                          <span
                            className={`rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${
                              p.used_at
                                ? "border-border text-text-muted"
                                : passExpired
                                  ? "border-action-danger/40 text-action-danger"
                                  : "border-action-success/40 text-action-success"
                            }`}
                          >
                            {p.used_at ? "USED" : passExpired ? "EXPIRED" : p.status ?? "APPROVED"}
                          </span>
                        </div>
                        <p className="mt-1 text-xs">
                          <span className="font-semibold">{(p.reason ?? "").replace(/_/g, " ")}</span>
                          {p.description ? <span className="text-text-muted"> · {p.description}</span> : null}
                        </p>
                        {from && to ? (
                          <p className="mt-1 text-[11px] text-text-secondary">
                            {from.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                            {" → "}
                            {to.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                            {passExpired ? null : hoursLeft !== null ? (
                              <span className="font-bold text-text-primary"> · {hoursLeft}h left</span>
                            ) : null}
                          </p>
                        ) : null}
                        {p.allowed_location_ids && p.allowed_location_ids.length > 0 ? (
                          <p className="mt-1 text-[10px] text-text-muted">
                            Gated: {p.allowed_location_ids.length} location{p.allowed_location_ids.length > 1 ? "s" : ""}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {/* Person identity */}
          <div className="flex items-center gap-3">
            {student.photo ? (
              <img
                src={student.photo}
                alt={personName}
                width={48}
                height={48}
                className="size-12 shrink-0 rounded-xl border border-border object-cover"
              />
            ) : (
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-action-primary/10">
                <User className="size-5 text-action-primary" aria-hidden />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-bold text-text-primary">{personName}</p>
              <p className="truncate font-mono text-xs text-text-muted">{personRoll}</p>
              {campusStatus && (
                <span
                  className={cn(
                    "ml-0 mt-1 inline-block rounded-full border px-2 py-0.5 text-xs font-bold",
                    campusStatus === "IN"
                      ? "border-action-success/30 bg-action-success/10 text-action-success"
                      : "border-action-warning/30 bg-action-warning/10 text-action-warning"
                  )}
                >
                  {statusLabel}
                </span>
              )}
            </div>
          </div>

          {/* Person details (from /api/persons/:id) */}
          {person?.person && (
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg border border-border bg-bg-elevated px-3 py-2 text-xs">
              {person.person.department && (
                <DetailField label="Department" value={person.person.department} />
              )}
              {person.person.designation && (
                <DetailField label="Designation" value={person.person.designation} />
              )}
              {person.person.year != null && (
                <DetailField label="Year" value={String(person.person.year)} />
              )}
              {person.person.section && (
                <DetailField label="Section" value={person.person.section} />
              )}
              {person.person.hostelBlock && (
                <DetailField label="Hostel" value={person.person.hostelBlock} />
              )}
              {person.person.roomNumber && (
                <DetailField label="Room" value={String(person.person.roomNumber)} />
              )}
            </div>
          )}

          {/* Last gate event ("gate line") */}
          {lastGateEvent && (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-bg-elevated px-3 py-2 text-xs text-text-secondary">
              <MapPin className="size-3.5 shrink-0 text-text-muted" aria-hidden />
              <span>
                Last gate · {lastGateEvent.direction === "IN" ? "Entry" : "Exit"}
                {lastGateEvent.locationName ? ` · ${lastGateEvent.locationName}` : ""} ·{" "}
                {new Date(lastGateEvent.timestamp).toLocaleString()}
              </span>
            </div>
          )}

          {personLoading && (
            <p className="text-xs text-text-muted">Loading full details…</p>
          )}

          {/* ── Primary CTA: the single recommended action ───────────── */}
          {rec && (
            <button
              type="button"
              onClick={handlePrimary}
              className={cn(
                "flex min-h-14 w-full items-center justify-center gap-2 rounded-xl text-base font-extrabold text-white transition-transform active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                ctaClass,
              )}
            >
              {rec.direction === "IN" ? "Entry" : "Exit"} — {primaryCtaLabel}
            </button>
          )}

          {/* ── Alternatives only when the engine is uncertain ───────── */}
          {showAlternatives && rec && (
            <div className="grid grid-cols-2 gap-2">
              {rec.alternatives.map((alt) => (
                <button
                  key={alt.code}
                  type="button"
                  onClick={() =>
                    onConfirm(
                      alt.payload.direction,
                      alt.payload.reason,
                      alt.payload.entryType ?? undefined,
                      alt.payload.buttonId,
                    )
                  }
                  className="min-h-11 rounded-lg border border-border bg-bg-elevated px-2 text-xs font-medium text-text-primary transition-colors hover:bg-bg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  {alt.label}
                </button>
              ))}
            </div>
          )}

          {/* Auto-confirm countdown */}
          {autoConfirmMs && autoConfirmMs > 0 && (
            <div className="flex items-center justify-center gap-2 text-xs text-text-muted">
              <Clock className="size-3.5 animate-pulse" aria-hidden />
              Auto-confirming…
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-border p-4">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-12 w-full rounded-xl border border-border bg-bg-elevated py-3 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            Cancel
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] uppercase tracking-wide text-text-muted">{label}</p>
      <p className="truncate font-semibold text-text-primary">{value}</p>
    </div>
  );
}
