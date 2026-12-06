// src/components/profile/ProfileConfigClient.tsx
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  ShieldCheck, FolderOpen, Users, Layers, CheckCircle2, Clock,
} from "lucide-react";

interface PositionSummary {
  id: string;
  position_key: string;
  display_title: string;
  associated_roles: string[];
  occupant_name: string | null;
  occupant_id: string | null;
  is_active: boolean;
}

interface RelSummary {
  id: string;
  relationship: string;
  source_name: string | null;
  source_position: string | null;
  target_name: string | null;
  target_position: string | null;
  status: string;
}

export function ProfileConfigClient() {
  const [positions, setPositions] = useState<PositionSummary[]>([]);
  const [rels, setRels] = useState<RelSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"positions" | "hierarchy" | "roles">("positions");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/positions", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/hierarchy", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([posJson, relJson]) => {
      if (cancelled) return;
      setPositions(posJson?.data?.positions ?? []);
      setRels(relJson?.data?.relationships ?? []);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const vacant = positions.filter((p) => !p.occupant_name);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-text-primary">Profile & Workspace Configuration</h1>
        <p className="mt-1 text-xs text-text-muted">
          Institutional configuration state. Changes are published via the admin workflow and versioned.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5">
        {(["positions", "hierarchy", "roles"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              tab === t ? "bg-action-primary text-white" : "bg-bg-sunken text-text-muted hover:text-text-primary"
            }`}
          >
            {t === "positions" ? "Position Registry" : t === "hierarchy" ? "Hierarchy" : "Role Registry"}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-text-muted">Loading…</p>
      ) : (
        <>
          {tab === "positions" && (
            <div className="space-y-3">
              {vacant.length > 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-600">
                  <strong>{vacant.length} vacant position{vacant.length > 1 ? "s" : ""}:</strong>{" "}
                  {vacant.map((p) => p.display_title).join(", ")}
                </div>
              )}
              <ul className="space-y-2">
                {positions.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 rounded-lg border border-border bg-bg-elevated p-3">
                    <FolderOpen className="h-4 w-4 shrink-0 text-text-muted" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <Link href={`/positions/${p.id}`} className="text-sm font-semibold text-text-primary hover:text-action-primary hover:underline">
                          {p.display_title}
                        </Link>
                        {!p.occupant_name && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-600">
                            Vacant
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-text-muted">
                        {p.position_key} · {p.occupant_name ?? "No occupant"}
                      </p>
                    </div>
                    <span className="rounded bg-bg-sunken px-1.5 py-0.5 text-[10px] text-text-muted">
                      {p.associated_roles.join(", ")}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {tab === "hierarchy" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-text-muted">
                <Layers className="h-4 w-4" />
                {rels.length} active relationships
              </div>
              {rels.length === 0 ? (
                <p className="text-sm text-text-muted">No relationships configured.</p>
              ) : (
                <ul className="space-y-1.5">
                  {rels.map((r) => (
                    <li key={r.id} className="flex items-center gap-2 text-xs rounded-lg bg-bg-sunken px-3 py-2">
                      <span className="font-medium text-text-primary">
                        {r.source_name ?? r.source_position ?? "—"}
                      </span>
                      <span className="rounded bg-action-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-action-primary">
                        {r.relationship}
                      </span>
                      <span className="font-medium text-text-primary">
                        {r.target_name ?? r.target_position ?? "—"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {tab === "roles" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-text-muted">
                <Users className="h-4 w-4" />
                29 role keys · all have config/roles files
              </div>
              <div className="rounded-lg border border-border bg-bg-elevated p-4 text-xs text-text-muted space-y-2">
                <p>
                  <strong className="text-text-primary">Configuration ownership:</strong>
                </p>
                <p>
                  Administrators manage the role registry, profile schemas, field policies,
                  dashboard templates, widget registry, navigation templates, and theme policies.
                </p>
                <p>
                  Individuals customize their permitted profile fields, dashboard layout,
                  widgets, navigation, appearance, and notification preferences.
                </p>
                <p className="flex items-center gap-1.5 text-amber-500">
                  <Clock className="h-3.5 w-3.5" />
                  Publish/rollback workflow: Draft → Validate → Review → Approve → Publish → Active.
                </p>
                <p className="flex items-center gap-1.5 text-emerald-500">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Published configuration versions are immutable; changes create a new version.
                </p>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
