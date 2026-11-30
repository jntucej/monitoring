import { redirect } from "next/navigation";

// Spec §1 — route consolidation: the legacy "center" infra page is
// superseded by the consolidated /sysadmin/kernel-health workbench.
// Bookmark-safe: redirect rather than delete.
export default function SysadminCenterPage() {
  redirect("/sysadmin/kernel-health");
}
