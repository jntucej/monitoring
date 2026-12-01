"use client";

import { Suspense, useCallback, useState, useEffect } from "react";
import { MissionControl } from "@/components/sysadmin/mission/MissionControl";
import { PageLoading } from "@/components/shared/LoadingStates";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * SysadminMissionPage — the single, responsive SysAdmin Mission Control page.
 *
 * Every SysAdmin sub-route renders THIS component. Sub-routes deep-link into
 * the right view (via ?view= or the legacy path map). All 40+ workbench views
 * live in this one dashboard — the data is not spread across standalone pages.
 */
type WorkbenchView = string; // any view id MissionControl knows about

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

export function SysadminMissionPage() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const viewParam = (searchParams?.get("view") as string | null) ?? null;
  const initial: WorkbenchView = viewParam ?? ROUTE_TO_VIEW[pathname] ?? "mission";
  const [view, setView] = useState<WorkbenchView>(initial);

  // Keep in sync if ?view= changes (redirects land here)
  useEffect(() => {
    if (viewParam) setView(viewParam);
  }, [viewParam]);

  const onNavigate = useCallback(
    (next: WorkbenchView) => {
      setView(next);
      router.replace(`/sysadmin?view=${next}`, { scroll: false });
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
