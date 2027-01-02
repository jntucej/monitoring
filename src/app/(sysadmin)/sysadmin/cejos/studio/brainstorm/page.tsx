"use client";

import dynamic from "next/dynamic";
import { LoadingSkeleton } from "@/components/cejos/studio/primitives";

// Phase 4 Workstream B — code-split the heavy canvas workspace so its bundle
// is not pulled into the studio's initial route load. next/dynamic is the
// established pattern in this repo (see campus-map, ChartSlots).
const BrainstormCanvas = dynamic(
  () => import("@/components/cejos/studio/BrainstormCanvas"),
  {
    ssr: false,
    loading: () => <LoadingSkeleton rows={3} className="h-40" />,
  }
);

export default function StudioBrainstormPage() {
  return <BrainstormCanvas />;
}
