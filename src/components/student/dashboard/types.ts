// Shared payload contracts for the student command-center dashboard.
// Mirrors the live responses of the self-scoped endpoints it composes:
//   /api/hub/student · /api/student/dashboard · /api/student/insights
//   /api/student/fees  · /api/config/catalog

export type Trend = "up" | "down" | "flat";
export type DayStatus = "present" | "absent" | "unmarked";

export interface HubData {
  persona: "hosteller" | "day_scholar";
  profile: {
    roll: string | null;
    hostelBlock?: string | null;
    year: number | null;
    section: string | null;
  } | null;
  attendance: { present: number; total: number };
  recentPasses: Array<{
    ticket: string;
    reason: string;
    status: string;
    expected_return_at: string | null;
  }>;
  assignments: Array<{
    title: string;
    due_at: string | null;
    status: string;
  }>;
  activeLockdowns: Array<{
    scope_type: string;
    direction: string | null;
    public_message: string | null;
    expires_at: string | null;
  }>;
  partialErrors: string[];
}

export interface NextClass {
  periodNo: number;
  start: string;
  end: string;
  hall: string;
  faculty: string;
  subject: string | null;
}

export interface DashboardData {
  curfew: {
    today: { score: number; onTime: number; late: number; violations: number };
    thirtyDayAvg: number;
    thirtyDayLate: number;
    trend: Trend;
  };
  monthly: {
    yearMonth: string;
    total: number;
    daily: number;
    home: number;
    daypass: number;
    night: number;
    minutesOut: number;
  };
  activePasses: Array<{
    id: string;
    reason: string;
    from: string;
    to: string;
    status: string;
    qrCode: string;
  }>;
  lastScan: {
    direction: "IN" | "OUT";
    locationName: string;
    reason: string | null;
    timestamp: string;
  } | null;
  attendance: {
    pct: number;
    total: number;
    present: number;
    absent: number;
    unmarked: number;
    lastMonthPct: number | null;
    delta: number | null;
    upcoming: Array<{
      date: string;
      subject: string;
      faculty: string;
      timeIn: string | null;
      timeOut: string | null;
    }>;
    activeLeave: { count: number; statuses: Record<string, number> } | null;
    condonation: { status: string; grounds: string; submittedPct: number } | null;
  };
}

export interface FeesData {
  userId: string;
  totalDue: number;
  totalAid: number;
  netDue: number;
  items: Array<{
    id: string;
    feeType: string;
    amount: number;
    paid: number;
    dueDate: string | null;
    status: string;
    receiptNo: string | null;
    paidAt: string | null;
  }>;
  aid: Array<{ id: string; scheme: string; amount: number; status: string }>;
}

export interface CatalogData {
  examEligibility?: { eligibleMinPct?: number | null } | null;
  facilitiesConfig?: { curfewTime?: string | null; gateMode?: string } | null;
}

export interface InsightsData {
  generatedAt: string;
  identity: {
    name: string;
    rollNo: string | null;
    branch: string | null;
    section: string | null;
    semester: number | null;
    regulation: string | null;
    hostelBlock: string | null;
    isResidential: boolean;
  };
  academic: {
    attendancePct: number | null;
    attendedClasses: number;
    totalClasses: number;
    duesBalanceInr: number;
    disciplinaryClearance: boolean | null;
  };
  attendance: {
    overall: { present: number; absent: number; total: number; pct: number | null };
    daily: Array<{ date: string; status: DayStatus }>;
    monthly: Array<{ month: string; total: number; present: number; pct: number }>;
    weekday: Array<{ dow: number; label: string; total: number; present: number; pct: number }>;
    streaks: { current: number; best: number };
    todayStatus: DayStatus;
    timetable: {
      periods: Array<{
        period_no: number;
        start: string;
        end: string;
        hall: string;
        faculty: string;
        subject: string | null;
      }>;
      flexibleToday: Array<{ type: string; start: string; end: string; hall: string }>;
    };
  };
  marks: {
    overallPct: number | null;
    publishedCount: number;
    subjects: Array<{
      code: string;
      averagePct: number;
      assessments: number;
      latestPublishedAt: string | null;
      trend: Trend;
    }>;
    byExamType: Array<{ examType: string; averagePct: number; count: number }>;
    terms: Array<{ label: string; averagePct: number; count: number }>;
    bestSubject: { code: string; averagePct: number } | null;
    weakestSubject: { code: string; averagePct: number } | null;
  };
  deadlines: Array<{
    id: string;
    kind: "assignment" | "fee" | "exam" | "pass" | "library";
    title: string;
    detail: string;
    dueAt: string;
    daysLeft: number | null;
    status: string;
    priority: "high" | "medium" | "low";
    href: string;
  }>;
  fees: {
    totalBilled: number;
    totalPaid: number;
    totalDue: number;
    byType: Array<{ feeType: string; amount: number; paid: number; due: number }>;
  };
  exams: {
    next: { date: string; label: string; subject: string | null } | null;
    upcoming: Array<{ date: string; label: string; subject: string | null }>;
  };
  achievements: {
    count: number;
    latest: Array<{ code: string; title: string; tier: string; earnedAt: string }>;
  };
  library: {
    active: number;
    overdue: number;
    items: Array<{ id: string; title: string; dueAt: string | null; status: string }>;
  };
}
