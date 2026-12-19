import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { getActiveBranchMap } from "@/lib/academic/resolver";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { isRestrictedStatus } from "@/lib/peopleCounts";
import { getIstDateString } from "@/server/policy/dates";

interface StudentStats {
  total: number;
  active: number;
  suspended: number;
  flagged: number;
  deprovisioned: number;
  byDepartment: Array<{ code: string; name: string; count: number; color: string }>;
  byType: Array<{ type: string; label: string; count: number; color: string }>;
  byGender: Array<{ gender: string; count: number; color: string }>;
  byYear: Array<{ year: string; count: number; color: string }>;
  onCampusToday: number;
  todayEntries: number;
  todayExits: number;
}

const DEPT_COLORS: Record<string, string> = {
  CSE: "bg-blue-500",
  IT: "bg-purple-500",
  ECE: "bg-emerald-500",
  EEE: "bg-amber-500",
  ME: "bg-rose-500",
};

const TYPE_LABELS: Record<string, { label: string; color: string }> = {
  HM: { label: "Hostel Male", color: "bg-blue-500" },
  HF: { label: "Hostel Female", color: "bg-pink-500" },
  DM: { label: "Day Scholar Male", color: "bg-emerald-500" },
  DF: { label: "Day Scholar Female", color: "bg-amber-500" },
};


interface UserRow {
  id: string;
  role: string;
  status: string;
  flag_status?: string;
  department_id?: string;
  unique_id?: string;
}
interface StudentDetailsRow {
  user_id: string;
  roll?: string;
  year?: number | string;
  section?: string;
  student_type?: string;
  gender?: string;
  department?: string;
  [key: string]: unknown;
}
interface MovementLogRow {
  direction: string;
}

async function handleGet(req: NextRequest) {
  try {
    const svc = getSupabaseServiceClient();
    
    // Parse filters from query params
    const deptFilter = req.nextUrl.searchParams.get("department");
    const yearFilter = req.nextUrl.searchParams.get("year");
    const statusFilter = req.nextUrl.searchParams.get("status");
    const genderFilter = req.nextUrl.searchParams.get("gender");
    const typeFilter = req.nextUrl.searchParams.get("type");

    // HOD auto-scope: if the caller is a HOD who omitted the department param,
    // resolve their department from users.department_id via the service client
    // so they can't accidentally see all-college stats.
    const callerId = req.headers.get("x-user-id");
    const callerRole = req.headers.get("x-user-role");
    let effectiveDeptFilter = deptFilter;
    if (callerRole === "hod" && !deptFilter && callerId) {
      const { data: callerRow } = await svc
        .from("users")
        .select("department_id")
        .eq("id", callerId)
        .single();
      const callerDeptId: string = callerRow?.department_id ?? "";
      if (callerDeptId) {
        const DEPT_CODE_MAP: Record<string, string> = {
          "02": "EEE", "03": "MECH", "04": "ECE",
          "05": "CSE", "12": "IT",
        };
        effectiveDeptFilter = DEPT_CODE_MAP[callerDeptId] || callerDeptId;
      }
    }

    const [usersRes, detailsRes] = await Promise.all([
      svc.from("users").select("id, role, status, flag_status, department_id").eq("role", "student"),
      svc.from("student_details").select(
        "user_id, roll, year, section, batch, student_type, gender, hostel_block, room_number, " +
        "department, branch, semester, regulation, admission_date, admission_category, eamcet_htno, " +
        "eamcet_ecet_rank, htno, student_name, identification_marks_1, identification_marks_2, " +
        "mobile, email, blood_group, nationality, religion, caste, subcaste, ph_status, dob, " +
        "father_guardian_name, mother_name, parent_mobile, parent_email, father_occupation, " +
        "income_per_annum, address, city, district, state, pincode, course, father_name, landline_number"
      ),
    ]);

        const details = (detailsRes.data as unknown as StudentDetailsRow[]) || [];
    const detailsMap = new Map(details.map((sd): [string, StudentDetailsRow] => [sd.user_id, sd]));
    const dbBranchMap = await getActiveBranchMap().catch(() => ({}));
    const deptCodeMap: Record<string, string> = {
      "02": "EEE",
      "03": "MECH",
      "04": "ECE",
      "05": "CSE",
      "12": "IT",
      ...dbBranchMap,
    };

    // Join and apply filters in memory
    const userRows = (usersRes.data as unknown as UserRow[]) || [];
    const joinedStudents = userRows.map((u) => {
      const sd = detailsMap.get(u.id) || ({} as StudentDetailsRow);
      const roll = sd.roll || u.unique_id || "";
      let rawDept = u.department_id || "";
      if (!rawDept && roll.length >= 8) {
        const code = roll.substring(6, 8).toUpperCase();
        rawDept = deptCodeMap[code] || code;
      }
      const department = deptCodeMap[rawDept] || rawDept || "CSE";

      return {
        ...u,
        student_details: sd,
        gender: sd.gender || "male",
        year: sd.year || 1,
        department,
        student_type: sd.student_type || "DM",
      };
    }).filter((s) => {
      if (statusFilter && statusFilter !== "ALL" && s.status !== statusFilter) return false;
      if (genderFilter && genderFilter !== "ALL" && String(s.gender).toLowerCase() !== genderFilter.toLowerCase()) return false;
      if (effectiveDeptFilter && effectiveDeptFilter !== "ALL" && s.department !== effectiveDeptFilter) return false;
      if (yearFilter && yearFilter !== "ALL" && String(s.year) !== String(yearFilter)) return false;
      if (typeFilter && typeFilter !== "ALL" && s.student_type !== typeFilter) return false;
      return true;
    });

    const total = joinedStudents.length;
    const active = joinedStudents.filter((s) => s.status === "ACTIVE").length;
    // Restricted bucket: SUSPENDED + LOCKED + DISABLED (canonical semantics).
    const suspended = joinedStudents.filter((s) => isRestrictedStatus(s.status)).length;
    const flagged = joinedStudents.filter((s) => s.flag_status === "suspicious" || s.flag_status === "FLAGGED").length;
    // DEPROVISIONED is a terminal state, reported separately (not in `restricted`).
    const deprovisioned = joinedStudents.filter((s) => s.status === "DEPROVISIONED").length;

    // Department breakdown
    const deptCounts: Record<string, number> = {};
    joinedStudents.forEach((s) => {
      const dept = s.department || "UNKNOWN";
      deptCounts[dept] = (deptCounts[dept] || 0) + 1;
    });

    const byDepartment = Object.entries(deptCounts)
      .map(([code, count]) => ({
        code,
        name: code,
        count,
        color: DEPT_COLORS[code] || "bg-slate-500",
      }))
      .sort((a, b) => b.count - a.count);

    // Student type breakdown (HM/HF/DM/DF)
    const typeCounts: Record<string, number> = {};
    joinedStudents.forEach((s) => {
      const t = s.student_type || "DM";
      typeCounts[t] = (typeCounts[t] || 0) + 1;
    });

    const byType = Object.entries(typeCounts).map(([type, count]) => ({
      type,
      label: TYPE_LABELS[type]?.label || type,
      count,
      color: TYPE_LABELS[type]?.color || "bg-slate-500",
    }));

    // Gender breakdown
    const genderCounts: Record<string, number> = {};
    joinedStudents.forEach((s) => {
      const g = (s.gender || "male").toLowerCase();
      genderCounts[g] = (genderCounts[g] || 0) + 1;
    });

    const byGender = Object.entries(genderCounts).map(([gender, count]) => ({
      gender: gender.charAt(0).toUpperCase() + gender.slice(1),
      count,
      color: gender === "male" ? "bg-blue-500" : "bg-pink-500",
    }));

    // Year breakdown
    const yearCounts: Record<string, number> = {};
    joinedStudents.forEach((s) => {
      const year = s.year || "1";
      yearCounts[String(year)] = (yearCounts[String(year)] || 0) + 1;
    });

    const byYear = Object.entries(yearCounts)
      .map(([year, count]) => ({
        year: `Year ${year}`,
        count,
        color: ["bg-blue-500", "bg-emerald-500", "bg-amber-500", "bg-purple-500"][parseInt(year) - 1] || "bg-slate-500",
      }))
      .sort((a, b) => parseInt(a.year) - parseInt(b.year));

    // Today's movement stats from movement_logs, scoped to students and to
    // the campus operating day (IST midnight, matching DB day bucketing).
    const todayStart = new Date(`${getIstDateString()}T00:00:00+05:30`);
    const studentIds = new Set(joinedStudents.map((s) => s.id));
    const { data: todayLogs } = await svc
      .from("movement_logs")
      .select("user_id, direction, timestamp")
      .gte("timestamp", todayStart.toISOString())
      .order("timestamp", { ascending: true });

    let todayEntries = 0;
    let todayExits = 0;
    const lastDirectionByStudent = new Map<string, string>();
    (((todayLogs as unknown) as Array<MovementLogRow & { user_id?: string }>) || []).forEach((log) => {
      if (log.user_id && !studentIds.has(log.user_id)) return;
      if (log.direction === "IN") todayEntries++;
      else if (log.direction === "OUT") todayExits++;
      if (log.user_id) lastDirectionByStudent.set(log.user_id, log.direction);
    });
    // Students whose latest movement log today is IN (not a net entry-exit
    // arithmetic guess that can go negative or count non-students).
    const onCampusToday = Array.from(lastDirectionByStudent.values()).filter(
      (d) => d === "IN"
    ).length;

    return NextResponse.json({
      success: true,
      data: {
        total,
        active,
        suspended,
        deprovisioned,
        flagged,
        byDepartment,
        byType,
        byGender,
        byYear,
        onCampusToday,
        todayEntries,
        todayExits,
      } as StudentStats,
    });
  } catch (error) {
    console.error("Error fetching student stats:", error);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to load student statistics" } },
      { status: 500 }
    );
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/students/stats",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "hod", "faculty", "staff", "supervisor"],
  rateLimit: { keyPrefix: "student_stats", maxRequests: 30 },
});
