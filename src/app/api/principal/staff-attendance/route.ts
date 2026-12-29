/* eslint-disable @typescript-eslint/no-explicit-any */
// /api/principal/staff-attendance — institutional workforce attendance for the
// Principal's People module. Mirrors /api/faculty/attendance (same record
// shape: today's status + 30-day heatmap + department rollups) but covers the
// FULL professional workforce: faculty, hod/dean, staff categories, and
// operational roles. No new tables — users + employee_details +
// movement_logs only.
//
// Authorization: principal, vice_principal, admin, sysadmin.
// Honors ?department= and ?category= filters server-side so the UI can deep-link.

import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServiceClient, supabase } from "@/lib/dbClient";
import { getDepartments } from "@/lib/departments";
import { getIstDateString } from "@/server/policy/dates";
import { CATEGORY_ROLES } from "@/lib/workforce/attendance";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import type {
  HeatmapDay,
  MovementLogEntry,
  FacultyMemberAttendance,
  DepartmentAttendanceSummary,
} from "@/lib/types";

export const dynamic = "force-dynamic";

function formatTime(isoString: string | null | undefined): string | null {
  if (!isoString) return null;
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    });
  } catch {
    return null;
  }
}

/** Roles covered by the institutional workforce view. */
const WORKFORCE_ROLES: string[] = [
  ...CATEGORY_ROLES.faculty,
  ...CATEGORY_ROLES.staff,
  ...CATEGORY_ROLES.security,
  ...CATEGORY_ROLES.worker,
];

async function handleGet(req: NextRequest) {
  try {
    let service = supabase;
    try {
      service = getSupabaseServiceClient();
    } catch {
      /* anon client fallback */
    }

    const depts = await getDepartments();
    const deptCodeToShortName: Record<string, string> = {};
    depts.forEach((d) => {
      deptCodeToShortName[d.code] = d.shortName;
      if (d.numericCode) deptCodeToShortName[d.numericCode] = d.shortName;
    });

    const requestedDept = req.nextUrl.searchParams.get("department")?.toUpperCase() || null;
    const requestedCat = req.nextUrl.searchParams.get("category")?.toLowerCase() || null;

    let usersQuery = service
      .from("users")
      .select("*, employee_details(*)")
      .in("role", WORKFORCE_ROLES);

    if (requestedCat) {
      const bucket =
        requestedCat === "faculty" || requestedCat === "hod"
          ? CATEGORY_ROLES.faculty
          : requestedCat === "security"
            ? CATEGORY_ROLES.security
            : requestedCat === "worker"
              ? CATEGORY_ROLES.worker
              : CATEGORY_ROLES.staff;
      usersQuery = usersQuery.in("role", bucket);
    }
    if (requestedDept) {
      usersQuery = usersQuery.eq("department_id", requestedDept);
    }

    const { data: users, error: usersErr } = await usersQuery;
    if (usersErr) {
      return NextResponse.json({ success: false, error: usersErr.message }, { status: 500 });
    }
    const workforce = users || [];

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const userIds = workforce.map((u: any) => u.id);

    const logsByUser: Record<string, any[]> = {};
    if (userIds.length > 0) {
      const { data: logData, error: logErr } = await service
        .from("movement_logs")
        .select("id, user_id, direction, timestamp, location_name, gates(name)")
        .in("user_id", userIds)
        .gte("timestamp", thirtyDaysAgo.toISOString())
        .order("timestamp", { ascending: true });
      if (logErr) {
        console.warn("staff attendance log fetch:", logErr);
      } else if (logData) {
        logData.forEach((log: any) => {
          if (!logsByUser[log.user_id]) logsByUser[log.user_id] = [];
          logsByUser[log.user_id].push(log);
        });
      }
    }

    const now = new Date();
    const todayKey = getIstDateString(now);
    const dayKey = (t: unknown) => getIstDateString(new Date(t as string | number | Date));

    const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

    const records: FacultyMemberAttendance[] = workforce.map((u: any) => {
      const emp = u.employee_details || {};
      const rawDept = emp.department_id || u.department_id || "ADMIN";
      const department = deptCodeToShortName[rawDept] || rawDept;

      const uLogs = logsByUser[u.id] || [];
      const todayLogs = uLogs.filter((l: any) => dayKey(l.timestamp) === todayKey);
      const firstInLog = todayLogs.find((l: any) => l.direction === "IN");
      const lastOutLog = [...todayLogs].reverse().find((l: any) => l.direction === "OUT");
      const latestLogToday = todayLogs[todayLogs.length - 1];
      const latestLogOverall = uLogs[uLogs.length - 1];

      let status: "INSIDE" | "OUTSIDE" | "ABSENT" = "ABSENT";
      if (todayLogs.length > 0) {
        status = latestLogToday.direction === "IN" ? "INSIDE" : "OUTSIDE";
      }

      let punctualityStatus: "ON_TIME" | "LATE" | "NOT_CHECKED_IN" = "NOT_CHECKED_IN";
      if (firstInLog) {
        const parts = new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Kolkata",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }).formatToParts(new Date(firstInLog.timestamp));
        const inH = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
        const inM = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
        punctualityStatus = inH < 10 || (inH === 10 && inM === 0) ? "ON_TIME" : "LATE";
      }

      let totalHoursToday = "0 hrs";
      let totalMinutesToday = 0;
      if (firstInLog) {
        const start = new Date(firstInLog.timestamp).getTime();
        const end = lastOutLog ? new Date(lastOutLog.timestamp).getTime() : now.getTime();
        const diffMs = Math.max(0, end - start);
        totalHoursToday = `${(diffMs / (1000 * 60 * 60)).toFixed(1)} hrs`;
        totalMinutesToday = Math.round(diffMs / (1000 * 60));
      }

      // 30-day heatmap (weekday-only) — same derivation as faculty attendance.
      const attendanceHeatmap: HeatmapDay[] = [];
      let presentDays = 0;
      let lateDays = 0;
      let absentDays = 0;
      let totalHoursSum = 0;

      if (uLogs.length > 0) {
        for (let i = 29; i >= 0; i--) {
          const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
          const dateStr = getIstDateString(d);
          const dayLabel = d.toLocaleDateString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
            timeZone: "Asia/Kolkata",
          });
          const weekdayShort = new Intl.DateTimeFormat("en-US", {
            timeZone: "Asia/Kolkata",
            weekday: "short",
          }).format(d);
          const dow = WEEKDAY_INDEX[weekdayShort] ?? 0;

          if (dow === 0 || dow === 6) {
            attendanceHeatmap.push({ date: dateStr, dayLabel, status: "WEEKEND", inTime: null, outTime: null, hours: 0 });
            continue;
          }

          const dateKey = dayKey(d);
          const dateLogs = uLogs.filter((l: any) => dayKey(l.timestamp) === dateKey);
          if (dateLogs.length > 0) {
            presentDays++;
            const dayFirstIn = dateLogs.find((l: any) => l.direction === "IN");
            const dayLastOut = [...dateLogs].reverse().find((l: any) => l.direction === "OUT");
            let dayHrs = 0;
            if (dayFirstIn) {
              const startT = new Date(dayFirstIn.timestamp).getTime();
              const endT = dayLastOut ? new Date(dayLastOut.timestamp).getTime() : startT + 7.5 * 3600 * 1000;
              dayHrs = parseFloat((Math.max(0, endT - startT) / (1000 * 60 * 60)).toFixed(1));
            }
            totalHoursSum += dayHrs;

            let dayStatus: "ON_TIME" | "LATE" | "INSIDE" = "ON_TIME";
            if (dayFirstIn) {
              const inParts = new Intl.DateTimeFormat("en-GB", {
                timeZone: "Asia/Kolkata",
                hour: "2-digit",
                minute: "2-digit",
                hourCycle: "h23",
              }).formatToParts(new Date(dayFirstIn.timestamp));
              const inH = Number(inParts.find((p) => p.type === "hour")?.value ?? 0);
              const inM = Number(inParts.find((p) => p.type === "minute")?.value ?? 0);
              if (inH > 10 || (inH === 10 && inM > 0)) {
                dayStatus = "LATE";
                lateDays++;
              }
            }
            if (i === 0 && status === "INSIDE") dayStatus = "INSIDE";

            attendanceHeatmap.push({
              date: dateStr,
              dayLabel,
              status: dayStatus,
              inTime: formatTime(dayFirstIn?.timestamp),
              outTime: formatTime(dayLastOut?.timestamp),
              hours: dayHrs,
            });
          } else {
            absentDays++;
            attendanceHeatmap.push({ date: dateStr, dayLabel, status: "ABSENT", inTime: null, outTime: null, hours: 0 });
          }
        }
      }

      const totalWorkDays = presentDays + absentDays;
      const attendanceRate = totalWorkDays > 0 ? Math.round((presentDays / totalWorkDays) * 100) : 0;
      const avgHoursPerDay = presentDays > 0 ? parseFloat((totalHoursSum / presentDays).toFixed(1)) : 0;

      const activeLog = latestLogToday || latestLogOverall;
      const recentLogs: MovementLogEntry[] = [...uLogs]
        .reverse()
        .slice(0, 10)
        .map((l: any) => ({
          id: l.id,
          timestamp: formatTime(l.timestamp) || l.timestamp,
          direction: l.direction,
          gate: l.location_name || l.gates?.name || "Main Gate",
        }));

      return {
        id: u.id,
        uniqueId: u.unique_id || emp.employee_id || "STF",
        fullName: u.name || "Workforce Member",
        email: u.email || "",
        phone: u.phone || "",
        department,
        designation: emp.designation || (u.role === "staff" ? "Support Staff" : u.role),
        status,
        firstInTime: formatTime(firstInLog?.timestamp),
        lastOutTime: formatTime(lastOutLog?.timestamp),
        punctualityStatus,
        totalHoursToday,
        totalMinutesToday,
        gateLocation: activeLog?.location_name || activeLog?.gates?.name || null,
        attendanceRate,
        monthlyStats: { presentDays, lateDays, absentDays, avgHoursPerDay },
        attendanceHeatmap,
        recentLogs,
      };
    });

    // Department rollups
    const deptMap: Record<string, { total: number; present: number; inside: number; outside: number; late: number; hours: number[] }> = {};
    records.forEach((r) => {
      const d = deptMap[r.department] ?? (deptMap[r.department] = { total: 0, present: 0, inside: 0, outside: 0, late: 0, hours: [] });
      d.total += 1;
      if (r.status !== "ABSENT") d.present += 1;
      if (r.status === "INSIDE") d.inside += 1;
      if (r.status === "OUTSIDE") d.outside += 1;
      if (r.punctualityStatus === "LATE") d.late += 1;
      if (r.totalMinutesToday) d.hours.push(r.totalMinutesToday);
    });
    const departmentSummaries: DepartmentAttendanceSummary[] = Object.entries(deptMap).map(
      ([dept, c]) => {
        const avgMins = c.hours.length > 0 ? Math.round(c.hours.reduce((a, b) => a + b, 0) / c.hours.length) : 0;
        return {
          department: dept,
          totalFaculty: c.total,
          presentToday: c.present,
          currentlyInside: c.inside,
          presentCount: c.present,
          insideCount: c.inside,
          outsideCount: c.outside,
          lateToday: c.late,
          onTimeToday: c.present - c.late,
          attendanceRate: Math.round((c.present / (c.total || 1)) * 100),
          avgMinutesToday: avgMins,
          avgHoursToday: `${(avgMins / 60).toFixed(1)} hrs`,
        };
      },
    );

    const totalWorkforce = records.length;
    const presentToday = records.filter((r) => r.status !== "ABSENT").length;
    const currentlyInside = records.filter((r) => r.status === "INSIDE").length;
    const currentlyOutside = records.filter((r) => r.status === "OUTSIDE").length;
    const lateArrivals = records.filter((r) => r.punctualityStatus === "LATE").length;
    const overallAttendanceRate = totalWorkforce > 0 ? Math.round((presentToday / totalWorkforce) * 100) : 0;

    return NextResponse.json({
      success: true,
      summary: {
        totalFaculty: totalWorkforce,
        presentToday,
        currentlyInside,
        currentlyOutside,
        lateArrivals,
        absentCount: totalWorkforce - presentToday,
        overallAttendanceRate,
      },
      departmentSummaries,
      records,
    });
  } catch (error) {
    console.error("Error in principal staff attendance API:", error);
    return NextResponse.json(
      { success: false, error: "Failed to retrieve workforce attendance metrics" },
      { status: 500 },
    );
  }
}

const authed = withAuthorization(handleGet, {
  requiredRole: ["principal", "vice_principal", "admin", "sysadmin"],
});

export const GET = withRateLimit(authed, {
  keyPrefix: "principal-staff-attendance",
  maxRequests: 30,
});
