"use client";

import type {
  StudentActionSignal,
  StudentLiveContext,
  StudentSearchCategory,
} from "@/stores/studentSearchContextStore";

export interface StudentSearchItem {
  id: string;
  title: string;
  subtitle: string;
  category: Exclude<StudentSearchCategory, "all">;
  href: string;
  keywords: string[];
  badge?: string;
  badgeColor?: "default" | "primary" | "secondary" | "success" | "warning" | "danger";
  hostellerOnly?: boolean;
}

export const STUDENT_SEARCH_ITEMS: StudentSearchItem[] = [
  {
    id: "pass-new",
    title: "Apply for Outpass / Leave",
    subtitle: "Submit a new pass or permission request with live stage tracking",
    category: "actions",
    href: "/student/permissions/new",
    keywords: ["pass", "outpass", "leave", "gate pass", "apply", "new", "permission"],
    badge: "Quick Action",
    badgeColor: "primary",
  },
  {
    id: "pass-list",
    title: "My Passes & Approval Tracker",
    subtitle: "Track pending stages, parent consent, and pass history",
    category: "passes",
    href: "/student/permissions",
    keywords: ["passes", "tickets", "status", "approval", "history", "leave"],
  },
  {
    id: "pass-qr",
    title: "Active Pass QR",
    subtitle: "Show QR code for gate entry or exit verification",
    category: "passes",
    href: "/student/qr",
    keywords: ["qr", "gate", "scan", "pass qr", "exit", "entry"],
    badge: "Gate Ready",
    badgeColor: "success",
  },
  {
    id: "digital-id",
    title: "Digital Campus ID",
    subtitle: "View roll number, identity details, and campus ID card",
    category: "passes",
    href: "/student/id",
    keywords: ["id", "digital id", "roll", "identity", "card"],
  },
  {
    id: "mess-qr",
    title: "Rotating Meal QR & Polls",
    subtitle: "Scan meal QR at counter and vote on upcoming meal items",
    category: "mess",
    href: "/student/mess/qr",
    keywords: ["mess", "qr", "meal", "food", "poll", "counter", "scan"],
    badge: "Mess",
    badgeColor: "secondary",
  },
  {
    id: "mess-tokens",
    title: "Meal & Special Event Tokens",
    subtitle: "Check active meal eligibility, session tokens, and special items",
    category: "mess",
    href: "/student/mess/token",
    keywords: ["token", "meal token", "special", "event", "eligibility", "mess"],
  },
  {
    id: "acad-attendance",
    title: "Attendance & What-If Simulator",
    subtitle: "Check subject percentages, threshold meter, and attendance calendar",
    category: "academics",
    href: "/student/attendance",
    keywords: ["attendance", "percentage", "simulator", "absent", "late", "subject", "class"],
  },
  {
    id: "acad-calendar",
    title: "My Calendar & Timetable",
    subtitle: "Classes, exams, events, meals, and campus schedule layers",
    category: "academics",
    href: "/student/calendar",
    keywords: ["calendar", "timetable", "schedule", "classes", "events"],
  },
  {
    id: "campus-notifications",
    title: "Notifications, Alerts & Circulars",
    subtitle: "Unread alerts, official circulars, and campus announcements",
    category: "campus",
    href: "/student/notifications",
    keywords: ["notifications", "alerts", "circulars", "announcements", "unread"],
  },
  {
    id: "campus-sos",
    title: "Emergency SOS & Anti-Ragging",
    subtitle: "Immediate safety alert and anti-ragging reporting/tracking",
    category: "campus",
    href: "/student/sos",
    keywords: ["sos", "emergency", "safety", "anti-ragging", "help"],
    badge: "Safety",
    badgeColor: "danger",
  },
  {
    id: "student-profile",
    title: "Profile, Privacy & Active Sessions",
    subtitle: "Manage personal info, consent scopes, theme, and signed-in sessions",
    category: "campus",
    href: "/student/profile",
    keywords: ["profile", "privacy", "consent", "sessions", "security", "settings"],
  },
];

export function rankStudentSearchItems(params: {
  items: StudentSearchItem[];
  query: string;
  category: StudentSearchCategory;
  recentSignals: StudentActionSignal[];
  liveContext: StudentLiveContext;
}): StudentSearchItem[] {
  const { items, query, category, recentSignals, liveContext } = params;
  const q = query.trim().toLowerCase();

  const recentCategoryBoost = new Map<string, number>();
  recentSignals.slice(0, 6).forEach((sig, idx) => {
    recentCategoryBoost.set(sig.category, (recentCategoryBoost.get(sig.category) ?? 0) + (6 - idx) * 8);
    if (sig.route) {
      recentCategoryBoost.set(sig.route, (recentCategoryBoost.get(sig.route) ?? 0) + (6 - idx) * 14);
    }
  });

  return items
    .filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (item.hostellerOnly && liveContext.residenceMode === "day_scholar") return false;
      if (!q) return true;

      const haystack = [
        item.title,
        item.subtitle,
        item.category,
        liveContext.activeSubjectCode ?? "",
        liveContext.activePassTicket ?? "",
        ...item.keywords,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    })
    .map((item) => {
      let score = 0;
      if (q) {
        if (item.title.toLowerCase().startsWith(q)) score += 60;
        else if (item.title.toLowerCase().includes(q)) score += 35;
        if (item.keywords.some((k) => k.toLowerCase() === q)) score += 45;
      }
      score += recentCategoryBoost.get(item.category) ?? 0;
      score += recentCategoryBoost.get(item.href) ?? 0;
      return { item, score };
    })
    .sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title))
    .map((entry) => entry.item);
}
