import { SysadminMissionPage } from "@/components/sysadmin/SysadminMissionPage";

// Deep-link alias: opens the single SysAdmin Mission Control page on its
// Governance & Quorum workbench tab. One responsive app (old standalone
// GovernanceConsole page retired — preserved in Desktop backup).
export default function GovernancePage() {
  return <SysadminMissionPage />;
}
