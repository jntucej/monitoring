import { redirect } from "next/navigation";

// Spec §1 — route consolidation: the legacy infrastructure/fleet page is
// absorbed into the /sysadmin/kernel-health workbench (Unified Observability
// sub-tab: Docker/Prometheus/Loki/Postgres/Redis + Rust Autopilot).
// Bookmark-safe redirect.
export default function SysadminInfrastructurePage() {
  redirect("/sysadmin/kernel-health");
}
