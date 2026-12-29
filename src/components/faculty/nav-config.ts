import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  LayoutDashboard,
  ListChecks,
  Map as MapIcon,
  ShieldCheck,
  UserCog,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { FacultyGKNav } from "@/lib/faculty-gatekeeper-types";

/**
 * Icon registry keyed by the catalog `icon` slug. Unknown slugs fall back to
 * the dashboard icon so a newly seeded catalog row never breaks the rail.
 */
export const FACULTY_ICONS: Record<string, LucideIcon> = {
  gauge: LayoutDashboard,
  clipboard: ClipboardCheck,
  list: ListChecks,
  users: Users,
  shield: ShieldCheck,
  calendar: CalendarDays,
  user: UserCog,
  book: BookOpen,
  map: MapIcon,
};

export function resolveFacultyIcon(icon?: string | null): LucideIcon {
  if (icon && FACULTY_ICONS[icon]) return FACULTY_ICONS[icon];
  return LayoutDashboard;
}

export interface FacultyNavItem {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
}

export interface FacultyNavGroup {
  id: string;
  label: string;
  icon: LucideIcon;
  items: FacultyNavItem[];
}

interface GroupDef {
  id: string;
  label: string;
  icon: LucideIcon;
  matches: (item: FacultyNavItem) => boolean;
}

const GROUP_DEFS: GroupDef[] = [
  {
    id: "teaching",
    label: "Teaching",
    icon: LayoutDashboard,
    matches: (item) =>
      item.key === "overview" ||
      item.key === "attendance" ||
      item.key === "attendance-take" ||
      item.href.startsWith("/faculty/attendance"),
  },
  {
    id: "classroom",
    label: "Classroom",
    icon: BookOpen,
    matches: (item) =>
      item.key === "marks" ||
      item.key === "assignments" ||
      item.key === "materials" ||
      item.key === "academics" ||
      item.href.startsWith("/faculty/marks") ||
      item.href.startsWith("/faculty/assignments") ||
      item.href.startsWith("/faculty/materials") ||
      item.href.startsWith("/faculty/academics"),
  },
  {
    id: "planning",
    label: "Planning",
    icon: CalendarDays,
    matches: (item) =>
      item.key === "schedule" || item.href.startsWith("/faculty/schedule"),
  },
  {
    id: "account",
    label: "Account",
    icon: UserCog,
    matches: (item) =>
      item.key === "profile" || item.href.startsWith("/faculty/profile"),
  },
];

/**
 * Bucket the merged catalog nav into grouped categories. Item order inside
 * every group follows the catalog order; unknown items land in "More".
 */
export function buildFacultyNavGroups(nav: FacultyGKNav[]): FacultyNavGroup[] {
  const items: FacultyNavItem[] = nav.map((item) => ({
    key: item.key || item.href,
    label: item.label,
    href: item.href,
    icon: resolveFacultyIcon(item.icon),
  }));

  const used = new Set<string>();
  const groups: FacultyNavGroup[] = [];
  for (const def of GROUP_DEFS) {
    const matched = items.filter((item) => !used.has(item.key) && def.matches(item));
    matched.forEach((item) => used.add(item.key));
    if (matched.length > 0) {
      groups.push({ id: def.id, label: def.label, icon: def.icon, items: matched });
    }
  }
  const rest = items.filter((item) => !used.has(item.key));
  if (rest.length > 0) {
    groups.push({ id: "more", label: "More", icon: BookOpen, items: rest });
  }
  return groups;
}

export const FACULTY_BOTTOM_NAV: FacultyNavItem[] = [
  { key: "overview", href: "/faculty", label: "Workbench", icon: LayoutDashboard },
  { key: "attendance", href: "/faculty/attendance", label: "Attendance", icon: ClipboardCheck },
  { key: "attendance-take", href: "/faculty/attendance/take", label: "Take", icon: ListChecks },
  { key: "academics", href: "/faculty/academics", label: "Academics", icon: Users },
];

export function isFacultyNavActive(
  pathname: string | null | undefined,
  href: string,
): boolean {
  if (!pathname) return false;
  if (href === "/faculty") return pathname === "/faculty";
  if (href === "/faculty/attendance") {
    return (
      pathname === "/faculty/attendance" ||
      pathname === "/faculty/attendance/" ||
      (pathname.startsWith("/faculty/attendance/") &&
        !pathname.startsWith("/faculty/attendance/take"))
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

const EXTRA_LABELS: Array<{ prefix: string; label: string }> = [
  { prefix: "/faculty/attendance/command-center", label: "Attendance Command Center" },
  { prefix: "/faculty/attendance/pre-class", label: "Pre-Class Confirmation" },
  { prefix: "/faculty/attendance/live", label: "Live Attendance" },
  { prefix: "/faculty/attendance/take", label: "Take Attendance" },
  { prefix: "/faculty/attendance/import", label: "Attendance Import" },
  { prefix: "/faculty/attendance/period-review", label: "Period Review" },
  { prefix: "/faculty/periods", label: "Period" },
  { prefix: "/faculty/marks/student", label: "Student Marks" },
  { prefix: "/faculty/assignments", label: "Assignment" },
  { prefix: "/faculty/mentees", label: "Mentee" },
  { prefix: "/faculty/academics", label: "Academics" },
  { prefix: "/faculty/notifications", label: "Notifications" },
  { prefix: "/faculty/teaching-history", label: "Teaching History" },
  { prefix: "/faculty/spatial-map", label: "Spatial Map" },
  { prefix: "/faculty/timetable", label: "Timetable" },
  { prefix: "/faculty/imports", label: "Import Wizard" },
];

export function getFacultyPageLabel(pathname: string | null | undefined): string {
  if (!pathname) return "Faculty Console";
  for (const extra of EXTRA_LABELS) {
    if (pathname === extra.prefix || pathname.startsWith(`${extra.prefix}/`)) {
      return extra.label;
    }
  }
  for (const item of FACULTY_BOTTOM_NAV) {
    if (isFacultyNavActive(pathname, item.href)) return item.label;
  }
  return "Faculty Console";
}
