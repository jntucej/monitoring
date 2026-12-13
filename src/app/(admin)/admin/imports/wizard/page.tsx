"use client";

import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { RoleImportWizard } from "@/components/import-wizard/RoleImportWizard";

/**
 * /admin/imports/wizard — the Admin user-assisted import wizard.
 *
 * Bulk student/staff CSVs, UTR challan dedup, and circulars, all through the
 * validate-first → quarantine-bad-rows pipeline. Reuses the real
 * /api/users/bulk/* two-phase validator + the staff_profiles CRUD.
 */
export default function AdminImportWizardPage() {
  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"]}>
      <PageHeader
        title="Bulk Import Wizard"
        subtitle="Validate-first, quarantine-bad-rows import for students, staff, challans, and circulars."
      />
      <RoleImportWizard group="ADMIN" />
    </AuthGuard>
  );
}
