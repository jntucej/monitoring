import { BarChart3, BookOpen, BrainCircuit, Calendar, CheckSquare, Clock, FileBarChart, FileText, GraduationCap, LayoutDashboard, Lock, Network, Plus, Star, UserCog, Users, List, type LucideIcon } from "lucide-react";

export interface HodLink {
  kind: "link";
  href: string;
  label: string;
  icon: LucideIcon;
}

export interface HodGroup {
  kind: "group";
  id: string;
  label: string;
  icon: LucideIcon;
  children: Array<{ href: string; label: string }>;
}

export type HodEntry = HodLink | HodGroup;

export const HOD_NAV: HodEntry[] = [
  { kind: "link", href: "/hod/dashboard", label: "HOD OS Dashboard", icon: BrainCircuit },
  { kind: "link", href: "/hod", label: "Approvals", icon: CheckSquare },
  { kind: "link", href: "/hod/home", label: "Today", icon: LayoutDashboard },
  {
    kind: "group",
    id: "approvals",
    label: "Approvals",
    icon: CheckSquare,
    children: [
      { href: "/hod", label: "Queue" },
      { href: "/hod/approvals/escalated", label: "Escalated" },
    ],
  },
  {
    kind: "group",
    id: "faculty",
    label: "Faculty",
    icon: Users,
    children: [
      { href: "/hod/faculty/directory", label: "Directory" },
      { href: "/hod/faculty/attendance", label: "Attendance" },
    ],
  },
  { kind: "link", href: "/hod/students", label: "Students", icon: GraduationCap },
  { kind: "link", href: "/hod/classes", label: "Classes", icon: BookOpen },
  { kind: "link", href: "/hod/classes/create", label: "Create Class", icon: Plus },
  { kind: "link", href: "/hod/representatives", label: "Class Representatives", icon: Users },
  { kind: "link", href: "/hod/schedule", label: "Schedule", icon: Calendar },
  { kind: "link", href: "/hod/contents", label: "Contents", icon: FileText },
  { kind: "link", href: "/hod/pulse", label: "Pulse", icon: BarChart3 },
  { kind: "link", href: "/hod/attendance", label: "Attendance & Perf", icon: Users },
  { kind: "link", href: "/hod/freeze-status", label: "Freeze Status", icon: Lock },
  {
    kind: "group",
    id: "members",
    label: "Members",
    icon: Users,
    children: [
      { href: "/hod/attendance", label: "Attendance & Performance" },
    ],
  },
  { kind: "link", href: "/hod/class-reviews", label: "Class Reviews", icon: Star },
  { kind: "link", href: "/hod/exam-review", label: "Exam Review", icon: GraduationCap },
  { kind: "link", href: "/hod/flexible-class", label: "Flexible Class", icon: Clock },
  { kind: "link", href: "/hod/records", label: "Records Hub", icon: List },
  { kind: "link", href: "/hod/reports", label: "Reports", icon: FileBarChart },
  { kind: "link", href: "/hod/profile", label: "Profile", icon: UserCog },  { kind: "link", href: "/hierarchy", label: "Hierarchy", icon: Network },
];

export function isPathActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/hod") return pathname === "/hod";
  return pathname === href || pathname.startsWith(href + "/");
}

export function isGroupActive(pathname: string | null, group: HodGroup): boolean {
  return group.children.some((c) => isPathActive(pathname, c.href));
}

export const NAV_STORAGE_KEY = "hod-nav-expanded";
