"use client";

/**
 * /student/library — library items, overdue books, and renewals.
 * Restored (was removed 2026-12). Consumes GET/POST /api/student/library.
 */
import { StudentLibraryPage } from "@/components/student/StudentLibraryPage";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function LibraryPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Library</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Browse library items, check due dates, and renew or reserve books"
        contextLabel="Library & Resources"
        statusSummary="Overdue items and upcoming due dates surface at the top; renewals post back to the library system."
        why="Clear overdues before they block hall ticket or transcript release."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      <StudentLibraryPage />
      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
