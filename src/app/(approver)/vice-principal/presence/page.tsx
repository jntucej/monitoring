"use client";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Vice Principal"
        contextLabel="Live 5-Role Presence & Face-Time Command"
        purpose="Live presence and face-time command"
        why="Live inside counts and avg face time vs target for all five groups."
        statusSummary="Click a ring to open that group."
      />
    </div>
  );
}
