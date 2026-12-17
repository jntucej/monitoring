"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useApiResource } from "@/hooks/useApiResource";
import { useResolvedParams } from "@/hooks/useResolvedParams";
import { ClassRepresentatives } from "@/components/hod/ClassRepresentatives";

export default function HodClassRepresentativesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = useResolvedParams(params);
  if (!p) return null;
  const classId = decodeURIComponent(p.id);
  const { data } = useApiResource<{ data: { name: string | null; section: string } }>(
    `/api/classes/${encodeURIComponent(classId)}`,
    { ttlMs: 30_000 },
  );
  const cls = data?.data;
  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4 min-w-0">
        <ContextSituationBar
          roleLabel="Head of Department"
          purpose="Assign Class Representatives (CR) and In-Charge Representatives (ICR) for both genders."
          why="One CR and one ICR per gender per class ensures balanced representation and communication."
          contextLabel={cls ? `${cls.name ?? cls.section} · Representatives` : "Class Representatives"}
          statusTone="info"
          statusSummary="4 representative cells per class (CR/ICR × Boys/Girls)."
          primaryAction={{ label: "Classes", href: "/hod/classes" }}
          secondaryActions={[{ label: "Schedule", href: "/hod/schedule" }]}
        />
        <ClassRepresentatives classId={classId} />
      </div>
    <DrillDownNav links={[
  { href: "/hod/home", label: "Home" },
  { href: "/hod/approvals", label: "Approvals" },
  { href: "/hod/faculty/directory", label: "Faculty" },
  { href: "/hod/students", label: "Students" },
  { href: "/hod/classes", label: "Classes" }
]} />
</Suspense>
  );
}
