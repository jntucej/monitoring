"use client";
import React from "react";
import { useSearchParams } from "next/navigation";
import AdminSidebar from "@/components/admin/AdminSidebar";
import SustainabilityDashboard from "@/components/admin/SustainabilityDashboard";
import WorkerTypeAndBlockPanel from "@/components/admin/WorkerTypeAndBlockPanel";
import FacultyTracking from "@/components/admin/FacultyTracking";
import StudentInfographics from "@/components/admin/StudentInfographics";
import GateCardsGrid from "@/components/admin/GateCardsGrid";
import DevMessagesPanel from "@/components/admin/DevMessagesPanel";
import TrafficAnalytics from "@/components/admin/TrafficAnalytics";
import OccupancyAnalytics from "@/components/admin/OccupancyAnalytics";
import PassTypesForm from "@/components/admin/PassTypesForm";
import PersonList from "@/components/admin/PersonList";
import CampusDigitalTwin from "@/components/admin/CampusDigitalTwin";
import StaffCounterShell from "@/components/admin/StaffCounterShell";
import ExitReasonsManager from "@/components/admin/ExitReasonsManager";
import SupportDashboard from "@/components/admin/SupportDashboard";
import EntryExitChart from "@/components/admin/EntryExitChart";
import WorkerShiftTracker from "@/components/admin/WorkerShiftTracker";
import AdminActionPanel from "@/components/admin/AdminActionPanel";

export default function AdminDashboard() {
  const search = useSearchParams();
  const dash = search.get('dash') || 'SustainabilityDashboard';
  const ComponentMap: any = {
    'SustainabilityDashboard': SustainabilityDashboard, 'WorkerTypeAndBlockPanel': WorkerTypeAndBlockPanel, 'FacultyTracking': FacultyTracking, 'StudentInfographics': StudentInfographics, 'GateCardsGrid': GateCardsGrid, 'DevMessagesPanel': DevMessagesPanel, 'TrafficAnalytics': TrafficAnalytics, 'OccupancyAnalytics': OccupancyAnalytics, 'PassTypesForm': PassTypesForm, 'PersonList': PersonList, 'CampusDigitalTwin': CampusDigitalTwin, 'StaffCounterShell': StaffCounterShell, 'ExitReasonsManager': ExitReasonsManager, 'SupportDashboard': SupportDashboard, 'EntryExitChart': EntryExitChart, 'WorkerShiftTracker': WorkerShiftTracker
  };
  const Selected = ComponentMap[dash] || SustainabilityDashboard;
  return (
    <div className="flex">
      <div className="shrink-0"><AdminSidebar /></div>
      <div className="flex-1 p-4 overflow-y-auto" style={{ height: "calc(100vh - 2rem)" }}>
        <AdminActionPanel />
        <Selected />
      </div>
    </div>
  );
}
