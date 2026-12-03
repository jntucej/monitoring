"use client";
import React from "react";
import { useSearchParams } from "next/navigation";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { SustainabilityDashboard } from "@/components/admin/SustainabilityDashboard";
import { WorkerTypeAndBlockPanel } from "@/components/admin/WorkerTypeAndBlockPanel";
import { StudentInfographics } from "@/components/admin/StudentInfographics";
import { DevMessagesPanel } from "@/components/admin/DevMessagesPanel";
import { TrafficAnalytics } from "@/components/admin/TrafficAnalytics";
import { OccupancyAnalytics } from "@/components/admin/OccupancyAnalytics";
import { PassTypesForm } from "@/components/admin/PassTypesForm";
import { PersonList } from "@/components/admin/PersonList";
import { CampusDigitalTwin } from "@/components/admin/CampusDigitalTwin";
import { SupportDashboard } from "@/components/admin/SupportDashboard";
import { EntryExitChart } from "@/components/admin/EntryExitChart";

export default function AdminDashboard() {
  const search = useSearchParams();
  const dash = search.get('dash') || 'SustainabilityDashboard';
  const ComponentMap: any = {
    'SustainabilityDashboard': SustainabilityDashboard, 'WorkerTypeAndBlockPanel': WorkerTypeAndBlockPanel, 'StudentInfographics': StudentInfographics, 'DevMessagesPanel': DevMessagesPanel, 'TrafficAnalytics': TrafficAnalytics, 'OccupancyAnalytics': OccupancyAnalytics, 'PassTypesForm': PassTypesForm, 'PersonList': PersonList, 'CampusDigitalTwin': CampusDigitalTwin, 'SupportDashboard': SupportDashboard, 'EntryExitChart': EntryExitChart
  };
  const Selected = ComponentMap[dash] || SustainabilityDashboard;
  return (
    <div className="flex">
      <div className="shrink-0"><AdminSidebar overview={null} /></div>
      <div className="flex-1 p-4 overflow-y-auto" style={{ height: "calc(100vh - 2rem)" }}>
        <Selected />
      </div>
    </div>
  );
}
export {AdminDashboard};
