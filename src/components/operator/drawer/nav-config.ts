import {
  AlertTriangle,
  BarChart3,
  Bell,
  ClipboardList,
  FilePlus2,
  FileText,
  Fingerprint,
  History,
  IdCard,
  KeyRound,
  LayoutGrid,
  MapPin,
  Megaphone,
  MonitorPlay,
  Network,
  ScanLine,
  ShieldCheck,
  Ticket,
  User,
  UserCheck,
  Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface OperatorNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export interface OperatorNavGroup {
  id: string;
  label: string;
  icon: LucideIcon;
  items: OperatorNavItem[];
}

/**
 * Single source of truth for operator navigation. Used by the desktop rail,
 * the mobile drawer, the mobile bottom nav, and the mobile top-bar title.
 */
export const OPERATOR_NAV_GROUPS: OperatorNavGroup[] = [
  {
    id: "desk",
    label: "Duty Desk",
    icon: ScanLine,
    items: [
      { href: "/operator", label: "Gate Desk", icon: LayoutGrid },
      { href: "/operator/emergency", label: "Emergency Response", icon: AlertTriangle },
      { href: "/operator/advanced", label: "Advanced Desk", icon: MonitorPlay },
      { href: "/operator/gate-records", label: "Gate Records", icon: FileText },
      { href: "/operator/stats", label: "My Stats", icon: BarChart3 },
    ],
  },
  {
    id: "entry",
    label: "Scan & Entry",
    icon: UserCheck,
    items: [
      { href: "/operator/manual-entry", label: "Manual Entry", icon: FilePlus2 },
      { href: "/operator/pass-verification", label: "Pass Verification", icon: ShieldCheck },
      { href: "/operator/claim", label: "Claim Gate", icon: MapPin },
      { href: "/operator/transactions", label: "Transactions", icon: History },
    ],
  },
  {
    id: "review",
    label: "Review",
    icon: ClipboardList,
    items: [
      { href: "/operator/exceptions", label: "Exceptions", icon: Fingerprint },
      { href: "/operator/announcements", label: "Announcements", icon: Megaphone },
      { href: "/operator/hierarchy", label: "Hierarchy", icon: Network },
    ],
  },
  {
    id: "tools",
    label: "Tools",
    icon: Wrench,
    items: [
      { href: "/operator/lookup", label: "Lookup", icon: IdCard },
      { href: "/operator/mode", label: "Gate Mode", icon: ShieldCheck },
      { href: "/operator/cctv-emergency", label: "CCTV & SOS", icon: MonitorPlay },
      { href: "/operator/notifications", label: "Notifications", icon: Bell },
    ],
  },
  {
    id: "account",
    label: "Account",
    icon: User,
    items: [
      { href: "/operator/profile", label: "Profile", icon: User },
      { href: "/operator/password", label: "Password", icon: KeyRound },
      { href: "/operator/kiosk-pin", label: "Kiosk PIN", icon: Ticket },
      { href: "/my-passes", label: "My Passes", icon: Ticket },
    ],
  },
];

export const OPERATOR_BOTTOM_NAV: OperatorNavItem[] = [
  { href: "/operator", label: "Desk", icon: ScanLine },
  { href: "/operator/manual-entry", label: "Manual", icon: FilePlus2 },
  { href: "/operator/transactions", label: "Records", icon: History },
  { href: "/operator/lookup", label: "Lookup", icon: IdCard },
];

export function isOperatorNavActive(pathname: string | null | undefined, href: string): boolean {
  if (!pathname) return false;
  if (href === "/operator") return pathname === "/operator";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function getOperatorPageLabel(pathname: string | null | undefined): string {
  if (!pathname) return "Operator Console";
  for (const group of OPERATOR_NAV_GROUPS) {
    for (const item of group.items) {
      if (isOperatorNavActive(pathname, item.href)) return item.label;
    }
  }
  if (pathname.startsWith("/gate/")) return "Gate Desk";
  return "Operator Console";
}
