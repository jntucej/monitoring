"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { CircularPipelinePanel } from "@/components/circulars/CircularPipelinePanel";

export default function PrincipalCircularsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <h1 className="text-xl font-bold text-text-primary">Principal Circular Approvals & Compliance</h1>
      <CircularPipelinePanel canApprove={true} />
    <DrillDownNav links={[
  { href: "/principal", label: "Approvals" },
  { href: "/principal/home", label: "Today" },
  { href: "/principal/approvals", label: "Pending" },
  { href: "/principal/people", label: "People" },
  { href: "/principal/operations", label: "Operations" }
]} />
</div>
  );
}
