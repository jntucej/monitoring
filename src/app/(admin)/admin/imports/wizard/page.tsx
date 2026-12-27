"use client";

import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { RoleImportWizard } from "@/components/import-wizard/RoleImportWizard";
import { ImportHistoryPanel } from "@/components/admin/ImportHistoryPanel";

/**
 * /admin/imports/wizard — the Admin user-assisted import wizard.
 *
 * Bulk student/staff CSVs, UTR challan dedup, and circulars, all through the
 * validate-first → quarantine-bad-rows pipeline. Reuses the real
 * /api/users/bulk/* two-phase validator + the staff_profiles CRUD.
 *
 * The read-only Import History panel below surfaces previous import batches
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
        <RoleImportWizard group="ADMIN" />
        <ImportHistoryPanel />
      </div>
    </AuthGuard>
  );
}
