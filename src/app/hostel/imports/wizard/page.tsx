"use client";

import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { RoleImportWizard } from "@/components/import-wizard/RoleImportWizard";

/**
 * /hostel/imports/wizard — the Hostel / Ops import wizard.
 *
 * Room allotments, mess rebate proofs, and monthly shift rosters. Rebate
 * proofs live-update the mess dues gate + the OIE hall-ticket dues gate.
 */
export default function HostelImportWizardPage() {
  return (
    <AuthGuard allowedRoles={["deputy_warden", "hostel_manager", "chief_warden", "admin", "sysadmin"]}>
      <PageHeader
        title="Hostel / Ops Import Wizard"
        subtitle="Room allotments, mess rebate proofs, and shift rosters — rebates update the dues gate live."
      />
      <RoleImportWizard group="HOSTEL_OPS" />
    </AuthGuard>
  );
}
