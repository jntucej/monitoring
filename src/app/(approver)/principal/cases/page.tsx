"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

import Link from "next/link";
import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { PageHeader } from "@/components/principal/shared/PrincipalPageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageLoading as Loading } from "@/components/shared/LoadingStates";
import { formatDateTime } from "@/lib/utils";
import { ChevronRight, FileText } from "lucide-react";
import { useRoleContext } from "@/hooks/useRoleContext";
import type { CaseRow } from "@/lib/institutional/cases";

const CASE_TYPE_LABEL: Record<string, string> = {
  gate_pass: "Gate pass",
  hostel_leave: "Hostel leave",
  hostel_discipline: "Hostel discipline",
  academic_status: "Academic status",
  exam_integrity: "Exam integrity",
  complaint: "Complaint",
  security_incident: "Security incident",
  emergency: "Emergency",
  delegation: "Delegation",
  mess: "Mess",
  medical: "Medical",
};

const RISK_TONE: Record<string, string> = {
  CRITICAL: "bg-red-500/10 text-red-600",
  HIGH: "bg-rose-500/10 text-rose-600",
  MEDIUM: "bg-amber-500/10 text-amber-600",
  LOW: "bg-blue-500/10 text-blue-600",
  NONE: "bg-bg-elevated text-text-muted",
};

/**
 * /principal/cases — the institutional case register.
 * Each case links out to /principal/cases/[id] for the full forensic record.
 */
export default function PrincipalCasesPage() {
  const [filter, setFilter] = useState<"all" | "open" | "closed">("all");

  const { data, loading } = useApiResource<{ success: boolean; data: { cases: CaseRow[]; total: number } }>(
    "/api/cases?limit=100",
    { ttlMs: 15_000 },
  );
  const allRows = (data?.data?.cases ?? []).slice().sort((a, b) => b.created_at.localeCompare(a.created_at));
  const rows = filter === "all" ? allRows : filter === "open" ? allRows.filter((c) => c.state === "OPEN" || c.state === "CREATED") : allRows.filter((c) => c.state !== "OPEN" && c.state !== "CREATED");

  const openCount = allRows.filter((c) => c.state === "OPEN" || c.state === "CREATED").length;
  const closedCount = allRows.length - openCount;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Case Register"
        subtitle="Institutional cases — open any record for its full page"
      />
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Formal disciplinary, academic dishonesty, and institutional inquiry cases"
        why="Formal case tracking preserves forensic documentation, disciplinary evidence, and procedural integrity for serious campus matters."
        contextLabel="Institutional Case Register"
        statusSummary={`${allRows.length} cases on file — ${openCount} open, ${closedCount} closed.`}
        primaryAction={{ label: "Emergency Command", href: "/principal/emergency" }}
        secondaryAction={{ label: "Audit Ledger", href: "/principal/governance/audit" }}
      />

      {/* Filters */}
      <div className="flex items-center gap-2">
        {([
          { key: "all" as const, label: `All (${allRows.length})` },
          { key: "open" as const, label: `Open (${openCount})` },
          { key: "closed" as const, label: `Closed (${closedCount})` },
        ]).map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              filter === f.key
                ? "bg-action-primary text-white"
                : "bg-bg-elevated text-text-secondary hover:bg-bg-surface"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <Loading />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No cases match this filter"
          description={allRows.length === 0 ? "No institutional cases on file." : "Try another state filter."}
        />
      ) : (
        <div className="surface-card overflow-x-auto">
          <table className="w-full min-w-[720px] text-xs">
            <thead>
              <tr className="border-b border-border text-left text-text-muted">
                <th className="px-3 py-2.5 font-medium">Risk</th>
                <th className="px-3 py-2.5 font-medium">Case</th>
                <th className="px-3 py-2.5 font-medium">Subject</th>
                <th className="px-3 py-2.5 font-medium">Authority</th>
                <th className="px-3 py-2.5 font-medium">State</th>
                <th className="px-3 py-2.5 font-medium">Opened</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-border-1 last:border-0">
                  <td className="px-3 py-2.5">
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${RISK_TONE[c.risk] ?? RISK_TONE.NONE}`}>
                      {c.risk}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-text-primary">
                    {CASE_TYPE_LABEL[c.type] ?? c.type}
                    <span className="ml-1.5 font-mono text-[11px] text-text-muted">{c.ref}</span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-text-muted">
                    {c.subject_type} · {c.subject_id}
                  </td>
                  <td className="px-3 py-2.5 text-text-secondary">
                    {c.authority_role ?? "ladder"}
                    {c.authority_context ? ` (${c.authority_context})` : ""}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        c.state === "OPEN" || c.state === "CREATED"
                          ? "bg-action-primary/10 text-action-primary"
                          : "bg-bg-elevated text-text-muted"
                      }`}
                    >
                      {c.state}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-text-muted">
                    {formatDateTime(c.created_at)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <Link
                      href={`/principal/cases/${c.id}`}
                      className="inline-flex items-center gap-1 font-semibold text-action-primary hover:underline"
                    >
                      Full record
                      <ChevronRight className="size-3.5" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/principal", label: "Command Center" },
          { href: "/principal/governance/audit", label: "Audit Ledger" },
          { href: "/principal/escalations", label: "Escalations" },
          { href: "/principal/emergency", label: "Emergency" },
        ]}
      />
    </div>
  );
}
