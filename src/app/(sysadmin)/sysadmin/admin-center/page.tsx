import { redirect } from "next/navigation";

// Spec §1 — route consolidation: the legacy admin-center (backup/ops hub) is
// superseded by the consolidated /sysadmin/kernel-health workbench.
// Bookmark-safe: redirect rather than delete.
export default function SysadminAdminCenterPage() {
  redirect("/sysadmin/kernel-health");
}
