"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Users } from "lucide-react";

export default function TimetableCommitteePage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Timetable Committee"
        subtitle="Class and exam timetabling management"
      />
      <ContextSituationBar
        roleLabel="Timetable Committee Member"
        purpose="Class and exam timetabling management"
        contextLabel="Timetable Committee"
        summary="Monitor class schedules and exam slots"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Timetable Committee Dashboard</h2>
        <p>Class and exam scheduling information will load once backend API is connected.</p>
      </main>
    </div>
  );
}