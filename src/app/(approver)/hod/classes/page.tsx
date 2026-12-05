"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useApiResource } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ClassesView } from "../_shared/ClassesView";
import { Plus, Calendar, BookOpen } from "lucide-react";
import Link from "next/link";

interface ClassItem {
  id: string;
  name: string | null;
  section: string;
  year: number;
}

export default function ClassesPage() {
  const { data: classesData } = useApiResource<{ data: ClassItem[] }>("/api/classes", { ttlMs: 30_000 });
  const classes = Array.isArray(classesData?.data) ? classesData.data : [];

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="Manage your department's classes: view rosters, assign teachers, and configure weekly timetables."
        why="Each class gets its own timetable. Configure periods, assign subjects, and track attendance per class."
        contextLabel="Department Classes"
        statusTone="info"
        statusSummary={`${classes.length} classes · Click any class to configure its timetable`}
        primaryAction={{ label: "Today Overview", href: "/hod/home" }}
        secondaryActions={[
          { label: "Faculty Directory", href: "/hod/faculty/directory" },
          { label: "Student Directory", href: "/hod/students" },
        ]}
      />

      {/* Class cards with Manage buttons */}
      {classes.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {classes.map((c) => (
            <div key={c.id} className="rounded-xl border border-border bg-surface p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium text-text-primary">{c.name ?? `Class ${c.section}`}</div>
                  <div className="text-xs text-text-muted">Year {c.year} · Section {c.section}</div>
                </div>
                <BookOpen className="h-5 w-5 text-indigo-600" />
              </div>
              <div className="flex gap-2">
                <Link
                  href={`/hod/classes/${encodeURIComponent(c.id)}/timetable`}
                  className="flex-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 text-center flex items-center justify-center gap-1"
                >
                  <Calendar className="h-3.5 w-3.5" /> Timetable
                </Link>
                <Link
                  href={`/hod/classes/${encodeURIComponent(c.id)}/teacher`}
                  className="flex-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated text-center"
                >
                  Teacher
                </Link>
                <Link
                  href={`/hod/classes/${encodeURIComponent(c.id)}/representatives`}
                  className="flex-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated text-center"
                >
                  Reps
                </Link>
              </div>
              <Link
                href={`/hod/classes/${encodeURIComponent(c.id)}/attendance`}
                className="block w-full rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 text-center"
              >
                Attendance overview →
              </Link>
            </div>
          ))}
        </div>
      )}

      <ClassesView />
      <div className="flex gap-2">
        <Link
          href="/hod/classes/create"
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 flex items-center gap-2"
        >
          <Plus className="h-4 w-4" /> Create Class
        </Link>
      </div>
    <DrillDownNav links={[
  { href: "/hod/home", label: "Home" },
  { href: "/hod/approvals", label: "Approvals" },
  { href: "/hod/faculty/directory", label: "Faculty" },
  { href: "/hod/students", label: "Students" },
  { href: "/hod/classes", label: "Classes" }
]} />
</div>
  );
}
