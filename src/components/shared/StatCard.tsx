"use client";

import { memo } from "react";
import { Loader2 } from "lucide-react";

/**
 * StatCard — compact KPI card shared across persona consoles.
 *
 * Replaces ~10 near-identical local `StatCard` copies (approver personas,
 * mess, sysadmin). The admin floating-`GlossyContainer` variant
 * (`components/admin/StatCard.tsx`) and the principal-linkable variant
 * (`components/principal/_components/StatCard.tsx`) keep their own files —
 * different shapes, not safe merges.
 */
export interface StatCardProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
  sub?: string;
  /** Tailwind text-* accent for the value line. Default "text-white". */
  accent?: string;
  /** Shows a spinner in place of the value while the underlying fetch is in flight. */
  loading?: boolean;
}

export const StatCard = memo(function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  accent = "text-white",
  loading,
}: StatCardProps) {
  return (
    <div className="surface-card bg-bg-base p-4 flex flex-col gap-2">
      <div className="flex items-center gap-2 text-text-muted">
        <Icon className="w-4 h-4" />
        <span className="text-xs font-semibold uppercase tracking-wide">{label}</span>
      </div>
      {loading ? (
        <Loader2 className="w-5 h-5 animate-spin text-text-muted" aria-label="Loading" />
      ) : (
        <p className={`text-2xl font-bold ${accent}`}>{value}</p>
      )}
      {sub && <p className="text-xs text-text-muted">{sub}</p>}
    </div>
  );
});

export default StatCard;
