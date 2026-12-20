"use client";

import React from "react";
import { Clock, ExternalLink, EyeOff, Sparkles } from "lucide-react";
import type {
  AreaAdapter,
  AreaId,
  NodeStatus,
  SpatialDeepLink,
  SpatialNode,
} from "@/lib/org-map-adapters";
import { RosterViewInLink } from "@/components/shared/RosterSpatialToggle";
import {
  getClusterHue,
  getLineageList,
  isVpPrivacyMasked,
  weekRosterTone,
} from "./spatial-layout";

export interface SpatialInspectorProps {
  adapter: AreaAdapter;
  nodes: SpatialNode[];
  selectedNode: SpatialNode | null;
  activeAreaId: AreaId;
  vpPrivacyMode: boolean;
  revealUuids: boolean;
  serverIsSuperAdmin: boolean;
  rosterRoute: string | null;
  onSelectNode: (id: string) => void;
  onTriggerAction: (link: SpatialDeepLink) => void;
}

function StatusBadge({ status }: { status: NodeStatus }) {
  if (status === "online") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-action-success/25 bg-action-success/10 px-2 py-0.5 text-[10px] font-semibold text-action-success">
        <span className="h-1.5 w-1.5 rounded-full bg-action-success" />
        Active
      </span>
    );
  }
  if (status === "alert") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-action-danger/25 bg-action-danger/10 px-2 py-0.5 text-[10px] font-semibold text-action-danger">
        <span className="h-1.5 w-1.5 animate-ping rounded-full bg-action-danger" />
        Alert
      </span>
    );
  }
  if (status === "offline") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-text-muted">
        <span className="h-1.5 w-1.5 rounded-full bg-border-strong" />
        Offline
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-action-warning/25 bg-action-warning/10 px-2 py-0.5 text-[10px] font-semibold text-action-warning">
      <span className="h-1.5 w-1.5 rounded-full bg-action-warning" />
      {status === "delegated" ? "Delegated" : "Leave"}
    </span>
  );
}

export function SpatialInspector({
  adapter,
  nodes,
  selectedNode,
  activeAreaId,
  vpPrivacyMode,
  revealUuids,
  serverIsSuperAdmin,
  rosterRoute,
  onSelectNode,
  onTriggerAction,
}: SpatialInspectorProps) {
  if (!selectedNode) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
        <p className="text-xs text-text-muted">Select a node to inspect its details.</p>
      </div>
    );
  }

  const privacyBoundary = isVpPrivacyMasked(adapter, activeAreaId, selectedNode, vpPrivacyMode);
  const hue = getClusterHue(adapter, selectedNode.clusterId);
  const lineage = getLineageList(nodes, selectedNode.id);
  const weekdayLabels = adapter.weekdayLabels;
  const rosterHref = rosterRoute
    ? `${rosterRoute}?focusUserId=${encodeURIComponent(
        selectedNode.id,
      )}&date=${new Date().toISOString().slice(0, 10)}`
    : null;

  return (
    <>
      <div className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
        {privacyBoundary ? (
          <div className="space-y-2 py-4 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-action-warning/25 bg-action-warning/10 text-action-warning">
              <EyeOff className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="text-xs font-bold text-text-primary">VP privacy boundary active</div>
            <p className="text-[11px] leading-relaxed text-text-muted">
              Individual records are masked by the{" "}
              <code className="font-mono text-text-secondary">vice_principal</code> privacy
              boundary. Showing aggregate unit information only:
            </p>
            <div className="rounded-lg border border-border bg-surface-muted p-2.5 text-xs font-semibold text-text-primary">
              {selectedNode.aggregateSummary || "Aggregate unit metrics only"}
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ring-2 ring-offset-2"
                  style={{
                    backgroundColor: hue.hex,
                    ["--tw-ring-color" as string]: hue.hex,
                  }}
                >
                  {selectedNode.initials}
                </div>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-text-primary">
                    {selectedNode.name}
                  </h3>
                  <p className="truncate text-xs text-text-muted">{selectedNode.role}</p>
                </div>
              </div>
              <StatusBadge status={selectedNode.status} />
            </div>

            {selectedNode.roleContexts && selectedNode.roleContexts.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {selectedNode.roleContexts.map((context, index) => (
                  <span
                    key={`${context}-${index}`}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-muted px-2 py-0.5 font-mono text-[10px] font-medium text-text-secondary"
                  >
                    <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                    {context}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-3.5 grid grid-cols-2 gap-2.5 border-t border-border pt-3.5 text-xs">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                  Employee / Roll Code
                </div>
                <div className="mt-0.5 font-mono font-semibold text-text-primary">
                  {selectedNode.code}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                  Operational Scope
                </div>
                <div className="mt-0.5 truncate font-medium text-text-secondary" title={selectedNode.scope}>
                  {selectedNode.scope}
                </div>
              </div>
              <div className="col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                  Live Presence Signal
                </div>
                <div className="mt-0.5 font-medium text-text-primary">{selectedNode.statusText}</div>
              </div>

              {revealUuids && serverIsSuperAdmin && (
                <div className="col-span-2 flex items-center justify-between gap-2 rounded-lg bg-action-primary p-2 font-mono text-[10px] text-white">
                  <span className="opacity-75">internal_uuid:</span>
                  <span className="truncate">{selectedNode.uuid ?? "Not provided"}</span>
                </div>
              )}
            </div>

            <div className="mt-3.5 border-t border-border pt-3">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                Today&apos;s duty slots
              </div>
              {selectedNode.todaySchedule.length === 0 ? (
                <p className="text-[11px] text-text-muted">No duty shifts scheduled today.</p>
              ) : (
                <div className="space-y-1.5">
                  {selectedNode.todaySchedule.map((slot, index) => (
                    <div
                      key={`${slot}-${index}`}
                      className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-[11px] font-medium text-text-secondary"
                    >
                      <Clock className="h-3 w-3 shrink-0 text-action-info" aria-hidden="true" />
                      <span className="truncate">{slot}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-3.5 border-t border-border pt-3">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                  Weekly duty roster
                </span>
                <span className="font-mono text-[10px] text-text-muted">
                  {weekdayLabels.length > 0
                    ? `${weekdayLabels[0]} – ${weekdayLabels[weekdayLabels.length - 1]}`
                    : ""}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1">
                {weekdayLabels.map((day, index) => {
                  const value = selectedNode.weekRoster[index] || "—";
                  const tone = weekRosterTone(selectedNode, index);
                  return (
                    <div
                      key={day}
                      className="rounded-lg border border-border bg-surface-muted p-1 text-center"
                    >
                      <div className="text-[9px] font-semibold text-text-muted">{day}</div>
                      <div
                        className={`mt-1 truncate rounded px-0.5 py-0.5 font-mono text-[9px] font-bold ${
                          tone === "neutral"
                            ? "bg-surface text-text-muted"
                            : tone === "warning"
                              ? "bg-action-warning/10 text-action-warning"
                              : "bg-action-success/10 text-action-success"
                        }`}
                        title={value}
                      >
                        {value}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 space-y-2 border-t border-border pt-3.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                Roster &amp; record links
              </div>
              {selectedNode.deepLinks.map((link, index) => (
                <button
                  key={`${link.label}-${index}`}
                  type="button"
                  onClick={() => onTriggerAction(link)}
                  className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                    index === 0
                      ? "bg-action-primary text-white shadow-sm hover:bg-action-primary-hover"
                      : "border border-border bg-surface text-text-secondary hover:bg-surface-muted"
                  }`}
                >
                  <span className="truncate">{link.label}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                </button>
              ))}
              {rosterHref && (
                <div className="pt-1">
                  <RosterViewInLink href={rosterHref} label="Timeline Grid" />
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-surface p-3.5 shadow-sm">
        <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">
          Reporting lineage
        </div>
        <div className="space-y-1.5">
          {lineage.map((ancestor, index) => {
            const ancestorHue = getClusterHue(adapter, ancestor.clusterId);
            const isLast = index === lineage.length - 1;
            const masked = isVpPrivacyMasked(adapter, activeAreaId, ancestor, vpPrivacyMode);
            return (
              <button
                key={ancestor.id}
                type="button"
                onClick={() => onSelectNode(ancestor.id)}
                aria-current={isLast ? "true" : undefined}
                className={`flex min-h-11 w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                  isLast
                    ? "bg-action-primary font-semibold text-white"
                    : "text-text-secondary hover:bg-surface-muted"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: ancestorHue.hex }}
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {masked ? `Aggregate Unit (${ancestor.code})` : ancestor.name}
                  </span>
                </span>
                <span
                  className={`shrink-0 font-mono text-[10px] ${
                    isLast ? "text-white/75" : "text-text-muted"
                  }`}
                >
                  T{ancestor.tier}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
