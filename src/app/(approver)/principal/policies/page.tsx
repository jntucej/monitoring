"use client";
import { useEffect, useMemo, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { KpiCard } from "@/components/shared/KpiCard";
import { DataTable } from "@/components/ui/DataTable";

export const POLICY_DOMAINS = [
  { key: "routing_policies", label: "Routing" },
  { key: "governance_matrix", label: "Governance" },
  { key: "retention_policy_rules", label: "Retention" },
  { key: "spatial_policies", label: "Spatial" },
] as const;

export type PolicyDomain = (typeof POLICY_DOMAINS)[number]["key"];
export const POLICY_STATES = ["DRAFT", "DRY_RUN_VERIFIED", "ACTIVE", "ARCHIVED"] as const;
export type PolicyState = (typeof POLICY_STATES)[number];

export interface PolicyRow {
  id: string;
  domain: PolicyDomain;
  key: string;
  version: number;
  status: PolicyState;
  effectiveFrom: string;
  effectiveTo: string | null;
  createdBy: string | null;
  createdByName: string | null;
  data: Record<string, unknown>;
}

export interface PolicyListResponse {
  domain: string;
  count: number;
  rows: PolicyRow[];
}

export const STATE_LABEL: Record<PolicyState, string> = {
  DRAFT: "Draft",
  DRY_RUN_VERIFIED: "Dry-run verified",
  ACTIVE: "Published",
  ARCHIVED: "Archived",
};

export function isPolicyRow(r: PolicyRow): r is PolicyRow {
  return Boolean(r.id && r.domain && r.key && r.status);
}

export function fetchPolicies(domain: PolicyDomain | "all"): Promise<PolicyRow[]> {
  return (async () => {
    const domains = domain === "all" ? (POLICY_DOMAINS.map((d) => d.key) as PolicyDomain[]) : [domain];
    const all: PolicyRow[] = [];
    for (const d of domains) {
      const r = await fetch(`/api/sysadmin/policy-console?domain=${encodeURIComponent(d)}`);
      if (!r.ok) throw new Error(`${d}: HTTP ${r.status}`);
      const j = (await r.json()) as PolicyListResponse;
      all.push(...(j.rows ?? []).filter(isPolicyRow));
    }
    return all;
  })();
}

export default function PrincipalPoliciesPage() {
  const [domain, setDomain] = useState<PolicyDomain | "all">("all");
  const [state, setState] = useState<PolicyState | "all">("all");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<PolicyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const { data: live, loading: liveLoading, refresh } = useApiResource<PolicyRow[]>("/api/principal/policies");

  useEffect(() => {
    if (!live) void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (live) {
      setRows(live);
      setLoading(false);
      setErr(null);
      return;
    }
    setLoading(true);
    let cancelled = false;
    void (async () => {
      try {
        const all = await fetchPolicies(domain === "all" ? "all" : domain);
        if (cancelled) return;
        setRows(all);
        setErr(null);
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : "Failed to load policies");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [domain, live]);

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (domain !== "all" && r.domain !== domain) return false;
        if (state !== "all" && r.status !== state) return false;
        if (q) {
          const hay = `${r.key} ${r.domain} ${r.createdByName ?? ""}`.toLowerCase();
          if (!hay.includes(q.trim().toLowerCase())) return false;
        }
        return true;
      }),
    [rows, domain, state, q],
  );

  const counts = useMemo(() => {
    const c: Partial<Record<PolicyState, number>> = {};
    for (const r of rows) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [rows]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      <PageHeader title="Policies" subtitle="Lifecycle across versioned policy domains: draft to dry-run verified to published to archived." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Draft" value={counts.DRAFT ?? 0} tone="neutral" />
        <KpiCard label="Dry-run verified" value={counts.DRY_RUN_VERIFIED ?? 0} tone="info" />
        <KpiCard label="Published" value={counts.ACTIVE ?? 0} tone="ok" />
        <KpiCard label="Archived" value={counts.ARCHIVED ?? 0} tone="neutral" />
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-text-muted">
          Domain
          <select
            value={domain}
            onChange={(e) => setDomain(e.target.value as PolicyDomain | "all")}
            className="ml-2 rounded-lg border border-border bg-bg-surface px-2 py-1.5 text-sm text-text-primary"
          >
            <option value="all">All domains</option>
            {POLICY_DOMAINS.map((d) => (
              <option key={d.key} value={d.key}>{d.label}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-text-muted">
          Lifecycle state
          <select
            value={state}
            onChange={(e) => setState(e.target.value as PolicyState | "all")}
            className="ml-2 rounded-lg border border-border bg-bg-surface px-2 py-1.5 text-sm text-text-primary"
          >
            <option value="all">All states</option>
            {POLICY_STATES.map((s) => (
              <option key={s} value={s}>{STATE_LABEL[s]}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-text-muted">
          Search
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="key, author, domain"
            className="ml-2 w-56 rounded-lg border border-border bg-bg-surface px-2 py-1.5 text-sm text-text-primary"
          />
        </label>
      </div>
      {err && (
        <div role="alert" className="rounded-xl border border-action-warning/40 bg-action-warning/5 p-3 text-sm text-text-primary">
          {err}
        </div>
      )}
      {filtered.length === 0 && !loading ? (
        <EmptyState
          title={rows.length === 0 ? "No policy versions on record" : "No policies match these filters"}
          description={
            rows.length === 0
              ? "This workspace has no versioned policy rows yet. Publish a draft from the owning workbench to seed the lifecycle here."
              : "Clear the domain, state, or search filters to list every policy version."
          }
          reason={rows.length === 0 ? undefined : "filtered_out"}
        />
      ) : (
        <DataTable<PolicyRow>
          data={filtered}
          loading={loading}
          keyExtractor={(r) => `${r.domain}:${r.id}`}
          onRowClick={(r) => {
            if (r.id) window.location.assign(`/principal/policies/${r.id}?domain=${r.domain}`);
          }}
          columns={[
            { header: "Domain", accessor: (r) => r.domain },
            { header: "Key", accessor: (r) => <span className="font-medium">{r.key}</span> },
            { header: "Version", accessor: (r) => <span className="tabular-nums">v{r.version}</span> },
            { header: "State", accessor: (r) => <span>{STATE_LABEL[r.status]}</span> },
            { header: "Updated by", accessor: (r) => r.createdByName ?? r.createdBy ?? "—" },
            {
              header: "Updated at",
              accessor: (r) => (
                <span className="tabular-nums text-xs text-text-muted">
                  {new Date(r.effectiveFrom).toLocaleString()}
                </span>
              ),
            },
            {
              header: "Owner / department",
              accessor: (r) =>
                (r.data.department as string | undefined) ?? (r.data.owner as string | undefined) ?? "—",
            },
          ]}
        />
      )}
    </div>
  );
}
