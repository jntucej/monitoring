"use client";

import type { GovernanceTierView } from "./types";

function scopeLabel(scope: string): string {
  return scope
    .toLowerCase()
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function Roles({ roles, emptyLabel }: { roles: string[]; emptyLabel: string }) {
  if (roles.length === 0) {
    return <span className="text-[10px] text-text-muted">{emptyLabel}</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {roles.map((role) => (
        <span
          key={role}
          className="rounded-full border border-border bg-bg-surface px-1.5 py-0.5 font-mono text-[10px] text-text-secondary"
        >
          {role}
        </span>
      ))}
    </div>
  );
}

/**
 * GovernanceTiers — renders the Steward → Owner → Custodian split exactly as
 * loaded from `institution.timetable_governance` (DB rows; never hardcoded).
 */
export function GovernanceTiers({ tiers }: { tiers: GovernanceTierView[] }) {
  if (tiers.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border p-3 text-xs text-text-muted">
        No governance tiers loaded yet. The server falls back to its seeded tier chain.
      </div>
    );
  }
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {tiers.map((tier) => (
        <div key={tier.scope} className="rounded-lg border border-border bg-bg-elevated/40 p-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-text-primary">
            {scopeLabel(tier.scope)}
            <span className="ml-1.5 font-mono text-[9px] font-normal text-text-muted">{tier.scope}</span>
          </div>
          <dl className="mt-2 space-y-1.5 text-[10px]">
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 font-semibold uppercase tracking-wide text-text-muted">Steward</dt>
              <dd className="min-w-0 flex-1"><Roles roles={tier.stewardRoles} emptyLabel="—" /></dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 font-semibold uppercase tracking-wide text-text-muted">Owner</dt>
              <dd className="min-w-0 flex-1"><Roles roles={tier.ownerRoles} emptyLabel="—" /></dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 font-semibold uppercase tracking-wide text-text-muted">Custodian</dt>
              <dd className="min-w-0 flex-1"><Roles roles={tier.custodianRoles} emptyLabel="—" /></dd>
            </div>
          </dl>
        </div>
      ))}
    </div>
  );
}
