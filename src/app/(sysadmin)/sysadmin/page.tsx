"use client";

import { Suspense } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { PageHeader } from "@/components/shared/PageHeader";
import { SentinelSysAdminDashboard } from "@/components/sysadmin/SentinelSysAdminDashboard";
import { EcosystemHealthCard } from "@/components/sysadmin/EcosystemHealthCard";
import { AttendanceDashboardCard } from "@/components/sysadmin/AttendanceDashboardCard";
import { ServerOverviewCard } from "@/components/sysadmin/ServerOverviewCard";
import { SecurityOverviewCard } from "@/components/sysadmin/SecurityOverviewCard";
import Link from "next/link";
import { BarChart3, Shield, Users, Wifi, Server, Activity } from "lucide-react";

export default function SysadminCommandCenterPage() {
  return (
    <AuthGuard allowedRoles={["sysadmin"]}>
      <div className="mx-auto w-full max-w-7xl space-y-6 p-3 sm:p-4">
        <PageHeader
          title="SysAdmin Command Center"
          subtitle="Ecosystem health, attendance, security incidents, and live infrastructure status"
          breadcrumb={[{ label: "SysAdmin", href: "/sysadmin" }]}
        />

        <Suspense fallback={<PageLoading />}>
          <div className="space-y-6">
            <ServerOverviewCard />
            <SecurityOverviewCard />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <EcosystemHealthCard />
              <AttendanceDashboardCard />
            </div>
            <SentinelSysAdminDashboard />

            {/* Quick links grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { href: "/sysadmin/attendance", label: "Attendance", icon: BarChart3 },
                { href: "/sysadmin/security", label: "Security", icon: Shield },
                { href: "/sysadmin/access", label: "Access", icon: Wifi },
                { href: "/sysadmin/scheduled-jobs", label: "Scheduled Jobs", icon: Users },
                { href: "/sysadmin/health", label: "Health", icon: Activity },
                { href: "/sysadmin/identity", label: "Identity", icon: Server },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.href}
                    href={card.href}
                    className="rounded-xl border border-border bg-bg-surface p-4 hover:bg-bg-elevated transition-colors"
                  >
                    <Icon className="size-5 text-action-primary" />
                    <p className="mt-2 text-sm font-semibold text-text-primary">{card.label}</p>
                  </Link>
                );
              })}
            </div>
          </div>
        </Suspense>
      </div>
    </AuthGuard>
  );
}
