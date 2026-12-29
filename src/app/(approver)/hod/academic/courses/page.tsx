"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useApiResource } from "@/hooks/useApiResource";
import { Table, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface CourseRow {
  code: string;
  title: string;
  branchCode: string;
  regulationCode: string;
  semesterNumber: number;
  credits: number;
  isActive: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export default function HodAcademicCoursesPage() {
  const { data, loading, error } = useApiResource<{ data: CourseRow[] }>(
    "/api/academic/courses",
    { ttlMs: 30_000 }
  );
  const rows = Array.isArray(data?.data) ? data.data : [];

  if (loading) return <div className="min-h-[300px] flex items-center justify-center">Loading courses…</div>;
  if (error) return <div className="p-4 text-red-600">{error}</div>;

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="Review courses mapped to branches and regulations. HOD view is read-only."
        why="Courses are the subjects taught in classes; confirm the offering before assigning faculty."
        contextLabel="Courses"
        statusTone="info"
        statusSummary={`${rows.length} course(es) · ${rows.filter((r) => r.isActive).length} active`}
        primaryAction={{ label: "Back to Academic", href: "/hod/academic" }}
        secondaryActions={[
          { label: "Programs", href: "/hod/academic/programs" },
          { label: "Branches", href: "/hod/academic/branches" },
        ]}
      />

      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Table className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-semibold">Courses</span>
        </div>
        {rows.length === 0 ? (
          <div className="text-muted-foreground text-sm py-4">No courses found.</div>
        ) : (
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-left text-muted-foreground border-b border-border">
                <th className="pb-2">Code</th>
                <th className="pb-2">Title</th>
                <th className="pb-2">Branch</th>
                <th className="pb-2">Regulation</th>
                <th className="pb-2">Sem</th>
                <th className="pb-2">Credits</th>
                <th className="pb-2">Status</th>
                <th className="pb-2 text-right">Dry-run delete</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code} className="border-b border-border last:border-0">
                  <td className="py-2 font-mono text-xs">{r.code}</td>
                  <td className="py-2">{r.title}</td>
                  <td className="py-2 text-xs">{r.branchCode}</td>
                  <td className="py-2 text-xs">{r.regulationCode}</td>
                  <td className="py-2 text-center">{r.semesterNumber}</td>
                  <td className="py-2 text-center">{r.credits}</td>
                  <td className="py-2">
                    <Badge variant={r.isActive ? "success" : "error"}>
                      {r.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </td>
                  <td className="py-2 text-right">
                    <button
                      className="text-xs text-muted-foreground hover:text-red-600 underline"
                      onClick={() => void fetch(`/api/academic/courses/${encodeURIComponent(r.code)}/dry-run`, { method: "POST" })}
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
