import { redirect } from "next/navigation";

// Spec §1 — route consolidation: database health is surfaced inside the
// /sysadmin/kernel-health workbench. Bookmark-safe redirect.
export default function SysadminDatabaseHealthPage() {
  redirect("/sysadmin/kernel-health");
}
