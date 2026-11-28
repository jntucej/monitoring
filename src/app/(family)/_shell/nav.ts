import type { NavEntry, NavGroup } from "@/components/shell/types";
import type { IconRailGroup } from "@/components/shared/IconRail";
import { Heart, Users, MapPin } from "lucide-react";

/**
 * The Family & Guest shell: EXACTLY 2 routes. PARENT / GUARDIAN (ward consent
 * + academic/dues pulse) and VISITOR (ephemeral guest pass) are filtered live
 * from the catalog; action permissions adjust per sub-role without extra pages.
 */
export const FAMILY_NAV: NavEntry[] = [
  { kind: "link", href: "/family", label: "Ward & Passes", icon: Heart },
  {
    kind: "group",
    id: "family",
    label: "Family OS",
    icon: Users,
    children: [
      { href: "/family", label: "Ward Pulse & Step-2 Consent" },
      { href: "/family/passes", label: "Pass History & Wayfinding" },
    ],
  },
];

export const FAMILY_GROUPS: IconRailGroup[] = FAMILY_NAV.filter(
  (e): e is NavGroup => e.kind === "group",
);

export const NAV_STORAGE_KEY = "family-os-nav-expanded";
