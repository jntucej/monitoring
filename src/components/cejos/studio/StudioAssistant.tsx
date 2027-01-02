// src/components/cejos/studio/StudioAssistant.tsx
// ─────────────────────────────────────────────────────────────────────────────
// Workstream B — reusable, read-only, evidence-grounded Studio assistant.
//
// Every workspace mounts <StudioAssistant workspace="…" selectedEntity="…" />.
// It asks the server-side context engine (POST /api/sysadmin/studio-context),
// which assembles authorized + fresh sources, and renders the grounded answer
// with its citations, the per-source evidence table, and an explicit list of
// unavailable / stale / inferred items.
//
// Read-only: it never mutates, never executes tools. When no LLM key is
// configured the server returns the deterministic fallback and labels it.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useState } from "react";
import { MessageSquare, Send, Loader2, X } from "lucide-react";
import { useStudioContext } from "./hooks/useStudioContext";

export function StudioAssistant(props: {
  workspace: string;
  selectedEntity?: string | null;
  /** Compact floating button that expands to a panel. */
  compact?: boolean;
}) {
  const { workspace, selectedEntity, compact = true } = props;
  const { status, result, error, ask } = useStudioContext();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");

  const submit = async () => {
    const q = question.trim();
    if (!q || status === "loading") return;
    setQuestion("");
    await ask({ workspace, question: q, selectedEntity });
  };

  if (compact && !open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Ask the Studio assistant"
        aria-label="Open Studio assistant"
        className="absolute bottom-2 left-2 z-10 rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500 shadow-sm transition-colors hover:text-teal-700 sm:bottom-4 sm:left-4"
      >
        <MessageSquare className="size-4" />
      </button>
    );
  }

  return (
    <div className="absolute bottom-2 left-2 right-2 z-20 flex max-h-[60%] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-[0_18px_44px_-24px_rgba(15,23,42,0.45)] backdrop-blur sm:bottom-4 sm:left-4 sm:right-auto sm:w-96">
      <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-full bg-teal-50 text-teal-700 ring-1 ring-teal-100">
            <MessageSquare className="size-3" />
          </span>
          <span className="text-xs font-semibold text-slate-900">Studio assistant</span>
          {result && (
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-slate-500">
              {result.mode}
            </span>
          )}
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close assistant" className="text-slate-400 hover:text-slate-700">
          <X className="size-3.5" />
        </button>
      </div>

      <div className="studio-scroll min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
        {status === "idle" && !result && (
          <p className="rounded-xl bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600">
            Ask about this {workspace.replace("-", " ")}. Answers are grounded in authorized,
            live system evidence — with sources, freshness and limits stated.
          </p>
        )}

        {result && (
          <div className="space-y-2.5">
            {result.note && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] leading-relaxed text-amber-900">
                {result.note}
              </p>
            )}
            <p className="whitespace-pre-line rounded-xl bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-700">
              {result.answer}
            </p>

            {/* Evidence + provenance (Workstream D) */}
            <div className="rounded-xl border border-slate-200 p-2.5">
              <p className="mb-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate-400">
                Evidence &amp; sources
              </p>
              <ul className="space-y-1">
                {result.context.sources.map((s) => (
                  <li key={s.source} className="flex items-start gap-1.5 text-[10px] text-slate-600">
                    <span
                      className={`mt-0.5 size-1.5 shrink-0 rounded-full ${
                        s.missing ? "bg-rose-400" : s.status === "verified" ? "bg-emerald-500" : s.freshness === "stale" ? "bg-amber-400" : "bg-sky-500"
                      }`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{s.source}</span>
                      {s.missing ? (
                        <span className="text-rose-500"> — unavailable</span>
                      ) : (
                        <span className="text-slate-400">
                          {" · "}
                          {s.status}
                          {s.freshness === "stale" ? " · stale" : ""}
                          {s.count != null ? ` · ${s.count} record${s.count === 1 ? "" : "s"}` : ""}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {result.context.unavailable.length > 0 && (
                <p className="mt-1.5 text-[9px] text-rose-500">
                  Not shown / not invented: {result.context.unavailable.join(", ")}
                </p>
              )}
            </div>
          </div>
        )}

        {error && (
          <p className="rounded-xl bg-rose-50 p-2.5 text-[11px] text-rose-700">
            Assistant unavailable: {error.message}
          </p>
        )}

        {status === "loading" && (
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-500">
            <Loader2 className="size-3 animate-spin" />
            Assembling authorized context…
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-slate-100 p-2.5">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder={`Ask about the ${workspace.replace("-", " ")}…`}
          aria-label="Ask the Studio assistant"
          className="flex-1 bg-transparent text-xs text-slate-700 outline-none placeholder:text-slate-400"
        />
        <button
          type="button"
          onClick={() => void submit()}
          disabled={!question.trim() || status === "loading"}
          aria-label="Send question"
          className="rounded-lg bg-slate-900 p-1.5 text-white transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {status === "loading" ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
        </button>
      </div>
    </div>
  );
}
