import type { NavEntry, NavGroup } from "@/components/shell/types";
import type { IconRailGroup } from "@/components/shared/IconRail";
import {
  LayoutDashboard, AlertCircle, Home, ScrollText,
} from "lucide-react";

export const CARETAKER_NAV: NavEntry[] = [
  { kind: "link", href: "/caretaker", label: "Complaints", icon: AlertCircle },
  { kind: "link", href: "/caretaker/home", label: "Today", icon: LayoutDashboard },
  {
    kind: "group",
    id: "tickets",
    label: "Tickets",
    icon: AlertCircle,
    children: [
      { href: "/caretaker", label: "Queue" },
      { href: "/caretaker/roster", label: "Roster" },
      { href: "/caretaker/duty", label: "My Duty" },
      { href: "/caretaker/maintenance", label: "Maintenance" },
      { href: "/caretaker/audit", label: "Audit Report" },
    ],
  },
  {
    kind: "group",
    id: "facilities",
    label: "Facilities",
    icon: Home,
    children: [
      { href: "/caretaker/workers", label: "Workers" },
    ],
  },
];

export const CARETAKER_GROUPS: IconRailGroup[] = CARETAKER_NAV.filter(
  (e): e is NavGroup => e.kind === "group"
);

export const NAV_STORAGE_KEY = "caretaker-nav-expanded";
