"use client";
import { useParams } from "next/navigation";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function WorkerDetailPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Admin"
        contextLabel="Worker Movement & Shift Detail"
        purpose={`Daily movement, shift adherence, and face-time for worker ${id}`}
        why="Gate punches, shift coverage, and reconciliation flags for this worker."
        statusSummary="Drilled from the workers roster or a KPI card."
      />
    </div>
  );
}
