"use client";
import React from "react";
import { useRouter } from "next/navigation";

export interface PresenceRingInput {
  candidateType: string;
  label: string;
  present: number;
  absent: number;
  onPass?: number;
  href?: string;
}

const COLORS: Record<string, string> = { PRESENT: "#10b981", ABSENT: "#64748b", ON_PASS: "#f59e0b" };

function Ring({ label, present, absent, candidateType, href }: PresenceRingInput) {
  const router = useRouter();
  const total = present + absent;
  const pct = total ? Math.round((present / total) * 100) : 0;
  const r = 34;
  const circ = 2 * Math.PI * r;
  return (
    <button type="button" onClick={() => href && router.push(href)} className="flex flex-col items-center gap-1 rounded-lg border border-border p-2 hover:border-action-primary"
      aria-label={`${label}: ${present} present of ${total}`}>
      <svg width="88" height="88" viewBox="0 0 88 88" role="img">
        <circle cx="44" cy="44" r={r} fill="none" stroke="#e2e8f0" strokeWidth="8" />
        <circle cx="44" cy="44" r={r} fill="none" stroke={COLORS.PRESENT} strokeWidth="8"
          strokeDasharray={`${(pct / 100) * circ} ${circ}`} transform="rotate(-90 44 44)" />
        <text x="44" y="48" textAnchor="middle" fontSize="14" fontWeight="700" fill="currentColor">{pct}%</text>
      </svg>
      <span className="text-xs font-semibold">{label}</span>
      <span className="text-[11px] text-text-muted font-mono tabular-nums">{candidateType} · {present}/{total} present</span>
    </button>
  );
}

export function PresenceOverviewRings({ rings }: { rings: PresenceRingInput[] }) {
  if (!rings.length) return <p className="text-sm text-text-muted">No presence data yet.</p>;
  return <div className="flex flex-wrap gap-2">{rings.map((r) => <Ring key={r.candidateType} {...r} />)}</div>;
}
