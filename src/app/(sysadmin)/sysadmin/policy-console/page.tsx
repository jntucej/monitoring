import { SysadminMissionPage } from "@/components/sysadmin/SysadminMissionPage";

// Deep-link alias: opens the single SysAdmin Mission Control page on its
// matching workbench tab (Governance, Role DAG & Quorum — Custodian View). One responsive app.
export default function SysadminPolicyConsolePage() {
  return <SysadminMissionPage />;
}
