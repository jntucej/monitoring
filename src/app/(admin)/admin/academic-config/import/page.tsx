"use client";

import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { ImportWizard } from "@/components/import-wizard/ImportWizard";

/**
 * /admin/academic-config/import — the reusable seven-stage import wizard.
 *
 * System A (academic config) uses payload validation against
 * /api/admin/academic-config/bulk/validate|commit (no batchCode, skipInvalid
 * honored, revalidate-before-commit). Systems B/C (students/staff) use the
 * existing staged batch lifecycle via /api/admin/imports/{students,staff}.
 * Server owns batch/expiry/ownership/idempotency; the client never commits
 * local edits and never probes commit status.
 */
export default function AcademicConfigImportPage() {
  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"]}>
      <PageHeader
        title="Academic configuration import"
        subtitle="Validate-first, commit-reviewed import across academic config, students, and staff."
      />
      <ImportWizard />
    </AuthGuard>
  );
}