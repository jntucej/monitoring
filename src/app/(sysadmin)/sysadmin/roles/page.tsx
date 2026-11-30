import { SysadminMissionPage } from "@/components/sysadmin/SysadminMissionPage";

// Deep-link alias: opens the single SysAdmin Mission Control page on its
// Roles & Permissions workbench tab. One responsive app (old standalone
// Role Hierarchy Map page retired — preserved in Desktop backup).
export default function RolesPage() {
  return <SysadminMissionPage />;
}
