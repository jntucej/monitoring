"use client";

/**
 * DelegationPanel — shows a user's dual-capacity / acting state:
 *   - who they've delegated to (delegatedOut)
 *   - who's acting on their behalf right now (delegatedIn)
 *   - their acting capacities from the hierarchy graph (VP acting HOD, etc.)
 *   - their teaching load
 *
 * Pure read; data comes from /api/faculty-delegations + /api/delegations +
 * the org-map acting-capacities. No mutations here — creation happens in
 * the admin UI.
 */

import { useEffect, useState } from "react";
import {
  ArrowRight,
  Clock,
  GraduationCap,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { getAuthHeaders } from "@/lib/utils";

interface DelegationRow {
  id: string;
  faculty_id: string;
  delegate_faculty_id: string;
  delegate_label: string;
  leave_type: string;
  window_start: string;
  window_end: string | null;
  handover_notes: string | null;
  status: string;
  faculty_name?: string | null;
  delegate_name?: string | null;
}

interface ActingCapacity {
  label: string | null;
  relationship: string;
  scope_id: string | null;
  expires: string | null;
}

export function DelegationPanel() {
  const user = useAuthStore((s) => s.user);
  const [delegations, setDelegations] = useState<DelegationRow[]>([]);
  const [capacities, setCapacities] = useState<ActingCapacity[]>([]);
  const [teaching, setTeaching] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    (async () => {
      try {
        const [dRes, oRes] = await Promise.all([
          fetch("/api/faculty-delegations?active=true", {
            headers: getAuthHeaders(),
          }),
          fetch(`/api/org-map?area=institutional`, {
            headers: getAuthHeaders(),
          }).catch(() => null),
        ]);
        if (dRes.ok) {
          const j = await dRes.json().catch(() => null);
          const all: DelegationRow[] = j?.data ?? [];
          setDelegations(
            all.filter(
              (r) =>
                r.faculty_id === user.id || r.delegate_faculty_id === user.id
            )
          );
        }
        if (oRes?.ok) {
          const oj = await oRes.json().catch(() => null);
          const nodes: any[] = oj?.data?.nodes ?? [];
          const me = nodes.find((n) => n.id === user.id);
          setCapacities(
            Array.isArray(me?.acting_capacities) ? me.acting_capacities : []
          );
          setTeaching(typeof me?.teaching_periods === "number" ? me.teaching_periods : 0);
        }
      } catch {
        /* non-fatal */
      } finally {
        setLoading(false);
      }
    })();
  }, [user?.id]);

  const outgoing = delegations.filter((d) => d.faculty_id === user?.id);
  const incoming = delegations.filter((d) => d.delegate_faculty_id === user?.id);

  if (!loading && outgoing.length === 0 && incoming.length === 0 && capacities.length === 0 && teaching === 0) {
    return null;
  }

  return (
    <section
      aria-label="Delegations & acting capacities"
      className="surface-card bg-bg-surface p-4 space-y-3"
    >
      <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-action-primary" />
        Delegations &amp; Acting Capacities
      </h2>

      {outgoing.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-text-muted uppercase mb-2 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5" /> You delegated to
          </h3>
          <ul className="space-y-1.5">
            {outgoing.map((d) => (
              <li key={d.id} className="text-xs text-text-primary flex items-center gap-2">
                <span className="font-medium">{d.delegate_label ?? d.delegate_name ?? "Delegate"}</span>
                <span className="text-text-muted">({d.leave_type})</span>
                <Clock className="w-3 h-3 text-text-muted" />
                <span className="text-text-muted">
                  {new Date(d.window_start).toLocaleDateString()}
                  {" – "}
                  {d.window_end ? new Date(d.window_end).toLocaleDateString() : "ongoing"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {incoming.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-text-muted uppercase mb-2 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5" /> You are acting for
          </h3>
          <ul className="space-y-1.5">
            {incoming.map((d) => (
              <li key={d.id} className="text-xs text-text-primary flex items-center gap-2">
                <span className="font-medium">{d.faculty_name ?? "Senior"}</span>
                <ArrowRight className="w-3 h-3 text-text-muted" />
                <span className="text-text-muted">{d.leave_type}</span>
                {d.handover_notes && (
                  <span className="text-text-muted truncate max-w-[12rem]">
                    · {d.handover_notes}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {capacities.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-text-muted uppercase mb-2">
            Acting capacities
          </h3>
          <ul className="space-y-1.5">
            {capacities.map((c, i) => (
              <li key={i} className="text-xs text-text-primary">
                {c.label ?? c.relationship}
                {c.scope_id && (
                  <span className="text-text-muted"> · {c.scope_id}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {teaching > 0 && (
        <div className="text-xs text-text-primary flex items-center gap-1.5">
          <GraduationCap className="w-3.5 h-3.5 text-action-primary" />
          Also teaches {teaching} period{teaching === 1 ? "" : "s"}
        </div>
      )}
    </section>
  );
}
