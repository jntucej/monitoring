"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { CircularPipelinePanel } from "@/components/circulars/CircularPipelinePanel";

export default function AdminCircularsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <h1 className="text-xl font-bold text-text-primary">Circular OCR, Classification & Approval</h1>
      <CircularPipelinePanel canApprove={true} />      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}
