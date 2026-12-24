"use client";

import { useEffect, useState } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageHeader } from "@/components/shared/PageHeader";
import { useApi } from "@/hooks/useApi";
import { useUIStore } from "@/stores/uiStore";
import { format } from "date-fns";
import {
  AlertTriangle,
  Home,
  Calendar,
  User,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  Clock,
  AlertCircle,
  Eye,
  Search,
  Filter,
  Download,
} from "lucide-react";

interface ExtendedAbsenceStudent {
  student_id: string;
  name: string;
  roll: string;
  continuous_absence_days: number;
  absence_start: string;
  absence_end: string;
  hostel_cross_ref?: boolean;
  exam_risk?: boolean;
  risk_level?: "low" | "medium" | "high";
}

interface HostelAbsentStudent {
  student_id: string;
  name: string;
  roll: string;
  hostel_block: string | null;
  room_number: string | null;
  absence_count: number;
  present_count: number;
  first_absence: string;
  last_absence: string;
  has_active_leave?: boolean;
  risk_level?: "low" | "medium" | "high";
}

interface ExamRiskStudent {
  student_id: string;
  name: string;
  roll: string;
  continuous_absence_days: number;
  first_absence: string;
  last_absence: string;
  upcoming_exam_date?: string | null;
  days_until_exam?: number | null;
  recommended_accommodation?: string;
  risk_level?: "low" | "medium" | "high";
}

export default function ExtendedAbsenceDashboardPage() {
  const api = useApi();
  const { addToast } = useUIStore();
  const [loading, setLoading] = useState(false);
  const [days, setDays] = useState(3);

  const [extendedAbsence, setExtendedAbsence] = useState<ExtendedAbsenceStudent[]>([]);
  const [hostelCrossRef, setHostelCrossRef] = useState<HostelAbsentStudent[]>([]);
  const [examGap, setExamGap] = useState<ExamRiskStudent[]>([]);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [extRes, hostelRes, examRes] = await Promise.all([
        api.request<{ absentStudents: ExtendedAbsenceStudent[] }>(`/api/students/extended-absence?days=${days}&includeHostelCheck=true&includeExamCheck=true`),
        api.request<{ studentsInHostelAbsent: HostelAbsentStudent[] }>(`/api/hostel/extended-absence-cross-ref?days=${days}`),
        api.request<{ studentsAtExamRisk: ExamRiskStudent[] }>(`/api/exam/gap-detection?days=${days}&examDaysThreshold=7`),
      ]);

      setExtendedAbsence(extRes.data?.absentStudents || []);
      setHostelCrossRef(hostelRes.data?.studentsInHostelAbsent || []);
      setExamGap(examRes.data?.studentsAtExamRisk || []);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to fetch extended absence data";
      addToast({ variant: "error", message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [days]);

  const getRiskColor = (level?: string) => {
    switch (level) {
      case "high": return "bg-red-100 text-red-800 border-red-200";
      case "medium": return "bg-amber-100 text-amber-800 border-amber-200";
      default: return "bg-green-100 text-green-800 border-green-200";
    }
  };

  const getRiskIcon = (level?: string) => {
    switch (level) {
      case "high": return <AlertTriangle className="w-4 h-4 text-red-600" />;
      case "medium": return <Clock className="w-4 h-4 text-amber-600" />;
      default: return <ShieldCheck className="w-4 h-4 text-green-600" />;
    }
  };

  const renderTable = (title: string, data: unknown[], columns: { key: string; header: string; render?: (val: unknown, row: unknown) => React.ReactNode }[]) => {
    if (data.length === 0) return (
      <div className="bg-white dark:bg-gray-800 rounded-xl p-8 text-center text-gray-500">
        No data found for this period
      </div>
    );

    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700">
        <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
          <h3 className="font-semibold text-gray-900 dark:text-white">{title} ({data.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-900">
              <tr>
                {columns.map((col) => (
                  <th key={col.key} className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wider">
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {data.map((row: unknown, i: number) => (
                <tr key={i} className={i % 2 === 0 ? "bg-white dark:bg-gray-800" : "bg-gray-50 dark:bg-gray-900"}>
                  {columns.map((col) => (
                    <td key={col.key} className="px-4 py-3 text-sm text-gray-900 dark:text-white">
                      {col.render ? col.render((row as Record<string, unknown>)[col.key], row) : String((row as Record<string, unknown>)[col.key] || "—")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <AuthGuard allowedRoles={["hod", "admin", "sysadmin", "supervisor", "exam_superintendent", "vice_principal", "principal"]}>
      <div className="p-4 md:p-6 space-y-6">
        <PageHeader
          title="Extended Absence Dashboard"
          subtitle="Detect 3+ day continuous absences, cross-reference with hostel stay, and identify exam risks"
        />

        {/* Controls */}
        <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700 flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
          <div className="flex items-center gap-4">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Check last:</label>
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-900 text-sm focus:ring-2 focus:ring-primary-500"
            >
              <option value={3}>3 days</option>
              <option value={5}>5 days</option>
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
            </select>
            <button
              onClick={fetchAll}
              disabled={loading}
              className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors flex items-center gap-2"
            >
              <Search className="w-4 h-4" />
              Refresh
            </button>
          </div>
          <div className="flex gap-2">
            <span className="px-3 py-1 bg-red-100 text-red-800 text-xs font-medium rounded-full">High Risk</span>
            <span className="px-3 py-1 bg-amber-100 text-amber-800 text-xs font-medium rounded-full">Medium Risk</span>
            <span className="px-3 py-1 bg-green-100 text-green-800 text-xs font-medium rounded-full">Low Risk</span>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-red-100 dark:bg-red-900/30 rounded-lg">
                <AlertTriangle className="w-6 h-6 text-red-600 dark:text-red-400" />
              </div>
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-400">Extended Absence (3+ days)</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">{extendedAbsence.length}</p>
              </div>
            </div>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-amber-100 dark:bg-amber-900/30 rounded-lg">
                <Home className="w-6 h-6 text-amber-600 dark:text-amber-400" />
              </div>
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-400">In Hostel + Absent</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">{hostelCrossRef.length}</p>
              </div>
            </div>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
                <Calendar className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-400">Exam Risk</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">{examGap.filter(s => s.risk_level === "high").length}</p>
              </div>
            </div>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-purple-100 dark:bg-purple-900/30 rounded-lg">
                <User className="w-6 h-6 text-purple-600 dark:text-purple-400" />
              </div>
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-400">Total Students Flagged</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">
                  {new Set([...extendedAbsence.map(s => s.student_id), ...hostelCrossRef.map(s => s.student_id), ...examGap.map(s => s.student_id)]).size}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Tables */}
        <div className="space-y-6">
          {/* Extended Absence */}
          {renderTable(
            "Extended Absence (3+ Continuous Days)",
            extendedAbsence,
            [
              { key: "name", header: "Student", render: (_, row) => (
                <div>
                  <p className="font-medium">{(row as ExtendedAbsenceStudent).name}</p>
                  <p className="text-xs text-gray-500">Roll: {(row as ExtendedAbsenceStudent).roll}</p>
                </div>
              )},
              { key: "continuous_absence_days", header: "Absence Days", render: (val: any) => (
                <span className="font-mono font-semibold text-lg">{val} days</span>
              { key: "continuous_absence_days", header: "Absence Days", render: (val) => (
                <span className="font-mono font-semibold text-lg">{val} days</span>
              { key: "continuous_absence_days", header: "Absence Days", render: (val) => (
                <span className="font-mono font-semibold text-lg">{String(val)} days</span>
              )},
              { key: "absence_start", header: "From", render: (val) => format(new Date(val as string), "MMM dd, yyyy") },
              { key: "absence_end", header: "To", render: (val) => format(new Date(val as string), "MMM dd, yyyy") },
              { key: "hostel_cross_ref", header: "Hostel Cross-Ref", render: (val) => (
                val ? (
                  <span className="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs">Leave Covered</span>
                ) : (
                  <span className="px-2 py-1 bg-red-100 text-red-800 rounded-full text-xs">No Leave</span>
                )
              )},
              { key: "exam_risk", header: "Exam Risk", render: (val) => (
                val ? (
                  <span className="px-2 py-1 bg-amber-100 text-amber-800 rounded-full text-xs">Yes</span>
                ) : (
                  <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded-full text-xs">No</span>
                )
              )},
              { key: "risk_level", header: "Risk", render: (val, row) => (
                <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${getRiskColor(val as string)}`}>
                  {getRiskIcon(val as string)}
                  {(val as string).toUpperCase()}
                </span>
              )},
            ]
          )}

          {/* Hostel Cross-Reference */}
          {renderTable(
            "Students in Hostel + Marked Absent",
            hostelCrossRef,
            [
              { key: "name", header: "Student", render: (_, row) => (
                <div>
                  <p className="font-medium">{(row as HostelAbsentStudent).name}</p>
                  <p className="text-xs text-gray-500">Roll: {(row as HostelAbsentStudent).roll}</p>
                </div>
              )},
              { key: "hostel_block", header: "Hostel Block", render: (val: any) => val || "—" },
              { key: "room_number", header: "Room", render: (val: any) => val || "—" },
              { key: "absence_count", header: "Absence Count", render: (val: any) => <span className="font-mono font-semibold">{val}</span> },
              { key: "hostel_block", header: "Hostel Block", render: (val) => val || "—" },
              { key: "room_number", header: "Room", render: (val) => val || "—" },
              { key: "absence_count", header: "Absence Count", render: (val) => <span className="font-mono font-semibold">{val}</span> },
              { key: "hostel_block", header: "Hostel Block", render: (val) => String(val || "—") },
              { key: "room_number", header: "Room", render: (val) => String(val || "—") },
              { key: "absence_count", header: "Absence Count", render: (val) => <span className="font-mono font-semibold">{String(val)}</span> },
              { key: "has_active_leave", header: "Active Leave", render: (val) => (
                val ? (
                  <span className="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs">Yes</span>
                ) : (
                  <span className="px-2 py-1 bg-red-100 text-red-800 rounded-full text-xs">No</span>
                )
              )},
              { key: "risk_level", header: "Risk", render: (val, row) => (
                <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${getRiskColor(val as string)}`}>
                  {getRiskIcon(val as string)}
                  {(val as string).toUpperCase()}
                </span>
              )},
            ]
          )}

          {/* Exam Gap Detection */}
          {renderTable(
            "Exam Risk - Upcoming Exams During Absence",
            examGap,
            [
              { key: "name", header: "Student", render: (_, row) => (
                <div>
                  <p className="font-medium">{(row as ExamRiskStudent).name}</p>
                  <p className="text-xs text-gray-500">Roll: {(row as ExamRiskStudent).roll}</p>
                </div>
              )},
              { key: "continuous_absence_days", header: "Absence Days", render: (val: any) => <span className="font-mono font-semibold">{val} days</span> },
              { key: "continuous_absence_days", header: "Absence Days", render: (val) => <span className="font-mono font-semibold">{val} days</span> },
              { key: "continuous_absence_days", header: "Absence Days", render: (val) => <span className="font-mono font-semibold">{String(val)} days</span> },
              { key: "upcoming_exam_date", header: "Next Exam", render: (val) => val ? format(new Date(val as string), "MMM dd, yyyy") : "—" },
              { key: "days_until_exam", header: "Days Until Exam", render: (val: any) => val !== null ? `${val} days` : "—" },
              { key: "recommended_accommodation", header: "Recommended Accommodation", render: (val) => (
                <span className="text-sm max-w-xs truncate block">{val as string || "—"}</span>
              )},
              { key: "risk_level", header: "Risk", render: (val, row) => (
                <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${getRiskColor(val as string)}`}>
                  {getRiskIcon(val as string)}
                  {(val as string).toUpperCase()}
                </span>
              )},
            ]
          )}
        </div>
      </div>
    </AuthGuard>
  );
}