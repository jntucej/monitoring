// Payload contract for GET /api/student/attendance/heatmap.

export type HeatmapDayStatus = "present" | "absent" | "unmarked";

export interface HeatmapDay {
  date: string;
  present: number;
  absent: number;
  late: number;
  unmarked: number;
  total: number;
  pct: number | null;
  status: HeatmapDayStatus;
}

export interface HeatmapWeek {
  weekStart: string;
  weekEnd: string;
  present: number;
  absent: number;
  late: number;
  total: number;
  pct: number | null;
  daysMarked: number;
  daysPresent: number;
  daysAbsent: number;
}

export interface HeatmapWeekday {
  dow: number;
  label: string;
  present: number;
  total: number;
  pct: number | null;
  days: number;
}

export interface HeatmapMonth {
  month: string;
  present: number;
  total: number;
  pct: number | null;
}

export interface HeatmapSubject {
  subjectCode: string;
  title: string | null;
  present: number;
  absent: number;
  late: number;
  total: number;
  pct: number | null;
  avgTimeMinutes: number;
}

export interface AttendanceHeatmapData {
  generatedAt: string;
  range: { from: string; to: string; weeks: number };
  overall: {
    present: number;
    absent: number;
    late: number;
    unmarked: number;
    total: number;
    pct: number | null;
  };
  daily: HeatmapDay[];
  weekly: HeatmapWeek[];
  weekday: HeatmapWeekday[];
  monthly: HeatmapMonth[];
  subjects: HeatmapSubject[];
  streaks: { current: number; best: number };
  todayStatus: HeatmapDayStatus;
}
