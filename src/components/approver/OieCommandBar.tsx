"use client";
import { useRouter } from "next/navigation";

/**
 * OieCommandBar — Cmd/Ctrl+K command palette for the OIE exam-desk console.
 *
 * Mirrors the DeputyWardenCommandBar free-text parser pattern with 5 commands:
 *   approve <ticket>            PATCH /api/permissions/<ticket> { action: APPROVE }
 *   reject <ticket> [reason]   PATCH /api/permissions/<ticket> { action: REJECT, comment }
 *   forward <ticket> to <role> POST /api/permissions/<ticket>/forward { targetRole, comment }
 *   day-access open|close      POST /api/exam/access { open: boolean }
 *   exceptions                 navigate to /oie/access-exceptions
 *
 * day-access is a best-effort call: /api/exam/access currently exposes GET
 * only (no POST handler), so a non-2xx response surfaces an "endpoint not
 * available" toast instead of 404ing the user.
 *
 * Keyboard: up/down to navigate, Enter to execute, Escape to close.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle,
  XCircle,
  ArrowRight,
  DoorOpen,
  ShieldAlert,
  Search,
  ChevronRight,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import { getConsoleConfig } from "@/config/consoles";
import { ConfirmDialog } from "@/components/admin/shared/ConfirmDialog";

interface CommandDef {
  id: string;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}

const COMMAND_DEFS: CommandDef[] = [
  {
    id: "approve",
    label: "Approve an exam ticket",
    hint: "approve <ticket> — Approve a pending exam ticket",
    icon: CheckCircle,
  },
  {
    id: "reject",
    label: "Reject an exam ticket",
    hint: "reject <ticket> [reason] — Reject with optional reason",
    icon: XCircle,
  },
  {
    id: "forward",
    label: "Forward a ticket to a higher role",
    hint: "forward <ticket> to <role> — Forward to a strictly-higher role",
    icon: ArrowRight,
  },
  {
    id: "day-access",
    label: "Open / close exam-day access",
    hint: "day-access open|close — Toggle the exam-day gate state",
    icon: DoorOpen,
  },
  {
    id: "exceptions",
    label: "Open access exceptions",
    hint: "exceptions — Go to the access-exceptions list",
    icon: ShieldAlert,
  },
];

type Action =
  | "APPROVE"
  | "REJECT"
  | "FORWARD"
  | "DAY_ACCESS"
  | "EXCEPTIONS"
  | "UNKNOWN";

interface ParsedCommand {
  action: Action;
  ticket: string;
  reason: string;
  targetRole: string;
  dayState: "open" | "close" | "";
}

/**
 * Parse an OIE free-text command.
 *
 *   approve <ticket>
 *   reject <ticket> [reason...]
 *   forward <ticket> to <role>
 *   day-access open|close
 *   exceptions
 */
function parseCommand(input: string): ParsedCommand {
  const tokens = input.trim().split(/\s+/);
  const first = (tokens[0] || "").toLowerCase();
  const empty: ParsedCommand = {
    action: "UNKNOWN",
    ticket: "",
    reason: "",
    targetRole: "",
    dayState: "",
  };

  if (first === "approve") {
    return { ...empty, action: "APPROVE", ticket: tokens[1] ?? "" };
  }
  if (first === "reject") {
    const rest = tokens.slice(2).join(" ");
    return { ...empty, action: "REJECT", ticket: tokens[1] ?? "", reason: rest };
  }
  if (first === "forward") {
    const ticket = tokens[1] ?? "";
    const toIdx = tokens.findIndex((t) => t.toLowerCase() === "to");
    const targetRole = toIdx > 0 ? tokens[toIdx + 1] ?? "" : "";
    return { ...empty, action: "FORWARD", ticket, targetRole };
  }
  if (first === "day-access") {
    const raw = (tokens[1] ?? "").toLowerCase();
    const dayState: ParsedCommand["dayState"] =
      raw === "open" ? "open" : raw === "close" ? "close" : "";
    return { ...empty, action: "DAY_ACCESS", dayState };
  }
  if (first === "exceptions") {
    return { ...empty, action: "EXCEPTIONS" };
  }
  return { ...empty, action: "UNKNOWN" };
}

export interface OieCommandBarProps {
  role: string;
  open: boolean;
  onClose: () => void;
}

export function OieCommandBar({ role, open, onClose }: OieCommandBarProps) {
  const addToast = useUIStore((s) => s.addToast);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  /** Command awaiting confirmation before mutating server state. */
  const [pendingCommand, setPendingCommand] = useState<ParsedCommand | null>(null);

  const available = useMemo(() => {
    const cfg = getConsoleConfig(role);
    const ids: string[] = cfg?.commands ?? [];
    if (ids.length === 0) return COMMAND_DEFS;
    return COMMAND_DEFS.filter((c) => ids.includes(c.id));
  }, [role]);

  const filtered = useMemo(() => {
    if (!query.trim()) return available;
    const q = query.toLowerCase();
    return available.filter(
      (c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q)
    );
  }, [query, available]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
      const t = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(t);
    }
  }, [open]);

  const router = useRouter();
  const executeCommand = useCallback(
    async (parsed: ParsedCommand) => {
      // ── exceptions: navigate to the access-exceptions page ──
      if (parsed.action === "EXCEPTIONS") {
        router.push("/oie/access-exceptions");
        onClose();
        return;
      }

      // ── day-access / forward / approve / reject: require confirmation ──
      if (
        parsed.action === "DAY_ACCESS" ||
        parsed.action === "FORWARD" ||
        parsed.action === "APPROVE" ||
        parsed.action === "REJECT"
      ) {
        setPendingCommand(parsed);
        return;
      }

      if (parsed.action === "UNKNOWN") {
        addToast({ variant: "error", message: "Unknown command. Type a command from the list below." });
        return;
      }
    },
    [addToast, onClose]
  );

  const executePendingCommand = useCallback(async () => {
    if (!pendingCommand) return;
    const { action, ticket, targetRole, dayState, reason } = pendingCommand;
    setBusy(true);
    try {
      if (action === "DAY_ACCESS") {
        const res = await fetch("/api/exam/access", {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({ open: dayState === "open" }),
        });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success) {
          addToast({
            variant: "success",
            message: `Exam day access ${dayState === "open" ? "opened" : "closed"}`,
          });
          setPendingCommand(null);
          onClose();
        } else {
          addToast({
            variant: "info",
            message: json?.error?.message || `Day-access ${dayState}: endpoint not available yet`,
          });
        }
      } else if (action === "FORWARD") {
        const res = await fetch(
          `/api/permissions/${encodeURIComponent(ticket)}/forward`,
          {
            method: "POST",
            headers: getAuthHeaders(),
            body: JSON.stringify({
              targetRole,
              comment: `to ${targetRole}`,
            }),
          }
        );
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success) {
          addToast({ variant: "success", message: `Forwarded ${ticket} to ${targetRole}` });
          setPendingCommand(null);
          onClose();
        } else {
          addToast({ variant: "error", message: json?.error?.message || `Failed to forward ${ticket}` });
        }
      } else if (action === "APPROVE" || action === "REJECT") {
        const body: Record<string, string> = { action };
        if (reason) body.comment = reason;
        const res = await fetch(
          `/api/permissions/${encodeURIComponent(ticket)}`,
          {
            method: "PATCH",
            headers: getAuthHeaders(),
            body: JSON.stringify(body),
          }
        );
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success) {
          addToast({
            variant: action === "REJECT" ? "info" : "success",
            message: `${action} processed for ${ticket}`,
          });
          setPendingCommand(null);
          onClose();
        } else {
          addToast({ variant: "error", message: json?.error?.message || `Failed to ${action} ${ticket}` });
        }
      }
    } catch {
      addToast({ variant: "error", message: "Network error while processing command" });
    } finally {
      setBusy(false);
    }
  }, [addToast, onClose, pendingCommand]);

  const handleSelect = useCallback((cmd: CommandDef) => {
    const prefix =
      cmd.id === "forward" ? "forward " : cmd.id === "day-access" ? "day-access " : `${cmd.id} `;
    setQuery(cmd.id === "exceptions" ? "exceptions" : prefix);
    inputRef.current?.focus();
  }, []);

  const handleEnter = useCallback(() => {
    const parsed = parseCommand(query);
    const first = query.trim().toLowerCase();
    // Bare keywords that need more tokens: keep focus so the user can finish.
    if (["approve", "reject", "forward", "day-access", "exceptions"].includes(first)) {
      if (
        first === "forward" ||
        parsed.action === "UNKNOWN" ||
        (parsed.action !== "EXCEPTIONS" && parsed.action !== "DAY_ACCESS" && !parsed.ticket) ||
        (parsed.action === "DAY_ACCESS" && parsed.dayState === "") ||
        (parsed.action === "FORWARD" && !parsed.targetRole)
      ) {
        if (first === "exceptions" && parsed.action === "EXCEPTIONS") {
          executeCommand(parsed);
          return;
        }
        inputRef.current?.focus();
        return;
      }
    }
    executeCommand(parsed);
  }, [executeCommand, query]);

  const onListKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActive((i) => Math.min(i + 1, filtered.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActive((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (!query.trim()) {
          if (filtered[active]) handleSelect(filtered[active]);
        } else {
          handleEnter();
        }
      }
    },
    [filtered, active, handleSelect, handleEnter, query]
  );

  if (!open) return null;

  const parsedPreview = query.trim() ? parseCommand(query) : null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="OIE command palette"
      >
      <div
        className="w-full max-w-md bg-bg-surface border border-border rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search input */}
        <div className="surface-card flex items-center gap-2 px-4 py-3">
          <Search className="w-4 h-4 text-text-muted shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onListKeyDown}
            placeholder={`OIE command (role: ${role})…`}
            className="flex-1 bg-transparent text-sm text-text-primary placeholder:text-text-muted outline-none min-w-0"
            aria-label="OIE command input"
          />
          <kbd className="surface-card text-xs font-mono px-1.5 py-0.5 bg-bg-elevated text-text-muted shrink-0">
            esc
          </kbd>
        </div>

        {/* Parsed-command preview */}
        {parsedPreview && parsedPreview.action !== "UNKNOWN" ? (
          <div className="surface-card px-4 py-2 bg-bg-elevated text-xs text-text-secondary">
            <span className="font-mono font-bold text-action-primary">
              {parsedPreview.action}
            </span>
            {parsedPreview.action === "FORWARD" ? (
              <>
                {parsedPreview.ticket ? (
                  <span className="ml-1.5 font-mono">{parsedPreview.ticket}</span>
                ) : (
                  <span className="ml-1.5 text-text-muted italic">[ticket required]</span>
                )}
                {parsedPreview.targetRole ? (
                  <span className="ml-1.5 text-text-muted italic">to {parsedPreview.targetRole}</span>
                ) : (
                  <span className="ml-1.5 text-text-muted italic">[role required]</span>
                )}
              </>
            ) : parsedPreview.action === "DAY_ACCESS" ? (
              parsedPreview.dayState ? (
                <span className="ml-1.5 text-text-muted italic">{parsedPreview.dayState}</span>
              ) : (
                <span className="ml-1.5 text-text-muted italic">[open|close required]</span>
              )
            ) : (
              <>
                {parsedPreview.ticket ? (
                  <span className="ml-1.5 font-mono">{parsedPreview.ticket}</span>
                ) : (
                  <span className="ml-1.5 text-text-muted italic">[ticket required]</span>
                )}
                {parsedPreview.reason ? (
                  <span className="ml-1.5 text-text-muted italic">reason: {parsedPreview.reason}</span>
                ) : null}
              </>
            )}
            {busy ? <span className="ml-2 text-text-muted">processing…</span> : null}
          </div>
        ) : null}

        {/* Command list */}
        <ul role="listbox" aria-label="OIE commands" className="max-h-64 overflow-y-auto py-1">
          {filtered.length === 0 ? (
            <li className="px-4 py-6 text-center text-xs text-text-muted">
              No matching commands
            </li>
          ) : (
            filtered.map((cmd, idx) => {
              const Icon = cmd.icon;
              const isActive = idx === active;
              return (
                <li key={cmd.id} role="option" aria-selected={isActive}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSelect(cmd)}
                    onMouseEnter={() => setActive(idx)}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors disabled:opacity-50 ${
                      isActive ? "bg-action-primary/10" : "hover:bg-bg-elevated"
                    }`}
                  >
                    <span
                      className={`size-6 rounded-lg flex items-center justify-center shrink-0 ${
                        isActive
                          ? "bg-action-primary/20 text-action-primary"
                          : "bg-bg-elevated text-text-secondary"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-sm font-semibold ${
                          isActive ? "text-action-primary" : "text-text-primary"
                        }`}
                      >
                        {cmd.label}
                      </p>
                      <p className="text-xs text-text-muted truncate font-mono">
                        {cmd.hint}
                      </p>
                    </div>
                    {isActive ? (
                      <ChevronRight className="w-4 h-4 text-action-primary shrink-0" />
                    ) : null}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>

    {/* Confirm before mutating server state (approve / reject / forward / day-access). */}
    {pendingCommand && (
      <ConfirmDialog
        open
        onClose={() => setPendingCommand(null)}
        title={`Confirm ${pendingCommand.action === "DAY_ACCESS" ? "day access" : pendingCommand.action.toLowerCase()}?`}
        body={`Confirm ${
          pendingCommand.action === "DAY_ACCESS"
            ? `exam day ${pendingCommand.dayState}`
            : `${pendingCommand.action.toLowerCase()} ticket ${pendingCommand.ticket}`
        }. This mutates permission state.`}
        confirmText={
          pendingCommand.action === "DAY_ACCESS"
            ? `Day access ${pendingCommand.dayState === "open" ? "open" : "close"}`
            : pendingCommand.action === "REJECT"
              ? "Reject ticket"
              : pendingCommand.action === "APPROVE"
                ? "Approve ticket"
                : "Forward ticket"
        }
        onConfirm={() => void executePendingCommand()}
      />
    )}
  </>
  );
}

export default OieCommandBar;
