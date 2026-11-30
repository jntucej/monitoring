import { SysadminMissionPage } from "@/components/sysadmin/SysadminMissionPage";

/**
 * /sysadmin — the single SysAdmin Mission Control page (Mission Control bento
 * canvas). All 5 workbenches live in this one responsive page; the sibling
 * sub-routes are deep-link aliases that open the same page on a specific tab.
 */
export default function SysadminPage() {
  return <SysadminMissionPage />;
}
