import { CheckSquare, DoorOpen, FileText, LayoutDashboard, Network, Scale, UserCog, Users, type LucideIcon } from "lucide-react";

export interface PrincipalLink {
  kind: "link";
  href: string;
  label: string;
  icon: LucideIcon;
}

export interface PrincipalGroup {
  kind: "group";
  id: string;
  label: string;
  icon: LucideIcon;
  children: Array<{ href: string; label: string }>;
}

export type PrincipalEntry = PrincipalLink | PrincipalGroup;

export const PRINCIPAL_NAV: PrincipalEntry[] = [
  { kind: "link", href: "/principal", label: "Approvals", icon: CheckSquare },
  { kind: "link", href: "/principal/home", label: "Today", icon: LayoutDashboard },
  {
    kind: "group",
    id: "governance-os",
    label: "Governance OS",
    icon: Scale,
    children: [
      { href: "/principal/os", label: "Command & Sign-Offs" },
      { href: "/principal/os/policies", label: "Policy Studio & Rollover" },
      { href: "/principal/os/oversight", label: "Oversight & Emergency" },
    ],
  },
  {
    kind: "group",
    id: "approvals",
    label: "Approvals",
    icon: CheckSquare,
    children: [
      { href: "/principal/approvals", label: "Pending" },
      { href: "/principal/approvals/escalated", label: "Escalated" },
      { href: "/principal/approvals/overdue", label: "Overdue" },
      { href: "/principal/approvals/delegated", label: "Delegated" },
    ],
  },
  {
    kind: "group",
    id: "people",
    label: "People",
    icon: Users,
    children: [
      { href: "/principal/people", label: "People" },
      { href: "/principal/staff", label: "Staff Roster" },
      { href: "/principal/people/departments", label: "Departments" },
      { href: "/principal/people/attendance", label: "Attendance" },
      { href: "/principal/attendance", label: "Class Attendance" },
    ],
  },
  {
    kind: "group",
    id: "operations",
    label: "Operations",
    icon: DoorOpen,
    children: [
      { href: "/principal/operations/gates", label: "Gates" },
      { href: "/principal/operations/hostel", label: "Hostel" },
      { href: "/principal/operations/incidents", label: "Incidents" },
      { href: "/principal/passes", label: "Passes" },
    ],
  },
  {
    kind: "link",
    href: "/principal/examinations",
    label: "Examinations",
    icon: FileText,
  },
  {
    kind: "group",
    id: "governance",
    label: "Governance",
    icon: Scale,
    children: [
      { href: "/principal/contents", label: "Contents" },
      { href: "/principal/governance/audit", label: "Audit" },
      { href: "/principal/cases", label: "Cases" },
      { href: "/principal/attention", label: "Attention" },
      { href: "/principal/decisions", label: "Decisions" },
      { href: "/principal/escalations", label: "Escalations" },
      { href: "/principal/emergency", label: "Emergency" },
      { href: "/principal/governance/delegations", label: "Delegations" },
      { href: "/principal/governance/analytics", label: "Analytics" },
      { href: "/principal/governance/reports", label: "Reports" },
    ],
  },
  { kind: "link", href: "/principal/profile", label: "Profile", icon: UserCog },  { kind: "link", href: "/principal/hierarchy", label: "Hierarchy", icon: Network },
];

/** True when the current URL is the link OR a descendant of it. */
export function isPathActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/principal") return pathname === "/principal";
  return pathname === href || pathname.startsWith(href + "/");
}

/** True when any child of the group is the current URL. */
export function isGroupActive(
  pathname: string | null,
  group: PrincipalGroup
): boolean {
  return group.children.some((c) => isPathActive(pathname, c.href));
}

export const NAV_STORAGE_KEY = "principal-nav-expanded";
