"use client";

// Domain workbench grid for the CEJOS Integrity Center hub.
// One card per domain (registry-driven): open-issue count, last scan, and a
// link into that domain's workbench. The counts come from the shared
// /api/integrity/<domain>/summary endpoint — the same source the workbenches
// use, so the hub and the workbenches never disagree.

import { useEffect, useState } from "react";
import Link from "next/link";
import { getAuthHeaders } from "@/lib/utils";
import { DOMAINS, DOMAIN_IDS } from "@/lib/integrity/domains";

interface DomainSummary {
  domain: string;
  label: string;
  description: string;
  openIssues: number;
  lastScannedAt: string | null;
  bySeverity: Record<string, number>;
}

async function fetchSummary(domain: string): Promise<DomainSummary | null> {
  try {
    const res = await fetch(`/api/integrity/${domain}/summary`, {
      headers: getAuthHeaders(),
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    const d = json?.data;
    return d ? { ...d, label: d.domain, description: "" } : null;
  } catch {
    return null;
  }
}

export function IntegrityDomainGrid() {
  const [rows, setRows] = useState<DomainSummary[] | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all(DOMAIN_IDS.map((id) => fetchSummary(id))).then((all) => {
      if (!alive) return;
      setRows(all.filter(Boolean) as DomainSummary[]);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (rows === null) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {DOMAIN_IDS.map((id) => (
          <div key={id} className="rounded-lg border border-border bg-bg-surface p-3 text-sm text-text-muted">
            Loading {id}…
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {rows.map((d) => (
        <Link
          key={d.domain}
          href={`/sysadmin/integrity-center/${d.domain}`}
          className="group rounded-lg border border-border bg-bg-surface p-3 hover:border-action-primary"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-text-primary">{d.domain}</span>
            <span
              className={
                "rounded-full px-2 py-0.5 text-xs font-bold " +
                (d.openIssues > 0 ? "bg-action-danger text-white" : "bg-bg-elevated text-text-muted")
              }
            >
              {d.openIssues}
            </span>
          </div>
          <div className="mt-1 text-xs text-text-muted">
            {d.bySeverity.critical ? `${d.bySeverity.critical} critical · ` : ""}
            {d.bySeverity.high ? `${d.bySeverity.high} high · ` : ""}
            {d.openIssues === 0 ? "no open issues" : "open issues"}
          </div>
          <div className="mt-2 text-xs text-text-muted opacity-0 transition group-hover:opacity-100">
            Open workbench →
          </div>
        </Link>
      ))}
    </div>
  );
}
