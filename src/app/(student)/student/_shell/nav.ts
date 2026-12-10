import type { NavEntry, NavGroup, NavContext } from "@/components/shell/types";
import type { IconRailGroup } from "@/components/shared/IconRail";
import {
  Home,
  GraduationCap,
  Building2,
  Wallet,
  MessageSquare,
  Compass,
  UserCog,
} from "lucide-react";

// ============================================================================
// JJR23 catalog-parity student navigation.
//
// Top level mirrors the reference's 6 modules:
//   Home · Academics · Hostel & Mess · Fees & Aid · Authority Bridge ·
//   Map & Services
// Everything deeper lives inside those modules (drawer + detail routes),
// not in the rail — the reference keeps the student from hunting through
// nested menus.
//
// Catalog visibility rules are evaluated HERE (pure predicates over
// NavContext), never inside a component:
//   - Hostel & Mess is residential-gated: a day scholar's rail renders 5
//     items (the reference's "hide Hostel for day scholars" rule).
//   - Fees & Aid is NOT residential: every student pays fees and may receive
//     aid, so it stays visible for day scholars too.
//   - SOS stays reachable from Home + the global SOS button; support
//     items are nested under Authority Bridge / Map & Services.
// ============================================================================

const isHosteller = (ctx: NavContext) => ctx.residentialStatus === "hosteller";

export const STUDENT_NAV: NavEntry[] = [
  { kind: "link", href: "/student/dashboard", label: "Home", icon: Home },
  {
    kind: "group",
    id: "academics",
    label: "Academics",
    icon: GraduationCap,
    children: [
      { href: "/student/academics", label: "Academic Command Centre" },
      { href: "/student/marks", label: "Marks & Grades" },
      { href: "/student/attendance", label: "Attendance Summary" },
      { href: "/student/attendance/live", label: "Live Attendance" },
      { href: "/student/session-overview", label: "Session Overview" },
      { href: "/student/session-distribution", label: "Session Distribution" },
      { href: "/student/attendance/dispute", label: "File Attendance Dispute" },
      { href: "/student/attendance-calendar", label: "Attendance Calendar" },
      { href: "/student/today-class", label: "Today's Classes" },
      { href: "/student/timetable", label: "Class Timetable" },
      { href: "/student/class-dashboard", label: "Class Dashboard" },
      { href: "/student/exams", label: "Exam Schedule" },
      { href: "/student/assignments", label: "Assignments" },
      { href: "/student/materials", label: "Study Materials" },
      { href: "/student/class-requests", label: "Class Requests" },
      { href: "/student/coordinator", label: "Class Rep (CR) Portal" },
      { href: "/student/calendar", label: "My Calendar" },
      { href: "/student/my-events", label: "My Events" },
      { href: "/student/library", label: "Library Books" },
      { href: "/student/achievements", label: "Achievements" },
      { href: "/student/knowledge", label: "Help & Knowledge" },
    ],
  },
  {
    kind: "group",
    id: "hostel-mess",
    label: "Hostel & Mess",
    icon: Building2,
    when: isHosteller,
    children: [
      { href: "/student/passes", label: "Active Gate Passes", when: isHosteller },
      { href: "/student/permissions", label: "My Requests", when: isHosteller },
      { href: "/student/permissions/new", label: "New Outing / Leave Request", when: isHosteller },
      { href: "/student/hostel-mess", label: "Hostel & Mess Module" },
      { href: "/student/mess", label: "Mess Overview" },
      { href: "/student/mess/token", label: "Meal Token & Menu" },
      { href: "/student/mess/reviews", label: "Meal Reviews" },
      { href: "/student/mess/special", label: "Special Meals" },
      { href: "/student/mess-bill", label: "Mess Bill" },
    ],
  },
  {
    kind: "group",
    id: "fees-aid",
    label: "Fees & Aid",
    icon: Wallet,
    children: [
      { href: "/student/fees", label: "Fees & Dues" },
      { href: "/student/scholarships", label: "Scholarships (ePASS)" },
    ],
  },
  {
    kind: "group",
    id: "authority-bridge",
    label: "Authority Bridge",
    icon: MessageSquare,
    children: [
      { href: "/student/bridge", label: "Class Feed & Agent" },
      { href: "/chat", label: "Group Chat & Bot" },
      { href: "/student/complaints", label: "Complaints & Tickets" },
      { href: "/student/complaints/new", label: "New Complaint" },
      { href: "/student/anti-ragging", label: "Anti-Ragging Report" },
    ],
  },
  {
    kind: "group",
    id: "map-services",
    label: "Map & Services",
    icon: Compass,
    children: [
      { href: "/student/services", label: "Campus & Services" },
      { href: "/student/sos", label: "Emergency SOS" },
      { href: "/student/campus", label: "Campus Feed" },
      { href: "/student/history", label: "Gate Scan History" },
      { href: "/student/activity", label: "My Activity" },
      { href: "/student/recap", label: "Monthly Recap" },
    ],
  },
  {
    kind: "group",
    id: "account",
    label: "Account & ID",
    icon: UserCog,
    children: [
      { href: "/student/id", label: "Digital ID Card" },
      { href: "/student/notifications", label: "Notifications" },
      { href: "/student/profile", label: "Profile & Settings" },
    ],
  },
];

// The reference's mobile bottom tab bar = the 6 top-level modules. Day
// scholars see 5 (Hostel & Mess filtered out by the catalog visibility rule
// above; Fees & Aid stays visible because fees apply to every student). The
// mobile tab bar resolves these slugs.
export const STUDENT_MOBILE_TABS: Array<{
  key: string;
  label: string;
  href: string;
  icon: typeof Home;
  when?: (ctx: NavContext) => boolean;
}> = [
  { key: "home", label: "Home", href: "/student/dashboard", icon: Home },
  { key: "academics", label: "Academics", href: "/student/academics", icon: GraduationCap },
  { key: "hostel-mess", label: "Hostel", href: "/student/hostel-mess", icon: Building2, when: isHosteller },
  { key: "fees-aid", label: "Fees", href: "/student/fees", icon: Wallet },
  { key: "authority-bridge", label: "Bridge", href: "/student/bridge", icon: MessageSquare },
  { key: "map-services", label: "Map", href: "/student/services", icon: Compass },
];

export const STUDENT_GROUPS: IconRailGroup[] = STUDENT_NAV.filter(
  (e): e is NavGroup => e.kind === "group",
);

export const NAV_STORAGE_KEY = "student-nav-expanded";
