"use client";

// /record/[type]/[id] — the ONE standard page that renders any campus record
// (person, ticket, pass, incident, maintenance window, integration, …).
//
// Every list view in the app links here. The page:
//   1. reads ?record=<type>:<id> (or the dynamic segments),
//   2. fetches the full record,
//   3. shows it in a consistent layout (identity, key facts, activity),
//   4. renders ACTIONS only for the roles/ownership authorized (record-access).
//
// This is what makes "every record has a page everyone can see, and manage it
// if you're allowed" true without a separate page per entity type.

import Link from "next/link";
import type { ReactNode } from "react";
import type { RecordType } from "@/lib/record-access";

export type { RecordType };

export interface RecordRef {
  type: RecordType;
  id: string;
}

/**
 * Parse the current location into a RecordRef. Supports the dynamic segments
 * (/record/user/<id>) and a query shortcut (?record=user:<id>).
 */
export function parseRecordRef(pathname: string, search: string): RecordRef | null {
  const m = pathname.match(/\/record\/([a-z_]+)\/([^/?#]+)/);
  if (m) return { type: m[1] as RecordType, id: m[2] };
  const q = new URLSearchParams(search);
  const raw = q.get("record");
  if (raw) {
    const [type, id] = raw.split(":");
    if (type && id) return { type: type as RecordType, id };
  }
  return null;
}

/**
 * A small, presentational shell for a record body. The caller supplies the
 * fetched record + the action buttons (already filtered by record-access).
 */
export function RecordShell({
  title,
  subtitle,
  backHref = "/",
  backLabel = "Back",
  recordMeta,
  children,
  actions,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  recordMeta?: Array<{ label: string; value: ReactNode }>;
  children?: ReactNode;
  /** Pre-filtered action buttons (see record-access actionsFor). */
  actions?: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 text-text-primary">
      <Link href={backHref} className="text-xs text-text-muted hover:text-text-primary">
        ← {backLabel}
      </Link>
      <div className="mt-3 mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-text-muted">{subtitle}</p>}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
      {recordMeta && recordMeta.length > 0 && (
        <dl className="mb-4 grid grid-cols-2 gap-3 rounded-xl border border-border bg-bg-surface p-4 text-sm sm:grid-cols-3">
          {recordMeta.map((m, i) => (
            <div key={i}>
              <dt className="text-[11px] uppercase tracking-wide text-text-muted">{m.label}</dt>
              <dd className="mt-0.5 font-medium text-text-primary">{m.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {children}
    </div>
  );
}
