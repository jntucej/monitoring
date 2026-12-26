/**
 * Shared helpers for the Principal Policies UI.
 * Extracted from page.tsx so Next's typed-routes check doesn't reject extra
 * named exports from page files (TS2344 on generated .next/types).
 */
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
