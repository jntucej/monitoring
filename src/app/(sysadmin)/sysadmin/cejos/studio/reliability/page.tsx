"use client";

import { ReliabilityWorkspace } from "@/components/cejos/studio/ReliabilityWorkspace";

/**
 * /sysadmin/cejos/studio/reliability — the Reliability Center (Phase 3).
 *
 * Evidence-driven operational health. Bound to /api/sysadmin/state + the
 * dedicated deployments / backup-status feeds. Never shows a fabricated
 * healthy state; a missing source renders as UNAVAILABLE / UNKNOWN.
 */
export default function StudioReliabilityPage() {
  return <ReliabilityWorkspace />;
}
