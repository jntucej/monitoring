import type { NavContext, NavEntry, NavGroup } from "@/components/shell/types";
import type { IconRailGroup } from "@/components/shared/IconRail";
import { LayoutDashboard, FlaskConical, ShieldCheck, Home } from "lucide-react";

const isCaretaker = (ctx: NavContext) => ctx.roles.includes("caretaker");
const notCaretaker = (ctx: NavContext) => !ctx.roles.includes("caretaker");

/**
 * The Hostel & Security OS surface. Warden-tier roles (chief_warden /
 * deputy_warden / hostel_manager / principal) get Gate & Passes + the Warden
 * OS group; the caretaker only gets the permissions surface they are
 * authorized for (the gate/mess/bridge shell calls /api/hostel/state which
 * rejects caretaker), plus a link back to their own console.
 */
export const HOSTEL_OS_NAV: NavEntry[] = [
  {
    kind: "link",
    href: "/hostel/permissions",
    label: "Hostel Permissions",
    icon: ShieldCheck,
  },
  {
    kind: "link",
    href: "/hostel",
    label: "Gate & Passes",
    icon: LayoutDashboard,
    when: notCaretaker,
  },
  {
    kind: "group",
    id: "hostel-os",
    label: "Warden OS",
    icon: FlaskConical,
    when: notCaretaker,
    children: [
      { href: "/hostel", label: "Gate Passes & Curfew" },
      { href: "/hostel/mess-and-config", label: "Mess & facilities.config" },
      { href: "/hostel/bridge-and-telemetry", label: "Bridge & Telemetry" },
    ],
  },
  {
    kind: "link",
    href: "/caretaker",
    label: "Caretaker Console",
    icon: Home,
    when: isCaretaker,
  },
];

export const HOSTEL_OS_GROUPS: IconRailGroup[] = HOSTEL_OS_NAV.filter(
  (e): e is NavGroup => e.kind === "group",
);

export const NAV_STORAGE_KEY = "hostel-os-nav-expanded";
