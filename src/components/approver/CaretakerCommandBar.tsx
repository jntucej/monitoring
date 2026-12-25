"use client";

/**
 * CaretakerCommandBar — Cmd/Ctrl+K command palette for the caretaker console.
 *
 * Parses free-text commands:
 *   assign <ticket> to <staff>   PATCH /api/permissions/<ticket> { action: "FORWARD", comment: "to <staff>" }
 *   resolve <ticket> [note]      PATCH /api/permissions/<ticket> { action: "APPROVE", comment: note }
 *   escalate <ticket>            PATCH /api/permissions/<ticket> { action: "ESCALATE" }
 *   view-assets                  router.push("/caretaker/maintenance")
 *
 * All ticket actions flow through the same /api/permissions/[ticket] PATCH
 * that the permission command bar uses — there is no /api/hostel-tickets/[id]
 * PATCH route. When the input is empty the available commands are listed as
 * hints. Keyboard: up/down to navigate, Enter to execute, Escape to close.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  UserCheck,
  CheckCircle,
  AlertTriangle,
  Package,
  Search,
  ChevronRight,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import { ConfirmDialog } from "@/components/admin/shared/ConfirmDialog";
import { getConsoleConfig } from "@/config/consoles";

interface CommandDef {
  id: string;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}

/** All available caretaker command definitions. */
const COMMAND_DEFS: CommandDef[] = [
  {
    id: "assign",
    label: "Assign a ticket to staff",
    hint: "assign <ticket> to <staff> — Forward a ticket to a staff member",
    icon: UserCheck,
  },
  {
    id: "resolve",
    label: "Resolve a ticket",
    hint: "resolve <ticket> [note] — Approve/resolve a pending ticket",
    icon: CheckCircle,
  },
  {
    id: "escalate",
    label: "Escalate to next stage",
    hint: "escalate <ticket> — Escalate a ticket to a higher stage",
    icon: AlertTriangle,
  },
  {
    id: "view-assets",
    label: "View asset register",
    hint: "view-assets — Open the asset register",
    icon: Package,
  },
];

interface ParsedCommand {
  action: "FORWARD" | "APPROVE" | "ESCALATE" | "VIEW_ASSETS" | "UNKNOWN";
  ticket: string;
  comment: string;
}

/**
 * Parse free-text caretaker commands.
 *
 *   assign <ticket> to <staff>  → FORWARD with comment "to <staff>"
 *   resolve <ticket> [note]     → APPROVE with comment <note>
 *   escalate <ticket>           → ESCALATE
 *   view-assets                 → navigate to the asset register
 */
function parseCommand(input: string): ParsedCommand {
  const tokens = input.trim().split(/\s+/);
  const first = (tokens[0] || "").toLowerCase();

  if (first === "view-assets" || first === "assets") {
    return { action: "VIEW_ASSETS", ticket: "", comment: "" };
  }
  if (first === "assign" || first === "forward") {
    const ticket = tokens[1] ?? "";
    const rest = tokens.slice(2).join(" ").trim();
    const target = rest.replace(/^to\s+/i, "").trim();
    return {
      action: "FORWARD",
      ticket,
      comment: target ? `to ${target}` : rest,
    };
  }
  if (first === "resolve") {
    const ticket = tokens[1] ?? "";
    const note = tokens.slice(2).join(" ").trim();
    return { action: "APPROVE", ticket, comment: note };
  }
  if (first === "escalate") {
    return { action: "ESCALATE", ticket: tokens[1] ?? "", comment: "" };
  }
  return { action: "UNKNOWN", ticket: input.trim(), comment: "" };
}

export interface CaretakerCommandBarProps {
  role: string;
  open: boolean;
  onClose: () => void;
}

export function CaretakerCommandBar({ role, open, onClose }: CaretakerCommandBarProps) {
  const router = useRouter();
  const addToast = useUIStore((s) => s.addToast);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [pendingCommand, setPendingCommand] = useState<ParsedCommand | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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
      (c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q),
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

  const executeCommand = useCallback(
    async (parsed: ParsedCommand) => {
      if (parsed.action === "VIEW_ASSETS") {
        // 1.11 — no asset register exists yet; route to the complaints queue,
        // the closest real maintenance surface.
        router.push("/caretaker");
        addToast({ variant: "info", message: "Opening complaint queue" });
        onClose();
        return;
      }

      if (parsed.action === "UNKNOWN" || !parsed.ticket) {
        addToast({
          variant: "error",
          message: "Usage: <action> <ticket> [note]",
        });
        return;
      }

      const body: Record<string, string> = { action: parsed.action };
      if (parsed.comment) body.comment = parsed.comment;

      setBusy(true);
      try {
        const res = await fetch(`/api/permissions/${encodeURIComponent(parsed.ticket)}`, {
          method: "PATCH",
          headers: getAuthHeaders(),
          body: JSON.stringify(body),
        });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success) {
          addToast({
            variant: "success",
            message: `${parsed.action} processed for ${parsed.ticket}`,
          });
          onClose();
        } else {
          addToast({
            variant: "error",
            message: json?.error?.message || `Failed to ${parsed.action} ${parsed.ticket}`,
          });
        }
      } catch {
        addToast({ variant: "error", message: "Network error while processing command" });
      } finally {
        setBusy(false);
      }
    },
    [addToast, onClose, router],
  );

  const executePendingCommand = useCallback(() => {
    if (!pendingCommand) return;
    void executeCommand(pendingCommand);
    setPendingCommand(null);
  }, [pendingCommand, executeCommand]);

  const handleSelect = useCallback(
    (cmd: CommandDef) => {
      if (cmd.id === "view-assets") {
        executeCommand({ action: "VIEW_ASSETS", ticket: "", comment: "" });
      } else {
        setQuery(`${cmd.id} `);
        inputRef.current?.focus();
      }
    },
    [executeCommand],
  );

  const handleEnter = useCallback(() => {
    const parsed = parseCommand(query);
    const first = query.trim().toLowerCase();
    // Bare keyword: keep focus so the user can type the ticket number.
    if (["assign", "forward", "resolve", "escalate"].includes(first)) {
      inputRef.current?.focus();
      return;
    }
    if (parsed.action === "UNKNOWN" || parsed.action === "VIEW_ASSETS") {
      executeCommand(parsed);
      return;
    }
    setPendingCommand(parsed);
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
    [filtered, active, handleSelect, handleEnter, query],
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
      aria-label="Caretaker command palette"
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
            placeholder={`Caretaker command (role: ${role})…`}
            className="flex-1 bg-transparent text-sm text-text-primary placeholder:text-text-muted outline-none min-w-0"
            aria-label="Caretaker command input"
          />
          <kbd className="surface-card text-xs font-mono px-1.5 py-0.5 bg-bg-elevated text-text-muted shrink-0">
            esc
          </kbd>
        </div>

        {/* Always-visible quick command chips */}
        <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 border-b border-border bg-bg-elevated/50">
          <span className="text-[11px] font-medium text-text-muted mr-1">Commands:</span>
          {COMMAND_DEFS.map((cmd) => (
            <button
              key={cmd.id}
              type="button"
              onClick={() => {
                setQuery(cmd.id === "view-assets" ? "view-assets" : `${cmd.id} `);
                inputRef.current?.focus();
              }}
              className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-bg-surface border border-border text-text-secondary hover:text-text-primary hover:border-action-primary/50 transition-colors"
            >
              {cmd.id}
            </button>
          ))}
        </div>

        {/* Parsed-command preview */}
        {parsedPreview && parsedPreview.action !== "UNKNOWN" && parsedPreview.action !== "VIEW_ASSETS" ? (
          <div className="surface-card px-4 py-2 bg-bg-elevated text-xs text-text-secondary">
            <span className="font-mono font-bold text-action-primary">
              {parsedPreview.action}
            </span>
            {parsedPreview.ticket ? (
              <span className="ml-1.5 font-mono">{parsedPreview.ticket}</span>
            ) : (
              <span className="ml-1.5 text-text-muted italic">[ticket required]</span>
            )}
            {parsedPreview.comment ? (
              <span className="ml-1.5 text-text-muted italic">note: {parsedPreview.comment}</span>
            ) : null}
            {busy ? <span className="ml-2 text-text-muted">processing…</span> : null}
          </div>
        ) : null}

        {/* Command list */}
        <ul role="listbox" aria-label="Caretaker commands" className="max-h-56 overflow-y-auto py-1">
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

    {pendingCommand && (
      <ConfirmDialog
        open
        onClose={() => setPendingCommand(null)}
        title={`Confirm ${pendingCommand.action.toLowerCase()}`}
        body={`Confirm ${pendingCommand.action.toLowerCase()} for ticket ${pendingCommand.ticket}. This mutates permission state.`}
        confirmText="Confirm action"
        onConfirm={executePendingCommand}
      />
    )}
    </>
  );
}

export default CaretakerCommandBar;
