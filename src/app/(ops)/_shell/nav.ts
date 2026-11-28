import type { NavEntry, NavGroup } from "@/components/shell/types";
import type { IconRailGroup } from "@/components/shared/IconRail";
import { LayoutDashboard, Wrench } from "lucide-react";

/**
 * The Ops & Estate OS surface: EXACTLY 2 routes. The active sub-role
 * (MESS_INCHARGE / CARETAKER / SUPERVISOR / WORKER) is filtered live from the
 * catalog; action permissions + layout complexity adjust per sub-role without
 * extra pages. WORKER renders the mobile-first task-card variant (zero tables).
 */
export const OPS_NAV: NavEntry[] = [
  { kind: "link", href: "/ops", label: "Live Ops Shift", icon: LayoutDashboard },
  {
    kind: "group",
    id: "ops-os",
    label: "Work Orders",
    icon: Wrench,
    children: [
      { href: "/ops", label: "Live Shift & Headcount" },
      { href: "/ops/work-orders", label: "Ledger, Tickets & Map" },
    ],
  },
];

export const OPS_GROUPS: IconRailGroup[] = OPS_NAV.filter(
  (e): e is NavGroup => e.kind === "group",
);

export const NAV_STORAGE_KEY = "ops-os-nav-expanded";
