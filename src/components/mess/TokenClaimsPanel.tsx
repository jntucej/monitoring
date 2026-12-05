"use client";

// In-charge: "Token Claims" for one special event.
//
// Wires the two mess-token APIs that previously had no UI:
//   GET  /api/mess/special-events/:id/token/audit  → who claimed + audit trail
//   POST /api/mess/special-events/:id/token/revoke  → in-charge revokes a claim
//
// So the in-charge can see every student who got a token for the event, who has
// already used it, who is locked out after failed attempts, and the full
// MESS_TOKEN audit log — and can revoke an active claim by roll.

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldCheck, Ban, ScrollText, Loader2 } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";

interface ClaimToken {
  id: string;
  user_id: string;
  name: string;
  unique_id: string;
  jti: string;
  item_labels: string[];
  issued_at: string;
  expires_at: string;
  used_at: string | null;
  used_method: string | null;
  revoked_at: string | null;
  failed_attempts: number;
  locked_until: string | null;
}
interface AuditRow {
  action: string;
  user_name: string | null;
  details: Record<string, unknown> | null;
  timestamp: string;
}
interface AuditResp {
  data: { tokens: ClaimToken[]; audit: AuditRow[] };
}

function claimState(t: ClaimToken): { label: string; tone: string } {
  if (t.revoked_at) return { label: "Revoked", tone: "text-action-danger" };
  if (t.used_at) return { label: "Used", tone: "text-action-success" };
  if (t.locked_until && new Date(t.locked_until).getTime() > Date.now())
    return { label: "Locked", tone: "text-action-warning" };
  return { label: "Active", tone: "text-action-primary" };
}

export function TokenClaimsPanel({ eventId }: { eventId: string }) {
  const addToast = useUIStore((s) => s.addToast);
  const [data, setData] = useState<AuditResp["data"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [roll, setRoll] = useState("");
  const [reason, setReason] = useState("");
  const [revoking, setRevoking] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/mess/special-events/${encodeURIComponent(eventId)}/token/audit`, {
        headers: getAuthHeaders(),
      });
      const j = await r.json().catch(() => null);
      if (r.ok && j?.data) setData(j.data);
      else setError(j?.error?.message ?? "Could not load token claims");
    } catch {
      setError("Failed to load token claims");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  const revoke = async () => {
    if (!roll.trim() || revoking) return;
    setRevoking(true);
    try {
      const r = await fetch(`/api/mess/special-events/${encodeURIComponent(eventId)}/token/revoke`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ roll: roll.trim().toUpperCase(), reason: reason.trim() || "manual revoke" }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j?.revoked) {
        addToast({ message: `Revoked token for ${roll.trim().toUpperCase()}`, variant: "success" });
        setRoll("");
        setReason("");
        await load(); // re-fetch so the token shows as revoked
      } else {
        addToast({ message: j?.error?.message ?? "Could not revoke token", variant: "error" });
      }
    } catch {
      addToast({ message: "Revoke request failed", variant: "error" });
    } finally {
      setRevoking(false);
    }
  };

  const activeClaims = (data?.tokens ?? []).filter((t) => !t.revoked_at && !t.used_at);

  return (
    <div className="space-y-4">
      {/* Revoke an active claim */}
      <div className="rounded-lg border border-border bg-bg-base p-3">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-text-muted">
          <Ban className="h-3.5 w-3.5" /> Revoke a token
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs">
            <span className="text-text-muted">Roll no</span>
            <input
              value={roll}
              onChange={(e) => setRoll(e.target.value)}
              placeholder="e.g. 27112faa"
              className="mt-0.5 block rounded border border-border bg-bg-surface px-2 py-1 text-sm"
            />
          </label>
          <label className="text-xs">
            <span className="text-text-muted">Reason</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="optional"
              className="mt-0.5 block rounded border border-border bg-bg-surface px-2 py-1 text-sm"
            />
          </label>
          <button
            type="button"
            onClick={() => void revoke()}
            disabled={!roll.trim() || revoking}
            className="inline-flex items-center gap-1.5 rounded border border-action-danger/40 bg-action-danger/10 px-3 py-1.5 text-xs font-medium text-action-danger disabled:opacity-40"
          >
            {revoking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Revoke
          </button>
        </div>
        {activeClaims.length > 0 && (
          <p className="mt-2 text-[11px] text-text-muted">
            {activeClaims.length} active claim(s): {activeClaims.map((t) => t.name).join(", ")}
          </p>
        )}
      </div>

      {/* Issued tokens */}
      {loading ? (
        <p className="text-xs text-text-muted">Loading claims…</p>
      ) : error ? (
        <p className="text-xs text-action-danger">{error}</p>
      ) : (data?.tokens?.length ?? 0) === 0 ? (
        <p className="text-xs text-text-muted">No tokens issued for this event yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-text-muted uppercase">
                <th className="py-1.5 pr-3">Student</th>
                <th className="py-1.5 pr-3">Items</th>
                <th className="py-1.5 pr-3">Status</th>
                <th className="py-1.5 pr-3">Issued</th>
                <th className="py-1.5">Used / method</th>
              </tr>
            </thead>
            <tbody>
              {(data?.tokens ?? []).map((t) => {
                const st = claimState(t);
                return (
                  <tr key={t.id} className="border-t border-border">
                    <td className="py-1.5 pr-3 text-text-primary">{t.name}</td>
                    <td className="py-1.5 pr-3 text-text-muted">{t.item_labels.join(", ")}</td>
                    <td className={`py-1.5 pr-3 font-medium ${st.tone}`}>{st.label}</td>
                    <td className="py-1.5 pr-3 text-text-muted">{new Date(t.issued_at).toLocaleDateString()}</td>
                    <td className="py-1.5 text-text-muted">
                      {t.used_at
                        ? `${new Date(t.used_at).toLocaleString()} · ${t.used_method ?? "?"}`
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Audit trail */}
      {(data?.audit?.length ?? 0) > 0 && (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-text-muted">
              <ScrollText className="h-3.5 w-3.5" /> Audit trail
            </div>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1 text-[11px] text-action-primary hover:underline"
            >
              <RefreshCw className="h-3 w-3" /> Refresh
            </button>
          </div>
          <ol className="space-y-1.5">
            {(data?.audit ?? []).map((a, i) => (
              <li key={i} className="flex items-start gap-2 text-xs">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 text-text-muted" />
                <span className="text-text-secondary">
                  <span className="font-medium text-text-primary">{a.action.replace("MESS_TOKEN_", "")}</span>{" "}
                  {a.user_name ? `— ${a.user_name}` : ""}
                  <span className="text-text-muted"> · {new Date(a.timestamp).toLocaleString()}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
