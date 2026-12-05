"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /hod/complaints/[id] — one department complaint in full.
 *
 * The HOD dashboard's "Recent incidents" feed surfaces open complaints and
 * quorum escalations as compact rows. This page is the drill-down for the
 * complaint half: the full complaint record, timeline, and the HOD's own
 * workflow actions (the same ComplaintDetail panel used by every authority
 * role, scoped to `hod`).
 */
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ComplaintDetail } from "@/components/complaints/ComplaintDetail";

export default function HodComplaintDetailPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="Inspect a department complaint in full, weigh the evidence, and advance its resolution."
        why="Opening the complaint itself shows the timeline, raised-by context, and HOD workflow actions that the dashboard row cannot carry."
        contextLabel="Department Complaint"
        statusTone="warn"
        statusSummary="Review the complaint timeline, record HOD notes, and move the case to its next state."
        primaryAction={{ label: "Department Pulse", href: "/hod/os" }}
        secondaryActions={[
          { label: "Records Hub", href: "/hod/records" },
          { label: "Approvals", href: "/hod/approvals" },
        ]}
      />
      <ComplaintDetail role="hod" />
    <DrillDownNav links={[
  { href: "/hod/home", label: "Home" },
  { href: "/hod/approvals", label: "Approvals" },
  { href: "/hod/faculty/directory", label: "Faculty" },
  { href: "/hod/students", label: "Students" },
  { href: "/hod/classes", label: "Classes" }
]} />
</div>
  );
}
