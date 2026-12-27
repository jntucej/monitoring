import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { ImportHistoryPanel } from "@/components/admin/ImportHistoryPanel";

/**
 * /admin/academic-config/imports — history/activity for staged (B/C) imports,
 * reusing the existing provenance-preserving history panel. System A
 * (academic-config) commits are recorded via the audit trail surfaced in the
 * wizard results step; they do not create import_batches rows, so they are not
 * duplicated here.
 */
export default function AcademicConfigImportsPage() {
  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"]}>
      <PageHeader
        title="Import history"
        subtitle="Recent staged imports (students/staff) with provenance. System A audit references appear in the wizard results."
      />
      <ImportHistoryPanel />
    </AuthGuard>
  );
}