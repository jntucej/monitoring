"use client";

import { useEffect, useState } from "react";

/**
 * LivePulse — the only interactive island on the home page.
 *
 * `/` is `force-static`, so it ships cached HTML with no server data. The
 * previous implementation rendered literal `—` placeholders into that HTML and
 * swapped them after a client fetch — meaning the shipped page promised numbers
 * it did not have. This island instead renders *nothing* until it holds real
 * data from `/api/health/public`, and stays absent if the request fails. No
 * placeholder, no fabricated fallback, no layout jump dressed up as content.
 */

interface Pulse {
  activeGates: number;
  activeHostels: number;
  activeDepartments: number;
  activeRegulations: number;
  lastSyncIso: string;
}

interface Governance {
  gpsMaxAccuracyMeters: number;
  retentionHotAuditDays: number;
  retentionColdR2Years: number;
}

interface Snapshot {
  pulse: Pulse;
  governance: Governance;
}

/**
 * One module-level request shared by every island on the page, so a second
 * consumer never doubles the network cost. Cleared on failure so a transient
 * error can be retried by a later mount.
 */
let pending: Promise<Snapshot | null> | null = null;

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function loadSnapshot(): Promise<Snapshot | null> {
  if (!pending) {
    pending = (async () => {
      try {
        const res = await fetch("/api/health/public", {
          headers: { accept: "application/json" },
        });
        if (!res.ok) return null;

        const json: unknown = await res.json();
        const data = (json as { data?: unknown } | null)?.data as
          | { pulse?: Partial<Pulse>; governanceProof?: Partial<Governance> }
          | undefined;

        const pulse = data?.pulse;
        // Presence check only: a genuine zero is data, not a missing payload.
        if (!pulse || typeof pulse.activeGates !== "number") return null;

        const proof = data?.governanceProof ?? {};
        return {
          pulse: {
            activeGates: pulse.activeGates,
            activeHostels: isCount(pulse.activeHostels) ? pulse.activeHostels : 0,
            activeDepartments: isCount(pulse.activeDepartments) ? pulse.activeDepartments : 0,
            activeRegulations: isCount(pulse.activeRegulations) ? pulse.activeRegulations : 0,
            lastSyncIso: pulse.lastSyncIso ?? "",
          },
          governance: {
            gpsMaxAccuracyMeters: isCount(proof.gpsMaxAccuracyMeters)
              ? proof.gpsMaxAccuracyMeters
              : 0,
            retentionHotAuditDays: isCount(proof.retentionHotAuditDays)
              ? proof.retentionHotAuditDays
              : 0,
            retentionColdR2Years: isCount(proof.retentionColdR2Years)
              ? proof.retentionColdR2Years
              : 0,
          },
        };
      } catch {
        pending = null;
        return null;
      }
    })();
  }
  return pending;
}

function formatSyncTime(iso: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  });
}

export function LivePulse() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadSnapshot().then((result) => {
      if (!cancelled) setSnapshot(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!snapshot) return null;

  const { pulse, governance } = snapshot;

  const counts = [
    { label: "Gates online", value: pulse.activeGates },
    { label: "Hostel blocks", value: pulse.activeHostels },
    { label: "Departments", value: pulse.activeDepartments },
    { label: "Active regulations", value: pulse.activeRegulations },
  ].filter((entry) => entry.value > 0);

  const proof = [
    governance.gpsMaxAccuracyMeters > 0
      ? `Gate scans verified within ${governance.gpsMaxAccuracyMeters} m`
      : null,
    governance.retentionHotAuditDays > 0
      ? `Audit retained ${governance.retentionHotAuditDays} days hot`
      : null,
    governance.retentionColdR2Years > 0
      ? `${governance.retentionColdR2Years} years archived`
      : null,
  ].filter((entry): entry is string => entry !== null);

  if (counts.length === 0 && proof.length === 0) return null;

  const syncTime = formatSyncTime(pulse.lastSyncIso);

  return (
    <section
      aria-labelledby="live-title"
      className="border-y border-[var(--home-border-soft)] bg-[var(--home-bg-elev-1)]"
    >
      <div className="mx-auto w-full max-w-[1240px] px-5 py-8 sm:px-8 sm:py-10">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="live-title"
            className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--home-text-muted)]"
          >
            <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--home-accent-mint)] opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[var(--home-accent-mint)]" />
            </span>
            Live from this deployment
          </h2>
          {syncTime ? (
            <p className="text-[12px] tabular-nums text-[var(--home-text-muted)]">Synced {syncTime} IST</p>
          ) : null}
        </div>

        {counts.length > 0 ? (
          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-4">
            {counts.map((entry) => (
              <div key={entry.label} className="flex flex-col-reverse">
                <dt className="mt-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--home-text-muted)]">
                  {entry.label}
                </dt>
                <dd className="text-[clamp(1.65rem,2.6vw,2.1rem)] font-semibold leading-none tabular-nums text-[var(--home-text-primary)]">
                  {entry.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}

        {proof.length > 0 ? (
          <p
            className={`text-[12.5px] leading-relaxed text-[var(--home-text-muted)] ${
              counts.length > 0
                ? "mt-7 border-t border-[var(--home-border-soft)] pt-4"
                : "mt-3"
            }`}
          >
            {proof.join(" · ")}
          </p>
        ) : null}
      </div>
    </section>
  );
}
