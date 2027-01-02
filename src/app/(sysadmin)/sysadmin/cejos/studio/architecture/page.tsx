"use client";

import dynamic from "next/dynamic";
import { LoadingSkeleton } from "@/components/cejos/studio/primitives";

// Phase 4 Workstream B — code-split the large architecture explorer (2k+ lines)
// so it is not part of the studio's initial route load.
const ArchitectureExplorer = dynamic(
  () => import("@/components/cejos/studio/ArchitectureExplorer"),
  {
    ssr: false,
    loading: () => <LoadingSkeleton rows={3} className="h-40" />,
  }
);

export default function StudioArchitecturePage() {
  return <ArchitectureExplorer />;
}
