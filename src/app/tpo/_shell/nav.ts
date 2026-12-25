import type { NavEntry, NavGroup } from "@/components/shell/types";
import type { IconRailGroup } from "@/components/shared/IconRail";
import {
  LayoutDashboard,
  Building2,
  FileText,
  Users,
  ClipboardList,
  Bell,
  FileCheck,
  GraduationCap,
  Activity,
  Settings,
  Shield,
} from "lucide-react";

export const TPO_NAV: NavEntry[] = [
  { kind: "link", href: "/tpo", label: "Dashboard", icon: LayoutDashboard },
  {
    kind: "group",
    id: "companies",
    label: "Companies",
    icon: Building2,
    children: [
      { href: "/tpo/companies", label: "Company directory" },
    ],
  },
  {
    kind: "group",
    id: "drives",
    label: "Placement Drives",
    icon: ClipboardList,
    children: [
      { href: "/tpo/drives", label: "All drives" },
      { href: "/tpo/approvals", label: "Approval queue" },
    ],
  },
  {
    kind: "group",
    id: "circulars",
    label: "Circulars & Documents",
    icon: FileText,
    children: [
      { href: "/tpo/circulars", label: "Upload circular" },
    ],
  },
  {
    kind: "group",
    id: "eligibility",
    label: "Eligibility",
    icon: GraduationCap,
    children: [
      { href: "/tpo/eligibility", label: "Run eligibility" },
      { href: "/tpo/eligible-students", label: "Eligible students" },
    ],
  },
  {
    kind: "group",
    id: "applications",
    label: "Applications",
    icon: Users,
    children: [
      { href: "/tpo/applications", label: "Track applications" },
    ],
  },
  {
    kind: "group",
    id: "notifications",
    label: "Notifications",
    icon: Bell,
    children: [
      { href: "/tpo/notifications", label: "Campaigns" },
    ],
  },
  {
    kind: "group",
    id: "analytics",
    label: "Analytics & History",
    icon: Activity,
    children: [
      { href: "/tpo/analytics", label: "Analytics" },
      { href: "/tpo/history", label: "Placement history" },
    ],
  },
  { kind: "link", href: "/tpo/config", label: "Configuration & Audit", icon: Settings },
];

export const TPO_GROUPS: IconRailGroup[] = TPO_NAV.filter(
  (e): e is NavGroup => e.kind === "group"
);

export const TPO_NAV_STORAGE_KEY = "tpo-nav-expanded";
