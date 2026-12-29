"use client";

/**
 * /student/attendance/threshold — attendance band and condonation eligibility.
 * Consumes GET /api/student/attendance/threshold.
 */
import { AttendanceThresholdMeter } from "@/components/student/AttendanceThresholdMeter";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useApiResource } from "@/hooks/useApiResource";
import { PageLoading } from "@/components/shared/LoadingStates";

interface ThresholdResp {
  success: boolean;
  data: {
    present: number;
    total: number;
    pct: number;
    targetPct: number;
  };
}

export default function AttendanceThresholdPage() {
  const { data, loading, error } = useApiResource<ThresholdResp>(
    "/api/student/attendance/threshold",
    { ttlMs: 60_000 },
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">
        Attendance Threshold
      </h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Check your attendance band, hall ticket lock status, and condonation eligibility"
        contextLabel="Attendance Band & Condonation"
        statusSummary="Aggregate percentage, condonation minimum, hall ticket lock state, and whether a condonation remedy is available."
        why="Falling below the threshold locks your hall ticket; condonation can unlock it when grounds are verified."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      {loading ? (
        <PageLoading />
      ) : error ? (
        <p className="text-sm text-action-danger">{error}</p>
      ) : (
        <AttendanceThresholdMeter
          attended={data?.data?.present ?? 0}
          total={data?.data?.total ?? 0}
          targetPct={data?.data?.targetPct ?? 75}
        />
      )}
      <DrillDownNav
        links={[
          { href: "/student/attendance", label: "Attendance" },
          { href: "/student/dashboard", label: "Home" },
        ]}
      />
    </div>
  );
}
