import { redirect } from "next/navigation";

// Spec §1 — route consolidation: Redis worker diagnostics are surfaced
// inside the /sysadmin/kernel-health workbench. Bookmark-safe redirect.
export default function SysadminRedisWorkerPage() {
  redirect("/sysadmin/kernel-health");
}
