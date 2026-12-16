"use client";

import React from "react";
import {
  ShieldAlert,
  PhoneCall,
  Navigation,
  CheckCircle2,
  MapPin,
} from "lucide-react";
import type { LocationIncidentAlert } from "@/lib/security-post-dispatch";

export function PostIncidentBanner({
  incidents,
  onAcknowledge,
  onResolve,
}: {
  incidents: LocationIncidentAlert[];
  onAcknowledge: (incidentId: string) => void;
  onResolve: (incidentId: string) => void;
}) {
  const active = incidents.filter((i) => i.status !== "RESOLVED");
  if (active.length === 0) return null;

  return (
    <section
      data-testid="post-incident-banner"
      aria-label="Active location incidents at your post"
      className="space-y-2.5"
    >
      {active.map((inc) => {
        const isDistress = inc.severity === "distress";
        return (
          <div
            key={inc.id}
            className={`surface-card min-w-0 space-y-2.5 p-3.5 sm:p-4 ${
              isDistress
                ? "border-action-danger/30 bg-action-danger/10"
                : "border-action-warning/30 bg-action-warning/10"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-action-danger">
                    <ShieldAlert className="h-4 w-4" />
                    {isDistress ? "Student Safety Alert" : "Location Complaint"} •{" "}
                    {inc.ticketCode}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-border bg-bg-surface px-2 py-0.5 text-[11px] font-medium text-text-primary">
                    <MapPin className="size-3 text-action-primary" aria-hidden />
                    {inc.postName}
                    {inc.exactSpot ? ` (${inc.exactSpot})` : ""}
                  </span>
                </div>
                <p className="text-sm font-semibold text-text-primary">
                  {inc.summary}
                </p>
                <p className="text-xs text-text-muted">
                  Student:{" "}
                  <strong className="text-text-primary">{inc.studentName}</strong>
                  {inc.studentRoll ? ` (${inc.studentRoll})` : ""}
                  {inc.ackByGuardName
                    ? ` • Responding: ${inc.ackByGuardName}`
                    : ""}
                </p>
              </div>

              <span className="rounded-md border border-border bg-bg-surface px-2.5 py-0.5 font-mono text-[11px] font-semibold text-text-primary">
                {inc.status}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
              {inc.studentPhone && (
                <a
                  href={`tel:${inc.studentPhone}`}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-action-success px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  <PhoneCall className="size-3.5" aria-hidden />
                  <span>Call Student Now</span>
                </a>
              )}

              {inc.status === "OPEN" && (
                <button
                  type="button"
                  onClick={() => onAcknowledge(inc.id)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-action-primary px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  <Navigation className="size-3.5" aria-hidden />
                  <span>Acknowledge &amp; Go There</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onResolve(inc.id)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-2 text-xs font-medium text-text-primary transition hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <CheckCircle2 className="size-3.5 text-action-success" aria-hidden />
                <span>Mark Resolved &amp; Back on Post</span>
              </button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
