"use client";
/**
 * ExecutiveAgentShortcut — page-level bridge from the Principal / Vice
 * Principal dashboards into the existing floating agent.
 *
 * Preserves what a page-level handoff must preserve (prompt §14): the page
 * source, the role, and the initial question; the agent then carries the
 * conversation (mission continuity lives in the bot conversation store, not
 * here). The shortcut only OPENS the agent with context — it performs no
 * action itself and exposes no privileged affordance.
 */

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { useFloatingAgent } from "./FloatingAgentContext";

const PRINCIPAL_QUESTIONS = [
  "What requires my executive attention today?",
  "Summarize the pending governance decisions.",
  "Which departments have unresolved compliance or SLA issues?",
];
const VP_QUESTIONS = [
  "What academic matters are pending with me?",
  "Show examination-access exceptions and approaching deadlines.",
  "Which issues should I escalate to the Principal?",
];

export function ExecutiveAgentShortcut({
  role,
  className,
}: {
  role: "principal" | "vice_principal";
  className?: string;
}) {
  const { openAgent } = useFloatingAgent();
  const [open, setOpen] = useState(false);
  const questions = role === "principal" ? PRINCIPAL_QUESTIONS : VP_QUESTIONS;
  const tool = (role === "principal" ? "get_principal_dashboard" : "get_vp_dashboard") as never;

  return (
    <div className={`flex items-center gap-1.5 flex-wrap ${className ?? ""}`}>
      <button
        onClick={() => {
          setOpen((o) => !o);
          if (!open) {
            openAgent({
              sourcePage: role === "principal" ? "/principal/home" : "/vice-principal/home",
              tool,
              initialMessage: questions[0],
            });
          }
        }}
        className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-500/10 px-3 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20 transition"
        aria-label="Ask the agent"
      >
        <Sparkles className="w-3.5 h-3.5" />
        Ask the agent
      </button>
      {open &&
        questions.slice(1).map((q) => (
          <button
            key={q}
            onClick={() =>
              openAgent({
                sourcePage: role === "principal" ? "/principal/home" : "/vice-principal/home",
                tool,
                initialMessage: q,
              })
            }
            className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] text-slate-300 hover:bg-white/10 transition"
          >
            {q}
          </button>
        ))}
    </div>
  );
}
