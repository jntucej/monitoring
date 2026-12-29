import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { GovernanceModules as SysAdminGovernanceModules } from "@/components/sysadmin/SysAdminGovernanceModules";
import { SysAdminControlPanel } from "@/components/sysadmin/SysAdminControlPanel";

/**
 * /sysadmin/roles — Role Hierarchy module as its own page.
 * Sequential 6-hierarchy Role DAG (link) + governance modules grid + control panel.
 */
export default function SysadminRolesPage() {
  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="mx-auto max-w-[1440px] space-y-4">
        <div>
          <h1 className="text-base sm:text-xl font-bold tracking-tight text-text-primary">
            Role Hierarchy
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            Sequential 6-hierarchy Role DAG (polar / tree) + governance modules grid.
          </p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-4">
            <a
              href="/sysadmin/roles"
              className="surface-card block p-4 hover:bg-bg-elevated transition-colors"
            >
              <div className="text-sm font-semibold text-text-primary">Role Hierarchy Map →</div>
              <div className="text-xs text-text-muted mt-0.5">
                Open the full 6-hierarchy Role DAG on its own page.
              </div>
            </a>
            <SysAdminGovernanceModules />
          </div>
          <SysAdminControlPanel />
        </div>
      </div>
      <DrillDownNav
        links={[
          { href: "/sysadmin", label: "Home" },
          { href: "/sysadmin/center", label: "Center" },
          { href: "/sysadmin/infrastructure", label: "Infrastructure" },
          { href: "/sysadmin/security", label: "Security" },
          { href: "/sysadmin/gates", label: "Gates" },
          { href: "/sysadmin/settings", label: "Settings" },
        ]}
      />
    </div>
  );
}
