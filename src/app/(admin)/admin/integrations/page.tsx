"use client";

import { PageHeader } from "@/components/admin/shared/PageHeader";
import { IntegrationsDashboard } from "@/components/sysadmin/IntegrationsDashboard";

export default function AdminIntegrationsPage() {
  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      <PageHeader
        title="Integrations"
        subtitle="Configure external integrations (LMS, LDAP, providers) and trigger syncs"
      />
      <IntegrationsDashboard />
    </div>
  );
}
