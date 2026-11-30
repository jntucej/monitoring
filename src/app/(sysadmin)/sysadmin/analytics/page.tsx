import { SysadminMissionPage } from "@/components/sysadmin/SysadminMissionPage";

// Consolidated deep-link alias: renders the single SysAdmin Mission Control
// page. Legacy standalone dashboard retired; its features live in the
// dashboard workbenches. Backed up on Desktop.
export default function SysadminAliasPage() {
  return <SysadminMissionPage />;
}
