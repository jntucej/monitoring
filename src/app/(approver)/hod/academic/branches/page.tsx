"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useApiResource } from "@/hooks/useApiResource";
import { Table, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface BranchRow {
  code: string;
  shortName: string;
  fullName: string;
  mergedInto: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
}

export default function HodAcademicBranchesPage() {
  const { data, loading, error } = useApiResource<{ data: BranchRow[] }>(
    "/api/academic/branches",
    { ttlMs: 30_000 }
  );
  const rows = Array.isArray(data?.data) ? data.data : [];

  if (loading) return <div className="min-h-[300px] flex items-center justify-center">Loading branches…</div>;
  if (error) return <div className="p-4 text-red-600">{error}</div>;

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="Review branches (departments) and their activation/merger status. HOD view is read-only."
        why="Branches group subjects and classes; the HOD's own department is typically one of these branches."
        contextLabel="Branches"
        statusTone="info"
        statusSummary={`${rows.length} branch(es) · ${rows.filter((r) => r.isActive).length} active`}
        primaryAction={{ label: "Back to Academic", href: "/hod/academic" }}
        secondaryActions={[
          { label: "Programs", href: "/hod/academic/programs" },
          { label: "Courses", href: "/hod/academic/courses" },
        ]}
      />

      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Table className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-semibold">Branches</span>
        </div>
        {rows.length === 0 ? (
          <div className="text-muted-foreground text-sm py-4">No branches found.</div>
        ) : (
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-left text-muted-foreground border-b border-border">
                <th className="pb-2">Code</th>
                <th className="pb-2">Short Name</th>
                <th className="pb-2">Full Name</th>
                <th className="pb-2">Merged Into</th>
                <th className="pb-2">Status</th>
                <th className="pb-2 text-right">Dry-run delete</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code} className="border-b border-border last:border-0">
                  <td className="py-2 font-mono text-xs">{r.code}</td>
                  <td className="py-2">{r.shortName}</td>
                  <td className="py-2">{r.fullName}</td>
                  <td className="py-2 text-xs">{r.mergedInto ?? "—"}</td>
                  <td className="py-2">
                    <Badge variant={r.isActive ? "success" : "error"}>
                      {r.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </td>
                  <td className="py-2 text-right">
                    <button
                      className="text-xs text-muted-foreground hover:text-red-600 underline"
                      onClick={() => void fetch(`/api/academic/branches/${encodeURIComponent(r.code)}/dry-run`, { method: "POST" })}
                    >
                      Preview
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <DrillDownNav links={[
        { href: "/hod/home", label: "Home" },
        { href: "/hod/approvals", label: "Approvals" },
        { href: "/hod/faculty/directory", label: "Faculty" },
        { href: "/hod/students", label: "Students" },
        { href: "/hod/classes", label: "Classes" },
      ]} />
    </div>
  );
}
