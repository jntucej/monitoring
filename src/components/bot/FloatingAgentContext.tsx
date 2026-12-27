"use client";
/**
 * FloatingAgentContext — allows faculty pages to open the floating agent
 * with pre-filled context (page-level shortcuts).
 *
 * Pages call `openAgent({ sourcePage, operationType, classId, subjectCode, sessionId })`
 * to launch the agent with context already bound. The agent retains this
 * context across the conversation.
 */

import { createContext, useContext, useState, useCallback, ReactNode } from "react";
import type { AgentToolName } from "@/lib/agent/toolGateway";

export interface AgentOpenContext {
  sourcePage?: string;
  operationType?: string;
  classId?: string;
  subjectCode?: string;
  sessionId?: string;
  initialMessage?: string;
  /** Explicit agent tool to run with initialMessage. Required for a
   * source-backed shortcut — the chat route only injects retrieved data when a
   * tool name is present. */
  tool?: AgentToolName;
}

interface FloatingAgentContextType {
  isOpen: boolean;
  openAgent: (ctx?: AgentOpenContext) => void;
  closeAgent: () => void;
  pendingContext: AgentOpenContext | null;
}

const FloatingAgentContext = createContext<FloatingAgentContextType | null>(null);

export function FloatingAgentProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [pendingContext, setPendingContext] = useState<AgentOpenContext | null>(null);

  const openAgent = useCallback((ctx?: AgentOpenContext) => {
    setPendingContext(ctx ?? null);
    setIsOpen(true);
  }, []);

  const closeAgent = useCallback(() => {
    setIsOpen(false);
    setPendingContext(null);
  }, []);

  return (
    <FloatingAgentContext.Provider value={{ isOpen, openAgent, closeAgent, pendingContext }}>
      {children}
    </FloatingAgentContext.Provider>
  );
}

export function useFloatingAgent() {
  const ctx = useContext(FloatingAgentContext);
  if (!ctx) {
    throw new Error("useFloatingAgent must be used within FloatingAgentProvider");
  }
  return ctx;
}
