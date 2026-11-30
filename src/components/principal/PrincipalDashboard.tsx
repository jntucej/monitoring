"use client"
import React from "react"
import { useSearchParams } from "next/navigation"
import { PrincipalSidebar } from "@/components/principal/shared/PrincipalSidebar"
import HealthDashboard from "@/components/principal/widgets/HealthDashboard";
import MiniGauge from "@/components/principal/widgets/MiniGauge";
import MiniDotCluster from "@/components/principal/widgets/MiniDotCluster";
import MiniDriftPill from "@/components/principal/widgets/MiniDriftPill";
import MiniSparkline from "@/components/principal/widgets/MiniSparkline";
import CsvValidationPreview from "@/components/principal/widgets/CsvValidationPreview";
import MiniCountPills from "@/components/principal/widgets/MiniCountPills";
import MiniSeverityChips from "@/components/principal/widgets/MiniSeverityChips";
import MiniStackedBar from "@/components/principal/widgets/MiniStackedBar";
import MiniHeatStrip from "@/components/principal/widgets/MiniHeatStrip";

export default function PrincipalDashboard() {
  const search = useSearchParams();
  const dash = search.get('dash') || 'HealthDashboard';
  const ComponentMap:any = {
    'HealthDashboard': HealthDashboard, 'MiniGauge': MiniGauge, 'MiniDotCluster': MiniDotCluster, 'MiniDriftPill': MiniDriftPill, 'MiniSparkline': MiniSparkline, 'CsvValidationPreview': CsvValidationPreview, 'MiniCountPills': MiniCountPills, 'MiniSeverityChips': MiniSeverityChips, 'MiniStackedBar': MiniStackedBar, 'MiniHeatStrip': MiniHeatStrip
  };
  const Selected = ComponentMap[dash] || HealthDashboard;
  return (
    <div className="flex">
      <PrincipalSidebar />
      <div className="flex-1 p-4 overflow-y-auto" style={{ height: "calc(100vh - 2rem)" }}>
        <Selected />
      </div>
    </div>
  );
}
