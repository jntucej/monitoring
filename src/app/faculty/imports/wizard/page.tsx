"use client";

import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { RoleImportWizard } from "@/components/import-wizard/RoleImportWizard";

/**
 * /faculty/imports/wizard — the Faculty / HOD import wizard.
 *
 * CIE & lab marksheets, attendance sheets, timetables, and course materials.
 * The -1 absent sentinel is preserved; marks land as DRAFT until the exam
 * window is locked.
 */
export default function FacultyImportWizardPage() {
  return (
    <AuthGuard allowedRoles={["faculty", "hod", "oie"]}>
      <PageHeader
        title="Faculty / HOD Import Wizard"
        subtitle="Marksheets, attendance sheets, timetables, and course materials — validate before commit."
      />
      <RoleImportWizard group="FACULTY_HOD" />
    </AuthGuard>
  );
}
