import { redirect } from "next/navigation";

// Spec §1 — route consolidation: the legacy "system" hub is superseded by the
// consolidated /sysadmin/kernel-health workbench. Bookmark-safe redirect.
export default function SysadminSystemPage() {
  redirect("/sysadmin/kernel-health");
}
