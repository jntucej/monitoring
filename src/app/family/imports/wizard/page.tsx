"use client";

import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { RoleImportWizard } from "@/components/import-wizard/RoleImportWizard";

/**
 * /family/imports/wizard — the Student / Parent upload wizard.
 *
 * Fee & challan receipts, result/registration PDFs, and pass proofs. These
 * land as PENDING approval — they never write live records directly.
 */
export default function FamilyImportWizardPage() {
  return (
    <AuthGuard allowedRoles={["student", "parent", "guardian", "visitor"]}>
      <PageHeader
        title="My Uploads"
        subtitle="Fee receipts, registration PDFs, and pass proofs — submitted for approval, never auto-live."
      />
      <RoleImportWizard group="STUDENT_PARENT" />
    </AuthGuard>
  );
}
