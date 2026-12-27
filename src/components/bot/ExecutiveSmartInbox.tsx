"use client";
/**
 * ExecutiveSmartInbox — smart action inbox for the Principal / Vice Principal
 * floating agent.
 *
 * Data comes from the shared /api/executive/ai/inbox BFF, which is resolved
 * server-side per role: the Principal sees the principal queue, the VP sees
 * the VP queue. The two roles share this component but NEVER share a task
 * set. A task row is a retrieval/summary affordance only — the "decision"
 * link points at the real guarded endpoint (executed by the user's own
 * authenticated call, with its own CSRF/step-up/quorum checks). Nothing
 * here is an execution surface.
 */

import { useCallback, useEffect, useState } from "react";
import { Bell, Clock, AlertTriangle, ArrowUpRight, RefreshCw, Loader2, Inbox } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useAuthStore } from "@/stores/authStore";
import { useFloatingAgent } from "./FloatingAgentContext";

interface InboxItem {
  id: string;
  kind: "approval" | "escalation" | "emergency" | "sla" | "deadline" | "governance";
  title: string;
  detail: string;
  priority: "high" | "medium" | "low";
  source: string;
  slaDeadline: string | null;
  actionEndpoint: string | null;
  missionKey: string;
}

const KIND_LABEL: Record<InboxItem["kind"], string> = {
  approval: "Approval",
  escalation: "Escalation",
  emergency: "Emergency",
  sla: "SLA",
  deadline: "Deadline",
  governance: "Governance",
};

const PRIORITY_STYLE: Record<InboxItem["priority"], string> = {
  high: "border-rose-400/50 bg-rose-500/10 text-rose-200",
  medium: "border-amber-400/50 bg-amber-500/10 text-amber-200",
  low: "border-slate-400/40 bg-slate-500/10 text-slate-300",
};

export function ExecutiveSmartInbox({
  className,
  onActionSelect,
}: {
  className?: string;
  onActionSelect?: () => void;
}) {
  const { request } = useApi();
  const authRole = useAuthStore((s) => s.role);
  const { openAgent } = useFloatingAgent();
  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await request<{ role: string; items: InboxItem[]; count: number }>(
      "/api/executive/ai/inbox",
    );
    if (res.success && res.data) {
      setItems(res.data.items);
    } else {
      setError("Inbox unavailable — try again.");
    }
    setLoading(false);
  }, [request]);

  useEffect(() => {
    load();
  }, [load]);

  const isVp = authRole === "vice_principal";
  const dashboardTool = isVp ? "get_vp_dashboard" : "get_principal_dashboard";

  const askAgent = (item: InboxItem) => {
    openAgent({
      sourcePage: "executive-inbox",
      operationType: item.kind,
      tool: dashboardTool as never,
      initialMessage: `Explain this pending item and what decision it needs: ${item.title}`,
    });
    onActionSelect?.();
  };

  if (loading && items.length === 0) {
    return (
      <div className={className}>
        <div className="flex items-center gap-2 text-slate-400 text-sm py-6 justify-center">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading your action inbox…
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-2 ${className ?? ""}`}>
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-slate-400">
          <Inbox className="w-3.5 h-3.5" />
          {isVp ? "VP Action Inbox" : "Principal Action Inbox"}
        </div>
        <button
          onClick={() => void load()}
          aria-label="Refresh inbox"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-white/5 transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {error && <div className="text-xs text-amber-300/90 px-1">{error}</div>}

      {items.length === 0 && !loading ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <Bell className="w-6 h-6 text-slate-500" />
          <p className="text-sm text-slate-400">No pending items for your role right now.</p>
          <button
            onClick={() =>
              openAgent({
                sourcePage: "executive-inbox",
                tool: dashboardTool as never,
                initialMessage: "What requires my attention today?",
              })
            }
            className="text-xs text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
          >
            Ask the agent instead
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5 max-h-80 overflow-y-auto pr-1">
          {items.map((item) => (
            <div
              key={item.missionKey}
              className={`rounded-xl border p-2.5 ${PRIORITY_STYLE[item.priority]}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-mono uppercase tracking-wider opacity-70">
                      {KIND_LABEL[item.kind]}
                    </span>
                    {item.slaDeadline && (
                      <span className="inline-flex items-center gap-1 text-[10px]">
                        <Clock className="w-3 h-3" />
                        {new Date(item.slaDeadline).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-100 mt-0.5 break-words">{item.title}</p>
                  <p className="text-[11px] text-slate-400 truncate">{item.detail} · {item.source}</p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  {item.priority === "high" && <AlertTriangle className="w-3.5 h-3.5 text-rose-300/80" />}
                  <button
                    onClick={() => askAgent(item)}
                    className="text-[10px] inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
                  >
                    Ask agent <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
              {(() => {
                const ep = item.actionEndpoint;
                if (!ep) return null;
                const isApi = ep.startsWith("/api/");
                // /api endpoints are the internal decision surface — shown as a
                // read-only label (the decision runs on the role's console with
                // its own CSRF/step-up/quorum checks). Page paths become links.
                return isApi ? (
                  <span
                    className="mt-1.5 block text-[10px] font-mono text-slate-500 truncate"
                    title={ep}
                  >
                    decides via {ep}
                  </span>
                ) : (
                  <a
                    href={ep}
                    target="_blank"
                    className="mt-1.5 block text-[10px] font-mono text-slate-500 hover:text-slate-300 truncate"
                    title={ep}
                  >
                    decides via {ep}
                  </a>
                );
              })()}
            </div>
          ))}
        </div>
      )}
      <p className="px-1 text-[10px] text-slate-500">
        Tasks shown are role-scoped retrievals. Decisions execute only through the linked,
        guarded endpoints with your own confirmation — a card here is not an approval.
      </p>
    </div>
  );
}

export default ExecutiveSmartInbox;
