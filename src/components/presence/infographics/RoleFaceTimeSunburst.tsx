"use client";
import React, { useMemo } from "react";
import { useRouter } from "next/navigation";

export interface RoleRing {
  candidateType: "STUDENT" | "FACULTY" | "STAFF" | "WORKER" | "OPERATOR";
  label: string;
  insidePct: number;
  avgNetMins: number;
  targetMins: number;
  href: string;
}

const COLORS: Record<RoleRing["candidateType"], string> = {
  STUDENT: "#10b981",
  FACULTY: "#0ea5e9",
  STAFF: "#f59e0b",
  WORKER: "#8b5cf6",
  OPERATOR: "#ef4444",
};

function arc(R: number, pct: number) {
  const p = Math.max(0, Math.min(100, pct)) / 100;
  const len = 2 * Math.PI * R;
  return { dash: len, offset: len * (1 - p) };
}

/** Interactive 5-ring concentric face-time gauge. Click a ring → role-filtered movements. */
export function RoleFaceTimeSunburst({ rings, size = 300 }: { rings: RoleRing[]; size?: number }) {
  const router = useRouter();
  const c = size / 2;
  const ringsSorted = useMemo(
    () => [...rings].sort((a, b) => a.candidateType.localeCompare(b.candidateType)),
    [rings],
  );
  return (
    <div
      className="relative mx-auto"
      style={{ width: size, height: size }}
      role="img"
      aria-label="Five-role face-time gauge"
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full">
        {ringsSorted.map((r, i) => {
          const R = c - 12 - i * 18;
          const { dash, offset } = arc(R, r.insidePct);
          const frac = r.targetMins > 0 ? Math.round((r.avgNetMins / r.targetMins) * 100) : 0;
          return (
            <g
              key={r.candidateType}
              onClick={() => router.push(r.href)}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-label={`${r.label}: ${r.insidePct}% inside, ${frac}% of target`}
              onKeyDown={(e) => e.key === "Enter" && router.push(r.href)}
            >
              <title>{`${r.label} — ${r.insidePct}% inside now · ${frac}% of target`}</title>
              <circle cx={c} cy={c} r={R} fill="none" stroke="#e5e7eb" strokeWidth={12} />
              <circle
                cx={c} cy={c} r={R} fill="none"
                stroke={COLORS[r.candidateType]} strokeWidth={12}
                strokeDasharray={dash} strokeDashoffset={offset}
                transform={`rotate(-90 ${c} ${c})`}
                strokeLinecap="round"
              />
            </g>
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <div className="text-sm font-semibold">Face Time</div>
        <div className="text-xs text-text-muted">Click a ring to open that group</div>
      </div>
    </div>
  );
}

export function ReconciliationDivergingBar({
  segments,
  onSelect,
}: {
  segments: Array<{ type: string; label: string; count: number; color: string; href: string }>;
  onSelect?: (href: string) => void;
}) {
  const router = useRouter();
  const total = Math.max(1, segments.reduce((s, x) => s + x.count, 0));
  return (
    <div>
      <div className="flex h-10 w-full overflow-hidden rounded-md">
        {segments.map((s) => (
          <button
            key={s.type}
            type="button"
            onClick={() => (onSelect ? onSelect(s.href) : router.push(s.href))}
            className="flex items-center justify-center text-xs font-semibold text-white"
            style={{ width: `${(s.count / total) * 100}%`, background: s.color }}
            title={`${s.label}: ${s.count}`}
            aria-label={`${s.label}, ${s.count}`}
          >
            {s.count > 0 ? s.count : ""}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-xs">
        {segments.map((s) => (
          <span key={s.type} className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function GateVelocityHeatmap({
  data,
  onCell,
}: {
  data: Array<{ hour: number; gate: string; count: number }>;
  onCell?: (gate: string, hour: number) => void;
}) {
  const router = useRouter();
  const gates = Array.from(new Set(data.map((d) => d.gate)));
  const max = Math.max(1, ...data.map((d) => d.count));
  const cellFor = (gate: string, hour: number) =>
    data.find((d) => d.gate === gate && d.hour === hour)?.count ?? 0;
  return (
    <div className="overflow-x-auto">
      <table className="border-collapse text-[10px]">
        <thead>
          <tr>
            <th className="pr-2" />
            {Array.from({ length: 24 }, (_, h) => (
              <th key={h} className="px-0.5 font-mono">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {gates.map((g) => (
            <tr key={g}>
              <td className="pr-2 font-medium">{g}</td>
              {Array.from({ length: 24 }, (_, h) => {
                const v = cellFor(g, h);
                const opacity = v === 0 ? 0.06 : 0.15 + (v / max) * 0.85;
                return (
                  <td
                    key={h}
                    onClick={() =>
                      onCell ? onCell(g, h) : router.push(`/admin/movements?gate=${encodeURIComponent(g)}&hour=${h}`)
                    }
                    className="cursor-pointer p-0.5"
                    title={`${g} @ ${h}:00 — ${v}`}
                    style={{ background: `rgba(16,185,129,${opacity})`, minWidth: 14, height: 18 }}
                  />
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DepartmentFaceTimeBars({
  rows,
  onSelect,
}: {
  rows: Array<{ label: string; pct: number; targetPct?: number }>;
  onSelect?: (label: string) => void;
}) {
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <button
          key={r.label}
          type="button"
          onClick={() => onSelect?.(r.label)}
          className="flex w-full items-center gap-2 text-left"
        >
          <span className="w-36 truncate text-xs font-medium">{r.label}</span>
          <span className="relative h-3.5 flex-1 overflow-hidden rounded bg-bg-elevated">
            <span
              className="absolute inset-y-0 left-0 rounded"
              style={{ width: `${Math.max(0, Math.min(100, r.pct))}%`, background: r.pct >= 75 ? "#10b981" : r.pct >= 65 ? "#f59e0b" : "#ef4444" }}
            />
            {r.targetPct != null && (
              <span className="absolute inset-y-0 w-0.5 bg-black/60" style={{ left: `${r.targetPct}%` }} />
            )}
          </span>
          <span className="w-10 text-right font-mono text-xs tabular-nums">{Math.round(r.pct)}%</span>
        </button>
      ))}
    </div>
  );
}

export function ShiftCoverageTimeline({
  shifts,
  onGap,
}: {
  shifts: Array<{ gate: string; startHour: number; endHour: number; state: "COVERED" | "LATE" | "UNCOVERED"; label?: string }>;
  onGap?: (gate: string) => void;
}) {
  const color = (s: string) => (s === "COVERED" ? "#10b981" : s === "LATE" ? "#f59e0b" : "#ef4444");
  return (
    <div className="space-y-1.5">
      {shifts.map((s, i) => {
        const left = (s.startHour / 24) * 100;
        const width = ((s.endHour - s.startHour) / 24) * 100;
        return (
          <div key={`${s.gate}-${i}`} className="flex items-center gap-2">
            <span className="w-24 truncate text-xs font-medium">{s.gate}</span>
            <div className="relative h-4 flex-1 rounded bg-bg-elevated">
              <button
                type="button"
                onClick={() => s.state !== "COVERED" && onGap?.(s.gate)}
                className="absolute inset-y-0 rounded"
                style={{ left: `${left}%`, width: `${width}%`, background: color(s.state) }}
                title={`${s.gate} ${s.state}`}
                aria-label={`${s.gate} ${s.state}`}
              />
            </div>
            <span className="w-20 text-xs">{s.label ?? s.state}</span>
          </div>
        );
      })}
    </div>
  );
}
