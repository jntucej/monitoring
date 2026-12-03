/**
 * sysadmin/ConductPolicies — admin-editable CoC policy viewer.
 *
 * Reads COC_POLICIES from lib/conduct.ts (server-side constant in Phase 5;
 * migrates to a DB table in Phase 6). Renders each policy with its
 * domain, appliesTo flags, and action type.
 */

"use client";

import { useEffect, useState } from "react";
import { Shield, AlertTriangle, CheckCircle2, XCircle, Forward } from "lucide-react";
import { cn } from "@/lib/utils";
import { COC_POLICIES, type CoCPolicy } from "@/lib/conduct";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { errMsg } from "@/lib/err-msg";
import { getAuthHeaders } from "@/lib/utils";

const ACTION_ICONS: Record<CoCPolicy["action"], React.ReactNode> = {
  block: <XCircle className="h-3.5 w-3.5 text-rose-500" />,
  require_stepup: <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />,
  require_dual: <CheckCircle2 className="h-3.5 w-3.5 text-orange-500" />,
  notify_supervisor: <Forward className="h-3.5 w-3.5 text-sky-500" />,
};

const ACTION_LABELS: Record<CoCPolicy["action"], string> = {
  block: "Blocks action",
  require_stepup: "Requires step-up auth",
  require_dual: "Requires co-sign",
  notify_supervisor: "Notifies supervisor",
};

export function ConductPolicies({ className }: { className?: string }) {
  // Fetch the live CoC registry; fall back to the COC_POLICIES const if the
  // endpoint is unreachable (e.g. logged out) so the tab still renders.
  const [policies, setPolicies] = useState<CoCPolicy[]>(COC_POLICIES);
  const [source, setSource] = useState<string>("const");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/sysadmin/conduct", { headers: getAuthHeaders(), credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!alive) return;
        const payload = json?.data ?? json;
        if (payload?.policies?.length) {
          setPolicies(payload.policies);
          setSource(payload.source ?? "api");
        }
      })
      .catch((e) => {
        if (alive) setError(errMsg(e));
      });
    return () => {
      alive = false;
    };
  }, []);

  // ── Conduct flag manager state ──
  const [flagUserId, setFlagUserId] = useState("");
  const [flagChoice, setFlagChoice] = useState("watch");
  const [flagReason, setFlagReason] = useState("");
  const [flagBusy, setFlagBusy] = useState(false);
  const [flagMsg, setFlagMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [flagInfo, setFlagInfo] = useState<{
    currentFlag: string;
    reason: string;
    setAt: string | null;
    expiresAt: string | null;
    active: boolean;
  } | null>(null);

  const fetchFlag = async (uid: string) => {
    if (!uid.trim()) return;
    setFlagUserId(uid.trim());
    setFlagMsg(null);
    try {
      const res = await fetch(`/api/conduct/flags/${encodeURIComponent(flagUserId)}`, {
        headers: getAuthHeaders(),
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json();
      if (json.success) {
        setFlagInfo(json.data);
      } else {
        setFlagInfo(null);
        setFlagMsg({ ok: false, text: json.error?.message ?? "Lookup failed" });
      }
    } catch (e) {
      setFlagInfo(null);
      setFlagMsg({ ok: false, text: errMsg(e) });
    }
  };

  const applyFlag = async () => {
    const uid = flagUserId.trim();
    if (!uid || flagBusy) return;
    const isClear = flagChoice === "clear";
    setFlagBusy(true);
    setFlagMsg(null);
    try {
      const res = await fetch(
        `/api/conduct/flags/${encodeURIComponent(uid)}/${isClear ? "clear" : "set"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          credentials: "include",
          body: JSON.stringify(
            isClear ? { reason: flagReason.trim() || "Manual clear" } : { flag: flagChoice, reason: flagReason.trim() },
          ),
        }
      );
      const json = await res.json();
      if (json.success) {
        setFlagMsg({ ok: true, text: isClear ? "Flag cleared." : `Flag set to ${flagChoice}.` });
        setFlagReason("");
        await fetchFlag(uid);
      } else {
        setFlagMsg({ ok: false, text: json.error?.message ?? "Request failed" });
      }
    } catch (e) {
      setFlagMsg({ ok: false, text: errMsg(e) });
    }
    setFlagBusy(false);
  };

  return (
    <WidgetBoundary name="coc-policies">
      <div className={cn("rounded-xl border border-border bg-bg-elevated p-4 space-y-3", className)}>
        {error && (
          <div className="text-[11px] text-rose-500">CoC registry fetch failed ({error}) — showing cached policies.</div>
        )}
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-action-primary" />
          <h3 className="text-sm font-semibold text-text-primary">Code of Conduct Policies</h3>
          <span className="ml-auto text-[10px] text-text-muted">{policies.length} active · {source}</span>
        </div>

        <div className="space-y-2">
          {policies.map((p) => (
            <div
              key={p.id}
              className="rounded-lg border border-border bg-bg-base px-3 py-2.5"
            >
              <div className="flex items-center gap-2">
                {ACTION_ICONS[p.action]}
                <span className="text-xs font-semibold text-text-primary">{p.rule}</span>
              </div>
              <div className="flex items-center gap-3 mt-1.5 text-[10px] text-text-muted">
                <span>Domain: <strong className="text-text-secondary">{p.domain}</strong></span>
                <span>Flags: <strong className="text-text-secondary">{p.appliesTo.join(", ")}</strong></span>
                <span className="ml-auto">
                  <span
                    className={cn(
                    "rounded-full px-1.5 py-0.5 font-semibold uppercase",
                    p.action === "block" && "bg-rose-500/10 text-rose-500",
                    p.action === "require_stepup" && "bg-amber-500/10 text-amber-500",
                    p.action === "require_dual" && "bg-orange-500/10 text-orange-500",
                    p.action === "notify_supervisor" && "bg-sky-500/10 text-sky-500"
                  )}
                  >
                    {ACTION_LABELS[p.action]}
                  </span>
                </span>
              </div>
            </div>
          ))}
        </div>

        <p className="text-[10px] text-text-muted">
          Source: <code className="text-text-secondary">/api/sysadmin/conduct</code> · {source}. DB-backed editing lands in a later phase.
        </p>

        {/* ── Conduct flag manager ── */}
        <div className="border-t border-border pt-3 space-y-2.5">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-semibold text-text-primary">Conduct Flag Manager</h3>
            <span className="ml-auto text-[10px] text-text-muted">admin · sysadmin</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              aria-label="User ID"
              placeholder="User ID or UUID"
              className="w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-action-primary"
              value={flagUserId}
              onChange={(e) => {
                setFlagUserId(e.target.value);
                setFlagInfo(null);
                setFlagMsg(null);
              }}
            />
            <select
              aria-label="Flag level"
              className="w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
              value={flagChoice}
              onChange={(e) => setFlagChoice(e.target.value)}
            >
              <option value="watch">watch</option>
              <option value="probation">probation</option>
              <option value="suspended">suspended</option>
              <option value="banned">banned</option>
              <option value="clear">clear</option>
            </select>
          </div>

          <input
            aria-label="Reason"
            placeholder={flagChoice === "clear" ? "Clear reason (optional)" : "Reason (required)"}
            className="w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-action-primary"
            value={flagReason}
            onChange={(e) => setFlagReason(e.target.value)}
          />

          <div className="flex items-center gap-2">
            <button
              onClick={() => fetchFlag(flagUserId)}
              disabled={!flagUserId.trim()}
              className="rounded-lg bg-bg-elevated border border-border px-3 py-1.5 text-xs font-medium text-text-secondary hover:text-text-primary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Lookup
            </button>
            <button
              onClick={applyFlag}
              disabled={!flagUserId.trim() || flagBusy || (flagChoice !== "clear" && !flagReason.trim())}
              className="rounded-lg bg-action-primary px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {flagBusy ? "Applying…" : flagChoice === "clear" ? "Clear flag" : `Apply ${flagChoice}`}
            </button>
          </div>

          {flagInfo && (
            <div className="rounded-lg border border-border bg-bg-base px-3 py-2 text-[11px] text-text-secondary space-y-0.5">
              <div>
                Current: <strong className="text-text-primary uppercase">{flagInfo.currentFlag}</strong>
                {flagInfo.active && flagInfo.currentFlag !== "clear" && (
                  <span className="ml-2 inline-block rounded-full bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-rose-500">active</span>
                )}
              </div>
              {flagInfo.reason && <div>Reason: {flagInfo.reason}</div>}
              {flagInfo.setAt && <div>Set: {new Date(flagInfo.setAt).toLocaleString()}</div>}
              {flagInfo.expiresAt && <div>Expires: {new Date(flagInfo.expiresAt).toLocaleString()}</div>}
            </div>
          )}

          {flagMsg && (
            <div
              className={cn(
                "rounded-lg border px-3 py-2 text-xs",
                flagMsg.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-800"
              )}
            >
              {flagMsg.text}
            </div>
          )}
        </div>
      </div>
    </WidgetBoundary>
  );
}

export default ConductPolicies;
