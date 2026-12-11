"use client";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Principal"
        contextLabel="Cross-Campus Integrity & Compliance"
        purpose="Cross-campus integrity and compliance workbench"
        why="Bunking, proxy, short hours, and uncovered posts campus-wide."
        statusSummary="Resolve or forward with full context."
      />
    </div>
  );
}
