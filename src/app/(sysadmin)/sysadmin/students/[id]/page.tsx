// src/app/(sysadmin)/sysadmin/students/[id]/page.tsx
// Sysadmin per-student record. Full management view + the shared infographic
// (attendance verdict, presence, complaints, residence).

"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { StudentInfographicPanel } from "@/components/shared/StudentInfographicPanel";
import { getAuthHeaders } from "@/lib/utils";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

function SysadminStudentDetail() {
  const { id } = useParams<{ id: string }>();
  const [record, setRecord] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    fetch(`/api/persons/${encodeURIComponent(id)}`, { headers: getAuthHeaders(), cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!alive) return;
        setRecord(j?.data?.person ?? j?.data ?? j);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, [id]);

  const person = record?.person ?? record;

  if (loading) return <PageLoading />;

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">
            {person?.fullName ?? person?.name ?? "Student"}
          </h1>
          <p className="text-xs text-text-muted">
            {person?.roll ?? person?.uniqueId ?? id} · {person?.status ?? "—"}
          </p>
        </div>
        <Link
          href="/sysadmin/students"
          className="inline-flex items-center gap-1.5 rounded border border-border bg-bg-surface px-3 py-1.5 text-xs font-semibold text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Roster
        </Link>
      </div>

      {/* Identity + management facts */}
      {person && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="rounded-lg border border-border bg-bg-surface p-3">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground">Email</div>
            <div className="text-sm text-text-primary">{person.email ?? "—"}</div>
          </div>
          <div className="rounded-lg border border-border bg-bg-surface p-3">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground">Phone</div>
            <div className="text-sm text-text-primary">{person.phone ?? "—"}</div>
          </div>
          <div className="rounded-lg border border-border bg-bg-surface p-3">
            <div className="text-[11px] font-semibold uppercase text-muted-foreground">Year / Section</div>
            <div className="text-sm text-text-primary">
              {person.year ? `Y${person.year}` : "—"} {person.section ? `· ${person.section}` : ""}
            </div>
          </div>
        </div>
      )}

      {/* Infographic */}
      <StudentInfographicPanel studentId={person?.id ?? id} />

      <DrillDownNav
        links={[
          { href: "/sysadmin", label: "Sysadmin" },
          { href: "/sysadmin/students", label: "Students" },
        ]}
      />
    </div>
  );
}

export default function SysadminStudentDetailPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <SysadminStudentDetail />
    </Suspense>
  );
}
