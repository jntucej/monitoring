"use client";

import { useEffect, useState } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageHeader } from "@/components/shared/PageHeader";
import { useApi } from "@/hooks/useApi";
import { useUIStore } from "@/stores/uiStore";
import { useViewerContext } from "@/hooks/useViewerContext";
import { format } from "date-fns";
import {
  AlertTriangle,
  Home,
  Calendar,
  User,
  TrendingUp,
  ShieldCheck,
  Clock,
  Eye,
  Search,
  Filter,
  Download,
  RefreshCw,
  CheckCircle,
  XCircle,
} from "lucide-react";

interface WeeklyAttendanceRow {
  student_id: string;
  name: string;
  roll: string;
  hostel_block: string | null;
  role?: string;
  present_count: number;
  absent_count: number;
  daily_records: Array<{
    date: string;
    day_of_week: string;
    status: "present" | "absent" | "late" | "excused";
    hours_spent: number | null;
    class_name?: string;
    period_no?: string;
  }>;
}

export default function WeeklyAttendanceDashboardPage() {
  const api = useApi();
  const { addToast } = useUIStore();
  const [loading, setLoading] = useState(false);
  const [weekStart, setWeekStart] = useState<Date>(new Date());
  const [selectedStudent, setSelectedStudent] = useState<null | WeeklyAttendanceRow>(null);
  const [daysBack, setDaysBack] = useState(7);
  const [filterRole, setFilterRole] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string | null>(null);
  const [calendarData, setCalendarData] = useState<WeeklyAttendanceRow[]>([]);
  const [stats, setStats] = useState({
    total_days: 7,
    present_days: 0,
    absent_days: 0,
    late_days: 0,
    present_pct: 0,
    absent_pct: 0,
    late_pct: 0,
  });

  const fetchWeeklyData = async () => {
    setLoading(true);
    try {
      const [attendanceRes] = await Promise.all([
        api.request<{
          students: Array<{
            student_id: string;
            name: string;
            roll: string;
            hostel_block: string | null;
            role?: string;
            present_count: number;
            absent_count: number;
            dailyRecords: Array<{
              date: string;
              status: "present" | "absent" | "late" | "excused";
              hours_spent: number | null;
              class_name?: string;
              period_no?: string;
            }>;
          }>;
        }>(
          `/api/students/weekly-attendance?daysBack=${daysBack}&filterRole=${filterRole || ""}&filterStatus=${filterStatus || ""}`
        ),
      ]);

      const students = attendanceRes.data?.students || [];

      const students = (attendanceRes as any)?.students || [];

      const processedStudents = students.map((student: any) => {
        const dailyRecords = [];
        for (let i = 0; i < 7; i++) {
          const checkDate = new Date(weekStart);
          checkDate.setDate(checkDate.getDate() + i);
          const dateStr = checkDate.toISOString().split("T")[0];

          const matchingRecord = student.daily_records?.find(
            (r: any) => r.date === dateStr
          );

          dailyRecords.push({
            date: dateStr,
            day_of_week: checkDate.toLocaleString(undefined, { weekday: "short" }),
            status: matchingRecord?.status || "unknown",
            hours_spent: matchingRecord?.hours_spent ?? 0,
            class_name: matchingRecord?.class_name,
            period_no: matchingRecord?.period_no,
          });
        }
      const students = attendanceRes.students || [];

      const processedStudents = students.map((student: any) => {
        const dailyRecords = [];
        for (let i = 0; i < 7; i++) {
          const checkDate = new Date(weekStart);
          checkDate.setDate(checkDate.getDate() + i);
          const dateStr = checkDate.toISOString().split("T")[0];

          const matchingRecord = student.daily_records?.find(
            (r: any) => r.date === dateStr
          );

          dailyRecords.push({
            date: dateStr,
            day_of_week: checkDate.toLocaleString(undefined, { weekday: "short" }),
            status: matchingRecord?.status || "unknown",
            hours_spent: matchingRecord?.hours_spent ?? 0,
            class_name: matchingRecord?.class_name,
            period_no: matchingRecord?.period_no,
          });
        }
      const processedStudents = students.map((student) => {
        const dailyRecords = student.dailyRecords.map((record) => ({
          date: record.date,
          day_of_week: new Date(record.date).toLocaleString(undefined, {
            weekday: "short",
          }),
          status: record.status || "unknown",
          hours_spent: record.hours_spent ?? 0,
          class_name: record.class_name,
          period_no: record.period_no,
        }));

        return {
          student_id: student.student_id,
          name: student.name,
          roll: student.roll,
          hostel_block: student.hostel_block,
          role: student.role,
          present_count: student.present_count || 0,
          absent_count: student.absent_count || 0,
          daily_records: dailyRecords,
        };
      });

      setCalendarData(processedStudents);

      const totalPresent = processedStudents.reduce((sum: number, s: any) => sum + s.present_count, 0);
      const totalAbsent = processedStudents.reduce((sum: number, s: any) => sum + s.absent_count, 0);
      const totalDays = processedStudents.length * 7;
      const totalLate = processedStudents.reduce(
        (sum, s) => sum + s.daily_records.filter((r) => r.status === "late").length,
        0
      );

      setStats({
        total_days: totalDays,
        present_days: totalPresent,
        absent_days: totalAbsent,
        late_days: totalLate,
        present_pct: totalDays > 0 ? Math.round((totalPresent / totalDays) * 100) : 0,
        absent_pct: totalDays > 0 ? Math.round((totalAbsent / totalDays) * 100) : 0,
        late_pct: totalDays > 0 ? Math.round((totalLate / totalDays) * 100) : 0,
      });

    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to fetch weekly attendance data";
      addToast({ variant: "error", message });
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "present": return "bg-green-100 text-green-800 border-green-200";
      case "absent": return "bg-red-100 text-red-800 border-red-200";
      case "late": return "bg-amber-100 text-amber-800 border-amber-200";
      case "excused": return "bg-blue-100 text-blue-800 border-blue-200";
      default: return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "present": return <CheckCircle className="w-3 h-3 text-green-600" />;
      case "absent": return <XCircle className="w-3 h-3 text-red-600" />;
      case "late": return <Clock className="w-3 h-3 text-amber-600" />;
      case "excused": return <Eye className="w-3 h-3 text-blue-600" />;
      default: return <Clock className="w-3 h-3 text-gray-600" />;
    }
  };

  useEffect(() => {
    fetchWeeklyData();
  }, [daysBack, filterRole, filterStatus]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <span>Loading weekly attendance data...</span>
      </div>
    );
  }

  const daysHeader = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    return d.toLocaleString(undefined, { weekday: "short" });
  });

  return (
    <AuthGuard allowedRoles={["hod", "admin", "sysadmin", "supervisor", "exam_superintendent", "vice_principal", "principal"]}>
      <div className="p-4 md:p-6 space-y-6">
        <PageHeader
          title="Weekly Attendance Calendar"
          subtitle="View student presence/absence per day with hours spent, role-based filters, and weekly totals"
        />

        <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setWeekStart((prev) => {
                  const d = new Date(prev);
                  d.setDate(d.getDate() - 7);
                  return d;
                })}
                className="p-2 bg-white dark:bg-gray-800 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <span className="text-sm text-gray-700 dark:text-gray-300">
                Week of {format(weekStart, "MMM dd, yyyy")} - {format(new Date(weekStart.getTime() + 6 * 86400 * 1000), "MMM dd, yyyy")}
              </span>
            </div>

            <select
              value={daysBack}
              onChange={(e) => setDaysBack(Number(e.target.value))}
              className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-900 text-sm focus:ring-2 focus:ring-primary-500"
              style={{ minWidth: "120px" }}
            >
              <option value={3}>3 days</option>
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
              <option value={30}>30 days</option>
            </select>

            <select
              value={filterRole || "All"}
              onChange={(e) => setFilterRole(e.target.value === "All" ? null : e.target.value)}
              className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-900 text-sm focus:ring-2 focus:ring-primary-500"
              style={{ minWidth: "150px" }}
            >
              <option value="All">All Roles</option>
              <option value="student">Students</option>
              <option value="faculty">Faculty</option>
              <option value="staff">Staff</option>
              <option value="hod">HOD</option>
            </select>

            <select
              value={filterStatus || "All"}
              onChange={(e) => setFilterStatus(e.target.value === "All" ? null : e.target.value)}
              className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-900 text-sm focus:ring-2 focus:ring-primary-500"
              style={{ minWidth: "150px" }}
            >
              <option value="All">All Statuses</option>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="late">Late</option>
              <option value="excused">Excused</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-2">
              <p className="text-xs text-gray-500 dark:text-gray-400">Present</p>
              <p className="text-xl font-bold text-green-600">{stats.present_pct}%</p>
            </div>
            <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-2">
              <p className="text-xs text-gray-500 dark:text-gray-400">Absent</p>
              <p className="text-xl font-bold text-red-600">{stats.absent_pct}%</p>
            </div>
            <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-2">
              <p className="text-xs text-gray-500 dark:text-gray-400">Late</p>
              <p className="text-xl font-bold text-amber-600">{stats.late_pct}%</p>
            </div>
            <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-2">
              <p className="text-xs text-gray-500 dark:text-gray-400">Total Days</p>
              <p className="text-xl font-bold text-gray-900">{stats.total_days}</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 mt-6">
          <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
            <h3 className="font-semibold text-gray-900 dark:text-white">
              {calendarData.length} Students — {stats.present_pct}% Present, {stats.absent_pct}% Absent
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-gray-900">
                <tr>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 text-center">Student / Roll</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 text-center">Present / Absent</th>
                  {daysHeader.map((day, i) => (
                    <th key={i} className="px-3 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 text-center">
                      {day}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 text-center">
                    Total Days
                  </th>
                </tr>
              </thead>
              <tbody>
                {calendarData.map((student, i: number) => (
                  <tr key={i} className={i % 2 === 0 ? "bg-white dark:bg-gray-800" : "bg-gray-50 dark:bg-gray-900"}>
                    <td className="px-3 py-2 font-medium text-gray-900 dark:text-white">
                      {student.name || "—"} <span className="text-xs text-gray-500 dark:text-gray-400">{student.roll}</span>
                    </td>
                    <td className="px-3 py-2 text-sm text-gray-700 dark:text-gray-300 text-center">
                      {student.present_count}/{student.absent_count}
                    </td>
                    {student.daily_records?.map((record, j) => (
                      <>
                        <td key={j} className={`px-3 py-2 text-xs rounded ${getStatusColor(record.status)} text-center`} title={`Status: ${record.status}`}>
                          <span className="text-xs">{record.hours_spent !== null ? `${record.hours_spent}h` : "—"}</span>
                          <span className="ml-1">{getStatusIcon(record.status)}</span>
                        </td>
                      </>
                    ))}
                    <td className="px-3 py-2 font-medium text-gray-900 dark:text-white text-center">
                      {student.present_count + student.absent_count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-6 p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
          <h4 className="text-sm text-gray-600 dark:text-gray-400 mb-3">Actions</h4>
          <div className="grid grid-cols-2 gap-2">
            <button
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2"
            >
              <Eye className="w-4 h-4" />
              View Detailed Report
            </button>
            <button
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <button
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4" />
              Send Absence Alert
            </button>
          </div>
        </div>
      </div>
    </AuthGuard>
  );
}
