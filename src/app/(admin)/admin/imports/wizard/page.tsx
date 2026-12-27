"use client";

import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { RoleImportWizard } from "@/components/import-wizard/RoleImportWizard";
import { ImportWizard } from "@/components/import-wizard/ImportWizard";
import { ImportHistoryPanel } from "@/components/admin/ImportHistoryPanel";

/**
 * /admin/imports/wizard — the Admin user-assisted import wizard.
 *
 * Two entry points, both preserving their existing behavior:
 *   1. RoleImportWizard (ADMIN group) — the original bulk student/staff CSV,
 *      UTR challan dedup, and circular flow (/api/users/bulk/* two-phase
 *      validator + staff_profiles CRUD). Unchanged.
 *   2. ImportWizard — the new reusable, system-agnostic import experience
 *      (academic-config JSON + student/staff CSV) with a seven-stage guided
 *      flow, server-owned batches, and read-only history. Added as an
 *      alternate entry point; it does not replace or alter flow #1.
 *
 * The read-only Import History panel surfaces previous import batches
 * (import_batches). It is pure observability — no action controls, and opening
 * it never mutates data.
 */
export default function AdminImportWizardPage() {
  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"]}>
      <PageHeader
        title="Bulk Import Wizard"
        subtitle="Validate-first, quarantine-bad-rows import for students, staff, challans, and circulars."
      />
      <div className="space-y-6">
        <ImportWizard
          sources={["academic-config", "students", "staff"]}
        />
        <RoleImportWizard group="ADMIN" />
        <ImportHistoryPanel />
      </div>
    </AuthGuard>
  );
}
