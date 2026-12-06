// src/components/profile/PositionPreviewClient.tsx
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  FolderOpen, User, Clock, ShieldCheck, ArrowUpRight, ChevronRight,
} from "lucide-react";

interface PositionData {
  position: {
    id: string;
    position_key: string;
    display_title: string;
    description: string | null;
    scope_type: string;
    associated_roles: string[];
    occupancy_policy: string;
    is_active: boolean;
  };
  occupants: Array<{
    id: string;
    user_id: string;
    name: string;
    email: string | null;
    is_occupant: boolean;
    effective_from: string;
    effective_to: string | null;
    notes?: string | null;
  }>;
  relationships: {
    outgoing: Array<{ relationship: string; target_type: string; target_id: string; status: string }>;
    incoming: Array<{ relationship: string; source_type: string; source_id: string; status: string }>;
  };
}

function fmt(d: string | null) {
  if (!d) return "present";
  try {
    return new Date(d).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return d;
  }
}

export function PositionPreviewClient({ positionId }: { positionId: string }) {
  const [data, setData] = useState<PositionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/positions/${encodeURIComponent(positionId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((j) => {
        if (cancelled) return;
        if (j?.success && j?.data) setData(j.data as PositionData);
        else setError("Position not available.");
      })
      .catch(() => { if (!cancelled) setError("Position not available."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [positionId]);

  if (loading) {
    return (
      <div className="flex items-center gap-3 text-sm text-text-muted py-8">
        <Clock className="h-4 w-4 animate-spin" />
        Loading position…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-border bg-bg-elevated p-6 text-center">
        <p className="text-sm text-text-muted">{error ?? "Not found"}</p>
        <Link href="/admin/profile-config" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-action-primary hover:underline">
          Back to configuration
          <ChevronRight className="h-3 w-3" />
        </Link>
      </div>
    );
  }

  const { position, occupants, relationships } = data;
  const vacant = !occupants.length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start gap-4 rounded-2xl border border-border bg-bg-elevated p-5">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-action-primary/10 text-action-primary">
          <FolderOpen className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-lg font-semibold text-text-primary">{position.display_title}</h1>
            {vacant && (
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-600">
                Vacant
              </span>
            )}
          </div>
          <p className="text-xs text-text-muted">{position.position_key}</p>
          {position.description && (
            <p className="mt-2 text-xs text-text-muted/80 max-w-lg">{position.description}</p>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="rounded bg-bg-sunken px-1.5 py-0.5 text-[10px] text-text-muted">
              scope: {position.scope_type}
            </span>
            <span className="rounded bg-bg-sunken px-1.5 py-0.5 text-[10px] text-text-muted">
              {position.occupancy_policy}
            </span>
            {position.associated_roles.map((r) => (
              <span key={r} className="rounded bg-action-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-action-primary">
                {r}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Occupants */}
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
          <User className="h-4 w-4" />
          {vacant ? "No current occupant" : "Current occupant"}
        </h2>
        {vacant ? (
          <p className="text-xs text-text-muted">This position is currently vacant.</p>
        ) : (
          <ul className="space-y-2">
            {occupants.map((o) => (
              <li key={o.id} className="flex items-start gap-3 text-xs">
                <Link
                  href={`/profile/${o.user_id}`}
                  className="flex items-center gap-2 rounded-lg bg-bg-sunken px-2.5 py-1.5 font-medium text-text-primary hover:bg-action-primary/10"
                >
                  <User className="h-3.5 w-3.5 text-text-muted" />
                  {o.name}
                  <ArrowUpRight className="h-3 w-3 text-text-muted/50" />
                </Link>
                <span className="text-text-muted">
                  {fmt(o.effective_from)} – {fmt(o.effective_to)}
                  {o.is_occupant ? "" : " · acting"}
                  {o.notes ? ` · ${o.notes}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Relationships */}
      {(relationships.outgoing.length > 0 || relationships.incoming.length > 0) && (
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
            <ShieldCheck className="h-4 w-4" />
            Relationships
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {relationships.outgoing.length > 0 && (
              <div>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-text-muted">Outgoing</h3>
                <ul className="space-y-1">
                  {relationships.outgoing.map((r, i) => (
                    <li key={i} className="flex items-center gap-2 text-xs">
                      <span className="rounded bg-action-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-action-primary">
                        {r.relationship}
                      </span>
                      <span className="text-text-muted">{r.target_type}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {relationships.incoming.length > 0 && (
              <div>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-text-muted">Incoming</h3>
                <ul className="space-y-1">
                  {relationships.incoming.map((r, i) => (
                    <li key={i} className="flex items-center gap-2 text-xs">
                      <span className="rounded bg-action-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-action-primary">
                        {r.relationship}
                      </span>
                      <span className="text-text-muted">{r.source_type}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
