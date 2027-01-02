"use client";

import { ActivityTimeline } from "@/components/cejos/studio/ActivityTimeline";

/**
 * /sysadmin/cejos/studio/activity — the Activity Timeline (Phase 3).
 *
 * Bound to GET /api/sysadmin/studio-activity (real public.audit_events joined
 * to users). Audit records only — telemetry is a separate source and is never
 * shown here as an audit. No fake events.
 */
export default function StudioActivityPage() {
  return <ActivityTimeline />;
}
