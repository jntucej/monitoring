"use client";

/**
 * /movements/[id] — one gate movement / scan in full.
 *
 * Gate detail pages, the student profile's movement list, and the warden
 * consoles all render movement rows read-only. This is the "specific event"
 * surface a row drills into: who moved, which way, through which gate, at
 * what time, by which operator, whether it was manual or a correction, and
 * the correction chain around it.
 */
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Clock,
  DoorOpen,
  Fingerprint,
  Loader2,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import { GuardedPage } from "@/components/shared/GuardedPage";
import { AppLoadingScreen } from "@/components/shared/AppLoadingScreen";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { getAuthHeaders } from "@/lib/utils";

interface Movement {
  id: string;
  personId: string | null;
  personName: string | null;
  personRole: string | null;
  personUniqueId: string | null;
  personDepartment: string | null;
  direction: "IN" | "OUT";
  reason: string | null;
  gateId: string | null;
  locationName: string | null;
  operatorName: string | null;
  timestamp: string;
  isManual: boolean;
  isCorrection: boolean;
  correctionReason: string | null;
  originalLogId: string | null;
  eventType: string | null;
  verificationMethod: string | null;
  purposeCode: string | null;
  outcome: string | null;
  watchlistHit: boolean;
  curfewViolation: boolean;
  duplicateScan: boolean;
  photoUrl: string | null;
  subjectRef: string | null;
}

interface CorrectionRow {
  id: string;
  direction: string;
  reason: string | null;
  correction_reason: string | null;
  timestamp: string;
  operator_name: string | null;
}

function fmt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function MovementDetailInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const movementId = decodeURIComponent(String(params?.id ?? ""));

  const [movement, setMovement] = useState<Movement | null>(null);
  const [corrections, setCorrections] = useState<CorrectionRow[]>([]);
  const [original, setOriginal] = useState<CorrectionRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!movementId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/gate/scan/${encodeURIComponent(movementId)}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(
          (json?.error as { message?: string } | undefined)?.message ??
            `Could not load this movement (${res.status})`,
        );
      }
      setMovement(json.data.movement as Movement);
      setCorrections((json.data.corrections ?? []) as CorrectionRow[]);
      setOriginal((json.data.original ?? null) as CorrectionRow | null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this movement");
    } finally {
      setLoading(false);
    }
  }, [movementId]);

  useEffect(() => {
    void load();
  }, [load]);

  const inbound = movement?.direction === "IN";

  return (
    <GuardedPage
      allowedRoles={[
        "admin",
        "sysadmin",
        "supervisor",
        "principal",
        "vice_principal",
        "dean",
        "hod",
        "guardian",
        "parent",
        "operator",
      ]}
    >
      <div className="mx-auto max-w-4xl space-y-4 px-4 pb-10 pt-4 sm:px-6">
        <ContextSituationBar
          roleLabel="Gate Movement"
          purpose="Inspect a single gate scan and the corrections around it."
          why="A movement row is a summary; the detail confirms who moved, how, and whether it was manual, corrected, or flagged."
          contextLabel="Movement Record"
          statusTone={
            movement
              ? movement.curfewViolation || movement.watchlistHit
                ? "critical"
                : "info"
              : "info"
          }
          statusPill={movement ? (inbound ? "Entry" : "Exit") : "Loading"}
          statusSummary={
            movement
              ? `${movement.personName ?? "Unknown person"} · ${movement.locationName ?? "gate"} · ${fmt(movement.timestamp)}`
              : "Loading movement…"
          }
          primaryAction={{ label: "Gate records", href: "/admin/gates" }}
        />

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1 text-xs font-semibold text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back
          </button>
          {movement?.gateId && (
            <Link
              href={`/admin/gates/${encodeURIComponent(movement.gateId)}`}
              className="text-xs font-semibold text-action-primary hover:underline"
            >
              Open gate
            </Link>
          )}
        </div>

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-bg-surface p-6 text-sm text-text-muted">
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
            Loading movement…
          </div>
        ) : error || !movement ? (
          <div className="rounded-xl border border-border bg-bg-surface p-6">
            <p className="text-sm font-semibold text-action-danger">
              {error ?? "Movement not found"}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              The scan may have been removed, or it is outside your visibility.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <header
              className={`rounded-xl border p-5 ${
                movement.curfewViolation || movement.watchlistHit
                  ? "border-rose-500/40 bg-rose-500/5"
                  : "border-border bg-bg-surface"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                    inbound
                      ? "bg-emerald-500/15 text-action-success"
                      : "bg-sky-500/15 text-action-info"
                  }`}
                >
                  {inbound ? (
                    <ArrowDownLeft className="h-3 w-3" aria-hidden />
                  ) : (
                    <ArrowUpRight className="h-3 w-3" aria-hidden />
                  )}
                  {movement.direction}
                </span>
                {movement.isManual && (
                  <span className="rounded-full bg-[var(--bg-raised)] px-2 py-0.5 text-[11px] font-semibold text-text-muted">
                    Manual entry
                  </span>
                )}
                {movement.isCorrection && (
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-400">
                    Correction
                  </span>
                )}
                {movement.curfewViolation && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-400">
                    <ShieldAlert className="h-3 w-3" aria-hidden /> Curfew
                  </span>
                )}
                {movement.watchlistHit && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-400">
                    <ShieldAlert className="h-3 w-3" aria-hidden /> Watchlist
                  </span>
                )}
              </div>
              <h1 className="mt-2 text-xl font-bold text-text-primary sm:text-2xl">
                {movement.personName ?? "Unknown person"}{" "}
                <span className="text-text-muted">
                  {inbound ? "entered" : "exited"} {movement.locationName ?? "campus"}
                </span>
              </h1>
              <p className="mt-1 text-sm text-text-secondary">{fmt(movement.timestamp)}</p>
            </header>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <UserRound className="h-3.5 w-3.5" aria-hidden /> Person
                </div>
                <p className="mt-1 text-sm font-medium text-text-primary">
                  {movement.personName ?? "—"}
                </p>
                <p className="text-xs text-text-muted">
                  {[movement.personRole, movement.personUniqueId, movement.personDepartment]
                    .filter(Boolean)
                    .join(" · ") || "No identity on record"}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <DoorOpen className="h-3.5 w-3.5" aria-hidden /> Gate
                </div>
                <p className="mt-1 text-sm font-medium text-text-primary">
                  {movement.locationName ?? "—"}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <Clock className="h-3.5 w-3.5" aria-hidden /> Recorded at
                </div>
                <p className="mt-1 text-sm font-medium text-text-primary">
                  {fmt(movement.timestamp)}
                </p>
                {movement.operatorName && (
                  <p className="text-xs text-text-muted">by {movement.operatorName}</p>
                )}
              </div>
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <Fingerprint className="h-3.5 w-3.5" aria-hidden /> Verification
                </div>
                <p className="mt-1 text-sm font-medium text-text-primary">
                  {movement.verificationMethod ?? (movement.isManual ? "Manual" : "Scan")}
                </p>
                {movement.outcome && (
                  <p className="text-xs text-text-muted">Outcome: {movement.outcome}</p>
                )}
              </div>
            </div>

            {(movement.reason || movement.correctionReason || movement.purposeCode) && (
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Reason & notes
                </p>
                <dl className="mt-2 space-y-1 text-sm">
                  {movement.reason && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-text-muted">Reason</dt>
                      <dd className="font-medium text-text-primary">{movement.reason}</dd>
                    </div>
                  )}
                  {movement.purposeCode && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-text-muted">Purpose</dt>
                      <dd className="font-medium text-text-primary">{movement.purposeCode}</dd>
                    </div>
                  )}
                  {movement.correctionReason && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-text-muted">Correction note</dt>
                      <dd className="font-medium text-text-primary">
                        {movement.correctionReason}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            )}

            {(original || corrections.length > 0) && (
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Correction chain
                </p>
                <ul className="mt-2 space-y-2">
                  {original && (
                    <li className="rounded-lg border border-border/60 bg-[var(--bg-raised)] p-2 text-xs">
                      <span className="font-semibold text-text-primary">Original</span>{" "}
                      {original.direction} · {fmt(original.timestamp)}
                      {original.operator_name ? ` · ${original.operator_name}` : ""}
                    </li>
                  )}
                  {corrections.map((c) => (
                    <li
                      key={c.id}
                      className="rounded-lg border border-border/60 bg-[var(--bg-raised)] p-2 text-xs"
                    >
                      <span className="font-semibold text-text-primary">Corrected</span>{" "}
                      {c.direction} · {fmt(c.timestamp)}
                      {c.operator_name ? ` · ${c.operator_name}` : ""}
                      {c.correction_reason ? ` — ${c.correction_reason}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </GuardedPage>
  );
}

export default function MovementDetailPage() {
  return (
    <Suspense fallback={<AppLoadingScreen />}>
      <MovementDetailInner />
    </Suspense>
  );
}
