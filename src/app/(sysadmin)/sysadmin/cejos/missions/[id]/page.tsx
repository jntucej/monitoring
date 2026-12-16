"use client";

import { useParams } from "next/navigation";
import MissionDetailWorkspace from "@/components/cejos/workspaces/MissionDetailWorkspace";

export default function Page() {
  const params = useParams<{ id: string }>();
  return <MissionDetailWorkspace missionId={params.id} />;
}
