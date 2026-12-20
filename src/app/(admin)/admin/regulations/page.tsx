"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  CircleAlert,
  RefreshCw,
  ScrollText,
} from "lucide-react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { AcademicConfigImporter } from "@/components/admin/AcademicConfigImporter";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuthHeaders } from "@/lib/utils";

interface RegulationRow {
  code: string;
  name: string | null;
  program_code: string;
  effective_from: string;
  effective_to_year: number | null;
  status: string;
  version: number;
  description: string | null;
  is_active: boolean;
  min_credits: number;
  max_credits: number;
  attendance_gate_pct: number;
  condonation_floor_pct: number;
  target_batches_label: string | null;
  cloned_from_code: string | null;
  policy_rule_count: number;
  binding_count: number;
  course_count: number;
  updated_at: string | null;
}

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: "bg-action-success/10 text-action-success",
  DRAFT: "bg-action-warning/10 text-action-warning",
  ARCHIVED: "bg-bg-elevated text-text-muted",
};

function StatusBadge({ status }: { status: string }) {
  const cls = STATUS_STYLES[status] ?? "bg-bg-elevated text-text-secondary";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${cls}`}
    >
      {status}
    </span>
  );
}

async function fetchRegulations(): Promise<RegulationRow[]> {
  const res = await fetch("/api/admin/regulations", {
    headers: getAuthHeaders(),
    cache: "no-store",
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) {
    throw new Error(body?.message ?? `Failed to load regulations (HTTP ${res.status})`);
  }
  return (body.data?.items ?? []) as RegulationRow[];
}

export default function AdminRegulationsPage() {
  const [rows, setRows] = useState<RegulationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await fetchRegulations());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load regulations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeCount = rows.filter((r) => r.status === "ACTIVE").length;
  const draftCount = rows.filter((r) => r.status === "DRAFT").length;
  const totalCourses = rows.reduce((sum, r) => sum + r.course_count, 0);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-4 sm:px-6 md:py-6 lg:px-8">
      <PageHeader
        title="Regulations"
        subtitle="Manage academic regulations, policy rules, branch bindings and their courses"
      />

      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Configure academic regulations and their policy rules, branch bindings and courses — either one by one or via validated JSON bulk import."
        why="Publishing an ACTIVE regulation changes attendance gates, credit limits and branch allocation for every student it binds. Drafts stay safe until the principal publish workflow approves them."
        contextLabel="Academic Regulations"
        statusPill={`${rows.length} regulation${rows.length === 1 ? "" : "s"} · ${activeCount} active`}
        statusTone={draftCount > 0 ? "warn" : "ok"}
        statusSummary={
          loading
            ? "Loading regulations…"
            : rows.length === 0
              ? "No regulations configured yet. Load the sample JSON template to create your first draft regulation."
              : `${activeCount} active, ${draftCount} draft, ${totalCourses} active course${totalCourses === 1 ? "" : "s"} linked across ${rows.length} regulation${rows.length === 1 ? "" : "s"}.`
        }
        primaryAction={{ label: "Subjects", href: "/admin/subjects" }}
        secondaryAction={{ label: "Faculty Assignments", href: "/admin/faculty-assignments" }}
      />

      <WidgetBoundary title="Bulk regulation import">
        <AcademicConfigImporter
          mode="regulations"
          title="Import regulations from JSON"
          description="Import one or many regulations with nested policy rules, branch bindings and courses. Validate first to preview every create/update diff; nothing is written until you commit."
          onCommitted={load}
        />
      </WidgetBoundary>

      <WidgetBoundary title="Current regulations">
        <section className="overflow-hidden rounded-2xl border border-border bg-bg-surface shadow-sm">
          <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-action-primary/10 text-action-primary">
              <ScrollText className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-bold text-text-primary">
                Current regulations
              </h2>
              <p className="text-xs text-text-muted">
                Live from academic_regulations · updates after a committed import
              </p>
            </div>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-bg-elevated px-3 py-1.5 text-xs font-semibold text-text-secondary transition-colors hover:text-text-primary disabled:opacity-50"
            >
              <RefreshCw
                className={`size-3.5 ${loading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>

          {loading && rows.length === 0 ? (
            <div className="space-y-2 p-4 sm:p-5">
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
          ) : error ? (
            <div className="flex items-start gap-2 p-5 text-sm text-action-danger">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">Could not load regulations</p>
                <p className="text-xs text-text-secondary">{error}</p>
              </div>
            </div>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center gap-2 p-10 text-center">
              <BookOpen className="size-8 text-text-muted" aria-hidden="true" />
              <p className="text-sm font-semibold text-text-primary">
                No regulations yet
              </p>
              <p className="max-w-md text-xs text-text-secondary">
                Use the importer above and click “Load sample” to start from a
                valid template. Regulations are created as DRAFT and published
                through the principal governance workflow.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-muted">
                    <th className="px-4 py-2.5 font-semibold sm:px-5">Code</th>
                    <th className="px-4 py-2.5 font-semibold">Name</th>
                    <th className="px-4 py-2.5 font-semibold">Program</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Effective</th>
                    <th className="px-4 py-2.5 font-semibold">Credits</th>
                    <th className="px-4 py-2.5 font-semibold">Attendance</th>
                    <th className="px-4 py-2.5 font-semibold">Rules</th>
                    <th className="px-4 py-2.5 font-semibold">Bindings</th>
                    <th className="px-4 py-2.5 font-semibold">Courses</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => (
                    <tr key={r.code} className="hover:bg-bg-elevated/40">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-text-primary sm:px-5">
                        {r.code}
                        <span className="ml-1.5 font-sans text-[10px] font-normal text-text-muted">
                          v{r.version}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-text-primary">{r.name ?? "—"}</p>
                        {r.cloned_from_code && (
                          <p className="text-[11px] text-text-muted">
                            cloned from {r.cloned_from_code}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-text-secondary">
                        {r.program_code}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={r.status} />
                        {r.is_active && r.status !== "ACTIVE" && (
                          <span className="ml-1 text-[10px] text-text-muted">active flag</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-text-secondary">
                        {r.effective_from}
                        {r.effective_to_year ? ` → ${r.effective_to_year}` : ""}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-text-secondary">
                        {r.min_credits}–{r.max_credits}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-text-secondary">
                        {r.attendance_gate_pct}% / {r.condonation_floor_pct}%
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-text-secondary">
                        {r.policy_rule_count}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-text-secondary">
                        {r.binding_count}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-text-secondary">
                        {r.course_count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-border bg-bg-elevated/30 px-4 py-2.5 text-[11px] text-text-muted sm:px-5">
            <CheckCircle2 className="size-3.5 shrink-0 text-action-success" aria-hidden="true" />
            ACTIVE regulations are published only through the principal governance
            workflow. JSON import can create or edit DRAFT / ARCHIVED rows, or
            round-trip an already ACTIVE regulation without changing its state.
          </div>
        </section>
      </WidgetBoundary>

      <DrillDownNav
        links={[
          { href: "/admin/academic", label: "Academic Hub" },
          { href: "/admin/subjects", label: "Subjects" },
          { href: "/admin/faculty-assignments", label: "Faculty Assignments" },
          { href: "/admin/classes", label: "Classes" },
        ]}
      />
    </div>
  );
}
