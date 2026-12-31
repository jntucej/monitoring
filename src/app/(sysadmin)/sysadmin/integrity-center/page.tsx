"use client";

// src/app/(sysadmin)/sysadmin/integrity-center/page.tsx
//
// CEJOS Integrity Center — read-only academic data-integrity console
// (sysadmin / admin). Extends the academic_hierarchy_guard infrastructure:
// detection and explanation only; no automatic repair.
//
// Features (per 2026-12-29 requirement):
//   - paginated issue instances (server-capped at 500)
//   - severity + rule filters
//   - evidence, affected record IDs, and recommended correction per issue
//   - by-severity / by-rule summary cards
//   - no student PII beyond roster-level fields (name, roll, record id)

import { useCallback, useEffect, useMemo, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { IntegrityDomainGrid } from "@/components/sysadmin/IntegrityDomainGrid";

type Severity = "critical" | "high" | "medium" | "low";

interface IntegrityIssueItem {
  issueId: string;
  rule: string;
  severity: Severity;
  entity: string;
  affected: Record<string, unknown>;
  expected: string;
  actual: string;
  evidence: string;
  affectedModules: string[];
  recommendedCorrection: string;
  fixable: boolean;
  approvalRequired: "none" | "admin" | "principal";
  detectionTimestamp: string;
}

interface IntegritySummary {
  generatedAt: string;
  totalIssues: number;
  bySeverity: Record<string, number>;
  byRule: { rule: string; severity: Severity; count: number }[];
  returned: number;
  issues: IntegrityIssueItem[];
}

const SEVERITY_ORDER: Severity[] = ["critical", "high", "medium", "low"];
const SEVERITY_BG: Record<Severity, string> = {
  critical: "bg-action-danger",
  high: "bg-action-warning",
  medium: "bg-action-info",
  low: "bg-bg-elevated",
};
const PAGE_SIZE = 50;

export default function IntegrityCenterPage() {
  const [severity, setSeverity] = useState<Severity | "">("");
  const [rule, setRule] = useState<string>("");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);

  const qs = useMemo(() => {
    const p = new URLSearchParams();
    if (severity) p.set("severity", severity);
    if (rule) p.set("rule", rule);
    p.set("limit", "500");
    const s = p.toString();
    return s ? `?${s}` : "";
  }, [severity, rule]);

  // useApiResource caches per URL string; the filter is in the query string,
  // so the cache key is correct. Refetch on manual refresh.
  const url = `/api/sysadmin/integrity-center${qs}`;
  const { data, error, loading: isLoading, refresh: refetch } =
    useApiResource<IntegritySummary>(url, { enabled: true });

  // Fetch a single issue instance for drill-down when "Show evidence" is used
  // and the affected record set is large — the list view already includes
  // full evidence, so this is only for refreshing.
  useEffect(() => {
    setDetail(null);
    setExpanded(null);
  }, [severity, rule]);

  useEffect(() => {
    setPage(1);
  }, [severity, rule]);

  const issues = data?.issues ?? [];
  const total = data?.totalIssues ?? 0;
  const bySeverity = data?.bySeverity ?? { critical: 0, high: 0, medium: 0, low: 0 };
  const byRule = data?.byRule ?? [];

  const paged = issues.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pageCount = Math.max(1, Math.ceil(issues.length / PAGE_SIZE));

  const openIssue = useCallback((i: IntegrityIssueItem) => {
    setExpanded((cur) => (cur === i.issueId ? null : i.issueId));
    setDetail(i.affected);
  }, []);

  const closeIssue = useCallback(() => {
    setExpanded(null);
    setDetail(null);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">
          CEJOS Integrity Center
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          Read-only academic data-integrity detection — extends{" "}
          <code className="text-text-secondary">academic_hierarchy_guard</code>{" "}
          with relationship validation. Detection only; no automatic repair.
        </p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <SummaryCard
          label="Total open issues"
          value={total}
          bg={total > 0 ? "bg-action-danger" : "bg-bg-surface"}
        />
        {SEVERITY_ORDER.map((s) => (
          <SummaryCard
            key={s}
            label={s.charAt(0).toUpperCase() + s.slice(1)}
            value={(bySeverity as Record<string, number>)[s] ?? 0}
            bg={SEVERITY_BG[s]}
          />
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-text-muted">
          Severity
          <select
            className="rounded border border-border bg-bg-surface px-2 py-1 text-text-primary"
            value={severity}
            onChange={(e) => setSeverity(e.target.value as Severity | "")}
          >
            <option value="">All</option>
            {SEVERITY_ORDER.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 text-sm text-text-muted">
          Rule
          <select
            className="rounded border border-border bg-bg-surface px-2 py-1 text-text-primary"
            value={rule}
            onChange={(e) => setRule(e.target.value)}
          >
            <option value="">All rules</option>
            {byRule.map((r) => (
              <option key={r.rule} value={r.rule}>
                {r.rule} ({r.count})
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className="rounded border border-border bg-bg-surface px-3 py-1.5 text-sm text-text-primary hover:bg-bg-elevated"
          onClick={() => refetch()}
        >
          Refresh
        </button>
      </div>

      {/* Issue table */}
      <div className="overflow-x-auto rounded-lg border border-border bg-bg-surface">
        {isLoading && !data ? (
          <div className="p-6 text-center text-text-muted">Loading…</div>
        ) : error ? (
          <div className="p-6 text-center text-action-danger">
            {error}
          </div>
        ) : issues.length === 0 ? (
          <div className="p-6 text-center text-text-muted">
            No integrity issues detected. All academic relationships are
            consistent with the canonical enrollment model.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-text-muted">
                <th className="px-3 py-2">Severity</th>
                <th className="px-3 py-2">Rule</th>
                <th className="px-3 py-2">Entity</th>
                <th className="px-3 py-2">Affected record(s)</th>
                <th className="px-3 py-2">Approval</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((i, idx) => (
                <IssueRow
                  key={`${i.issueId}-${(page - 1) * PAGE_SIZE + idx}`}
                  issue={i}
                  detail={detail}
                  isOpen={expanded === i.issueId}
                  onToggle={() => openIssue(i)}
                  onClose={closeIssue}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {issues.length > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm text-text-muted">
          <span>
            Showing {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, issues.length)} of {issues.length}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded border border-border bg-bg-surface px-2 py-1 disabled:opacity-50"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Prev
            </button>
            <span>
              Page {page} of {pageCount}
            </span>
            <button
              type="button"
              className="rounded border border-border bg-bg-surface px-2 py-1 disabled:opacity-50"
              disabled={page >= pageCount}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  bg,
}: {
  label: string;
  value: number;
  bg: string;
}) {
  return (
    <div className={`rounded-lg border border-border p-4 ${bg}`}>
      <div className="text-xs font-medium text-text-muted">{label}</div>
      <div className="mt-1 text-2xl font-bold text-text-primary">
        {value}
      </div>
    </div>
  );
}

function IssueRow({
  issue,
  detail,
  isOpen,
  onToggle,
  onClose,
}: {
  issue: IntegrityIssueItem;
  detail: Record<string, unknown> | null;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const affectedIds = Object.entries(issue.affected)
    .filter(([, v]) => v !== null && v !== "")
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(" · ");

  const shownDetail: Record<string, unknown> | null = isOpen ? detail : null;

  return (
    <>
      <tr className="border-b border-border/40 hover:bg-bg-elevated/40">
        <td className="px-3 py-2">
          <span
            className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ${
              SEVERITY_BG[issue.severity]
            } text-text-primary`}
          >
            {issue.severity}
          </span>
        </td>
        <td className="px-3 py-2 font-mono text-xs text-text-primary">
          {issue.issueId}
        </td>
        <td className="px-3 py-2 text-text-muted">{issue.entity}</td>
        <td className="px-3 py-2 text-text-muted">{affectedIds || "—"}</td>
        <td className="px-3 py-2 text-text-muted">
          {issue.approvalRequired === "none" ? (
            <span className="text-action-success">auto</span>
          ) : (
            <span className="text-action-warning">
              {issue.approvalRequired}
            </span>
          )}
        </td>
        <td className="px-3 py-2">
          {isOpen ? (
            <button
              type="button"
              className="text-xs text-action-info hover:underline"
              onClick={onClose}
            >
              Close
            </button>
          ) : (
            <button
              type="button"
              className="text-xs text-action-info hover:underline"
              onClick={onToggle}
            >
              Show evidence
            </button>
          )}
        </td>
      </tr>
      {isOpen && !!shownDetail && (
        <tr className="bg-bg-elevated/30">
          <td colSpan={6} className="px-4 py-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <h4 className="text-xs font-semibold text-text-muted">
                  Rule
                </h4>
                <p className="text-sm text-text-primary">{issue.rule}</p>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-text-muted">
                  Affected modules
                </h4>
                <p className="text-sm text-text-primary">
                  {issue.affectedModules.join(", ") || "—"}
                </p>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-text-muted">
                  Expected state
                </h4>
                <p className="text-sm text-text-primary">{issue.expected}</p>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-text-muted">
                  Actual state
                </h4>
                <p className="text-sm text-text-primary">{issue.actual}</p>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-text-muted">
                  Evidence
                </h4>
                <p className="text-sm text-text-muted">{issue.evidence}</p>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-text-muted">
                  Recommended correction
                </h4>
                <p className="text-sm text-text-primary">
                  {issue.recommendedCorrection}
                </p>
                {issue.fixable ? (
                  <p className="text-xs text-action-success">
                    Deterministic correction available (approval-gated).
                  </p>
                ) : (
                  <p className="text-xs text-action-warning">
                    No automatic repair — manual investigation / approval
                    required.
                  </p>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
