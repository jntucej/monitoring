"use client";

import { useAuthStore } from "@/stores/authStore";
import { AlyzeAnalyticsDashboard } from "@/components/analytics/AlyzeAnalyticsDashboard";

export default function AdminAnalyticsPage() {
  const role = useAuthStore((s) => s.role);
  const isSuperAdmin = role === "admin" || role === "sysadmin";

  return (
    <AlyzeAnalyticsDashboard mode="admin" canDrillDown={isSuperAdmin} />
  );
}
