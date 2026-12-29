"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useApiResource } from "@/hooks/useApiResource";
import { BookOpen, Users, Calendar, FileText, Clock, Building2 } from "lucide-react";

interface EntityCount {
  code: string;
  name?: string | null;
  title?: string | null;
  short_name?: string | null;
  full_name?: string | null;
  label?: string | null;
  is_active?: boolean;
}

interface ApiList<T> {
  data?: T[];
}

type EntityCard = {
  label: string;
  icon: React.ElementType;
  count: number;
  href: string;
  purpose: string;
};

export default function HodAcademicPage() {
  const programs = useApiResource<ApiList<EntityCount>>("/api/academic/programs", { ttlMs: 30_000 });
  const branches = useApiResource<ApiList<EntityCount>>("/api/academic/branches", { ttlMs: 30_000 });
  const courses = useApiResource<ApiList<EntityCount>>("/api/academic/courses", { ttlMs: 30_000 });
  const years = useApiResource<ApiList<EntityCount>>("/api/academic/years", { ttlMs: 30_000 });
  const entryModes = useApiResource<ApiList<EntityCount>>("/api/academic/entry-modes", { ttlMs: 30_000 });
  const regulations = useApiResource<ApiList<EntityCount>>("/api/academic/regulations", { ttlMs: 30_000 });

  const loading = programs.loading || branches.loading || courses.loading || years.loading || entryModes.loading || regulations.loading;

  const cards: EntityCard[] = [
    {
      label: "Programs",
      icon: Building2,
      count: Array.isArray(programs.data?.data) ? programs.data.data.length : 0,
      href: "/hod/academic/programs",
      purpose: "View and manage academic programs offered by the institution.",
    },
    {
      label: "Branches",
      icon: Users,
      count: Array.isArray(branches.data?.data) ? branches.data.data.length : 0,
      href: "/hod/academic/branches",
      purpose: "View branches (departments) and their activation status.",
    },
    {
      label: "Courses",
      icon: BookOpen,
      count: Array.isArray(courses.data?.data) ? courses.data.data.length : 0,
      href: "/hod/academic/courses",
      purpose: "View courses mapped to branches and regulations.",
    },
    {
      label: "Academic Years",
      icon: Calendar,
      count: Array.isArray(years.data?.data) ? years.data.data.length : 0,
      href: "/hod/academic/years",
      purpose: "View academic year ranges and the current year.",
    },
    {
      label: "Entry Modes",
      icon: FileText,
      count: Array.isArray(entryModes.data?.data) ? entryModes.data.data.length : 0,
      href: "/hod/academic/entry-modes",
      purpose: "View entry modes (regular, lateral, etc.) per program.",
    },
    {
      label: "Regulations",
      icon: Clock,
      count: Array.isArray(regulations.data?.data) ? regulations.data.data.length : 0,
      href: "/hod/academic/regulations",
      purpose: "View academic regulations governing each program.",
    },
  ];

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="Review the academic hierarchy your department depends on: programs, branches, courses, years, entry modes, and regulations."
        why="HODs need a read-only view of the academic structure to confirm class offerings, subject mappings, and regulatory context for their department."
        contextLabel="Academic Hierarchy"
        statusTone="info"
        statusSummary={`${cards.reduce((s, c) => s + c.count, 0)} total hierarchy records across 6 entity types`}
        primaryAction={{ label: "Today Overview", href: "/hod/home" }}
        secondaryActions={[
          { label: "Department Classes", href: "/hod/classes" },
          { label: "Faculty Directory", href: "/hod/faculty/directory" },
        ]}
      />

      {loading ? (
        <div className="animate-pulse flex gap-3 items-center text-muted-foreground">
          <span className="h-8 w-24 rounded-full bg-border"></span>
          <span className="h-8 w-40 rounded-full bg-border"></span>
          <span className="h-8 w-48 rounded-full bg-border"></span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {cards.map((c) => (
            <a
              key={c.label}
              href={c.href}
              className="rounded-xl border border-border bg-card p-4 flex flex-row items-center gap-3 hover:bg-accent transition-colors no-underline"
            >
              <c.icon className="h-5 w-5 text-muted-foreground shrink-0" />
              <div>
                <div className="text-sm font-semibold">{c.label}</div>
                <div className="text-xs text-muted-foreground">{c.purpose}</div>
              </div>
              <div className="ml-auto text-right">
                <div className="text-lg font-bold">{c.count}</div>
                <div className="text-xs text-muted-foreground">records</div>
              </div>
            </a>
          ))}
        </div>
      )}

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
