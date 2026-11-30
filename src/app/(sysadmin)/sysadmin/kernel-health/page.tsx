import { SysadminMissionPage } from "@/components/sysadmin/SysadminMissionPage";

// Deep-link alias: opens the single SysAdmin Mission Control page on its
// matching workbench tab (Kernel & Infra). Not a separate page — one
// responsive app, one URL per tab for bookmarks.
export default function SysadminKernelHealthPage() {
  return <SysadminMissionPage />;
}
