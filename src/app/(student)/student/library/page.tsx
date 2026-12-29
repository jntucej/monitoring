"use client";

/**
 * /student/library — issued books, due dates, and fines.
 * Restored (was removed 2026-12). Consumes GET /api/student/library.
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
        purpose="Track borrowed books, due dates, and outstanding fines"
        contextLabel="Library & Borrowing"
        statusSummary="Books borrowed through your Digital ID Card appear here with due dates and any fines."
        why="Returning books on time avoids fines and keeps your borrowing privileges active."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      <StudentLibraryPage />
      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
