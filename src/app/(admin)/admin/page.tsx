import AdminControlPlane from "@/components/admin/AdminControlPlane";

/**
 * Admin Control Plane — single-page 8-workbench steward dashboard.
 *
 * Hard-replaces the legacy /admin/overview landing with the unified
 * CEJ Admin Control Plane & Office Steward Dashboard. Legacy /admin/* deep
 * links still resolve to their own pages; this is the new root.
 */
export default function AdminDashboardPage() {
  return <AdminControlPlane />;
}