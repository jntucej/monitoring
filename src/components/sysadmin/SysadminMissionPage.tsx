"use client";

import { Suspense, useCallback, useState } from "react";
import { MissionControl } from "@/components/sysadmin/mission/MissionControl";
import { PageLoading } from "@/components/shared/LoadingStates";
import { usePathname, useRouter } from "next/navigation";

/**
 * SysadminMissionPage — the single, responsive SysAdmin Mission Control page.
 *
 * Every SysAdmin sub-route (/sysadmin, /sysadmin/kernel-health,
 * /sysadmin/security-and-topology, /sysadmin/adapters-and-runtime,
 * /sysadmin/policy-console) renders THIS component. The 5 workbenches are
 * not separate pages — they are 5 tabs of one app (desktop collapsible
 * sidebar, mobile 5-thumb bottom bar). The route only sets the initial
 * active workbench so deep-links land on the right tab; the operator can
 * then switch freely within the single page.
 *
 * Mobile-friendly (375px) + desktop-friendly (1440px+) out of the box via
 * the artifact's adaptive viewport logic (collapsible rail <-> bottom tabs).
 */
type WorkbenchView =
  | "mission"
  | "infra"
  | "topology"
  | "governance"
  | "automation"
  | "approvals"
  | "scheduling"
  | "coc"
  | "roles"
  | "policy"
  | "runtime"
  | "settings"
  | "people"
  | "modules"
  | "data"
  | "domains"
  | "gates"
  | "manage";

const ROUTE_TO_VIEW: Record<string, WorkbenchView> = {
  "/sysadmin": "mission",
  "/sysadmin/kernel-health": "infra",
  "/sysadmin/security-and-topology": "topology",
  "/sysadmin/adapters-and-runtime": "automation",
  "/sysadmin/policy-console": "governance",
  "/sysadmin/governance": "governance",
  "/sysadmin/roles": "roles",
  "/sysadmin/approvals": "approvals",
  "/sysadmin/scheduling": "scheduling",
  "/sysadmin/coc": "coc",
  "/sysadmin/policy": "policy",
  "/sysadmin/runtime": "runtime",
  "/sysadmin/settings": "settings",
  "/sysadmin/people": "people",
  "/sysadmin/modules": "modules",
  "/sysadmin/data": "data",
  "/sysadmin/domains": "domains",
  "/sysadmin/gates": "gates",
  "/sysadmin/manage": "manage",
};

const VIEW_TO_ROUTE: Record<WorkbenchView, string> = {
  mission: "/sysadmin",
  infra: "/sysadmin/kernel-health",
  topology: "/sysadmin/security-and-topology",
  governance: "/sysadmin/policy-console",
  automation: "/sysadmin/adapters-and-runtime",
  approvals: "/sysadmin/approvals",
  scheduling: "/sysadmin/scheduling",
  coc: "/sysadmin/coc",
  roles: "/sysadmin/roles",
  policy: "/sysadmin/policy",
  runtime: "/sysadmin/runtime",
  settings: "/sysadmin/settings",
  people: "/sysadmin/people",
  modules: "/sysadmin/modules",
  data: "/sysadmin/data",
  domains: "/sysadmin/domains",
  gates: "/sysadmin/gates",
  manage: "/sysadmin/manage",
};

export function SysadminMissionPage() {
  const pathname = usePathname();
  const router = useRouter();
  const initial = ROUTE_TO_VIEW[pathname] ?? "mission";
  const [view, setView] = useState<WorkbenchView>(initial);

  // Let MissionControl drive its own tab state; the page only seeds it.
  const onNavigate = useCallback(
    (next: WorkbenchView) => {
      setView(next);
      // Mirror to the URL so the operator can share/bookmark the exact tab.
      router.replace(VIEW_TO_ROUTE[next] ?? "/sysadmin", { scroll: false });
    },
    [router],
  );

  return (
    <Suspense fallback={<PageLoading />}>
              <MissionControl view={view} onNavigate={(v) => onNavigate(v as WorkbenchView)} />
    </Suspense>
  );
}

export default SysadminMissionPage;
