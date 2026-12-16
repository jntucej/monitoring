"use client";

import { Brain, Database, FileText, GitBranch, Clock, Shield } from "lucide-react";
import { useState } from "react";
import { cejosAdapter } from "@/lib/cejos/api";
import { MockNotice } from "@/components/cejos/common/Feedback";

/*
 * Memory namespaces and records are fixture data — no live memory API exists on
 * the AUTOPILOT control plane yet. Label it explicitly instead of pretending
 * these are live telemetry.
 */

const namespaces = [
  {
    id: "mem-kb",
    label: "Institutional Knowledge Base",
    type: "vector",
    items: 342,
    scope: "tenant:academic",
    lastAccess: "2h ago",
  },
  {
    id: "mem-policy",
    label: "Policy Rules",
    type: "structured",
    items: 34,
    scope: "system",
    lastAccess: "1d ago",
  },
  {
    id: "mem-org",
    label: "Organizational Chart",
    type: "graph",
    items: 12,
    scope: "tenant:academic",
    lastAccess: "3d ago",
  },
  {
    id: "mem-logs",
    label: "Execution Logs",
    type: "time_series",
    items: 1580,
    scope: "all",
    lastAccess: "30s ago",
  },
];

const records = [
  {
    id: "rec-001",
    key: "academic.grading_policy.cs",
    namespace: "mem-kb",
    classification: "institutional",
    confidence: 0.94,
    verification: "verified" as const,
    version: 3,
    supersededBy: null,
    createdAt: "2026-01-15T00:00:00Z",
    expiresAt: "2027-01-15T00:00:00Z",
    provenance: "uploaded by operator-akarsh",
  },
  {
    id: "rec-002",
    key: "academic.syllabus.eng.2026",
    namespace: "mem-kb",
    classification: "document",
    confidence: 0.89,
    verification: "pending" as const,
    version: 1,
    supersededBy: null,
    createdAt: "2026-11-20T00:00:00Z",
    expiresAt: null,
    provenance: "retrieved by Research Agent",
  },
  {
    id: "rec-003",
    key: "system.policy.read_only_constraint",
    namespace: "mem-policy",
    classification: "policy",
    confidence: 1.0,
    verification: "verified" as const,
    version: 7,
    supersededBy: null,
    createdAt: "2026-01-01T00:00:00Z",
    expiresAt: null,
    provenance: "system:policy-engine",
  },
];

type Section = "namespaces" | "records" | "provenance" | "policy";

const sections: Array<{ id: Section; label: string }> = [
  { id: "namespaces", label: "Namespaces" },
  { id: "records", label: "Records" },
  { id: "provenance", label: "Provenance" },
  { id: "policy", label: "Policy" },
];

export default function MemoryWorkspace() {
  const [section, setSection] = useState<Section>("namespaces");

  const typeIcon: Record<string, any> = {
    vector: Database,
    structured: FileText,
    graph: GitBranch,
    time_series: Clock,
  };

  const verificationColor: Record<string, string> = {
    verified: "bg-emerald/10 text-emerald",
    pending: "bg-amber/10 text-amber",
  };

  return (
    <div className="flex-1 overflow-y-auto p-5">
      <MockNotice>
        Memory namespaces and records are fixture data — the AUTOPILOT control
        plane does not expose a live memory API yet.
      </MockNotice>

      <div className="mb-5">
        <h1 className="text-xl font-bold text-foreground">Memory</h1>
        <p className="text-xs text-muted mt-0.5">
          Namespace exploration, record provenance and governance
        </p>
      </div>

      {/* Sections */}
      <div className="flex border-b border-border mb-5">
        {sections.map((s) => (
          <button
            key={s.id}
            onClick={() => setSection(s.id)}
            aria-current={section === s.id ? "page" : undefined}
            className={`px-4 py-2 text-xs font-medium border-b-2 transition-colors ${
              section === s.id
                ? "border-teal text-teal"
                : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {section === "namespaces" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {namespaces.map((ns) => {
            const Icon = typeIcon[ns.type] ?? Database;
            return (
              <div
                key={ns.id}
                className="rounded-xl border border-border bg-surface p-4 hover:bg-surface-2 transition-colors"
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="flex size-9 items-center justify-center rounded-lg bg-emerald/10 border border-emerald/20">
                    <Icon className="size-4 text-emerald" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-foreground truncate">
                      {ns.label}
                    </h3>
                    <p className="text-[10px] text-muted">
                      {ns.id} · {ns.type}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-muted shrink-0">
                    {ns.items}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-border">
                  <span className="text-[10px] text-muted">scope: {ns.scope}</span>
                  <span className="text-[10px] text-muted">{ns.lastAccess}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {section === "records" && (
        <div className="space-y-3">
          {records.map((rec) => (
            <div
              key={rec.id}
              className="rounded-xl border border-border bg-surface p-4 hover:bg-surface-2 transition-colors"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Brain className="size-3.5 text-emerald" />
                  <span className="font-mono text-xs text-foreground">
                    {rec.key}
                  </span>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${verificationColor[rec.verification]}`}
                >
                  {rec.verification}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] text-muted">
                <div>
                  <p className="text-[9px] text-muted uppercase tracking-wider mb-0.5">
                    Classification
                  </p>
                  <p className="text-foreground/80">{rec.classification}</p>
                </div>
                <div>
                  <p className="text-[9px] text-muted uppercase tracking-wider mb-0.5">
                    Confidence
                  </p>
                  <p className="text-foreground/80 font-mono">{rec.confidence}</p>
                </div>
                <div>
                  <p className="text-[9px] text-muted uppercase tracking-wider mb-0.5">
                    Version
                  </p>
                  <p className="text-foreground/80 font-mono">v{rec.version}</p>
                </div>
                <div>
                  <p className="text-[9px] text-muted uppercase tracking-wider mb-0.5">
                    Provenance
                  </p>
                  <p className="text-foreground/80 truncate">{rec.provenance}</p>
                </div>
              </div>

              <div className="flex items-center gap-3 mt-3 pt-2 border-t border-border">
                <span className="text-[10px] text-muted">
                  Created: {new Date(rec.createdAt).toLocaleDateString("en")}
                </span>
                {rec.expiresAt && (
                  <span className="text-[10px] text-muted">
                    Expires: {new Date(rec.expiresAt).toLocaleDateString("en")}
                  </span>
                )}
                {rec.supersededBy && (
                  <span className="text-[10px] text-amber">
                    Superseded by: {rec.supersededBy}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {section === "provenance" && (
        <div className="rounded-xl border border-border bg-surface p-6">
          <p className="text-sm text-muted">
            Provenance inspection requires a selected record. Select an entry
            under Records to inspect its full provenance chain here.
          </p>
        </div>
      )}

      {section === "policy" && (
        <div className="space-y-3">
          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center gap-2 mb-2">
              <Shield className="size-4 text-teal" />
              <h3 className="text-sm font-semibold text-foreground">
                Memory Governance Policy
              </h3>
            </div>
            <p className="text-[11px] text-foreground/70 mb-3">
              Memory records are governed by the Rust policy engine. The UI
              displays provenance and classification but does not mutate memory
              state. All writes require backend policy validation.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg bg-background border border-border p-3">
                <p className="text-[10px] text-muted uppercase tracking-wider mb-1">
                  Write Access
                </p>
                <p className="text-xs text-foreground/80">
                  Requires: policy.approve + agent.write_memory
                </p>
              </div>
              <div className="rounded-lg bg-background border border-border p-3">
                <p className="text-[10px] text-muted uppercase tracking-wider mb-1">
                  Read Access
                </p>
                <p className="text-xs text-foreground/80">
                  Scoped by tenant + agent memory namespace membership
                </p>
              </div>
              <div className="rounded-lg bg-background border border-border p-3">
                <p className="text-[10px] text-muted uppercase tracking-wider mb-1">
                  Expiry
                </p>
                <p className="text-xs text-foreground/80">
                  TTL enforced by backend, not UI. Expired records are flagged,
                  not auto-deleted.
                </p>
              </div>
              <div className="rounded-lg bg-background border border-border p-3">
                <p className="text-[10px] text-muted uppercase tracking-wider mb-1">
                  Supersession
                </p>
                <p className="text-xs text-foreground/80">
                  Version chain tracked per key. Newer versions supersede older
                  ones atomically in the Rust runtime.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {cejosAdapter.mode === "live" && (
        <p className="mt-4 text-[10px] text-muted">
          Live memory inspection is not available in live mode yet — namespace
          and record listings above remain fixture reference data.
        </p>
      )}
    </div>
  );
}
