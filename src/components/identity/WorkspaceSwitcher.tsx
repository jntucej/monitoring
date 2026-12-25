"use client";

// Conditional workspace switcher (Phase D).
// Renders ONLY when the backend reports MULTIPLE workspaces. 0 → renders
// nothing (NO_ACCESS), 1 → renders nothing (SINGLE, direct dashboard).
// The list comes from /api/me/workspaces; the client never derives N from
// roles[] length.

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, LayoutDashboard } from "lucide-react";
import { useApiResource } from "@/hooks/useApiResource";

interface WorkspaceInstance {
  id: string;
  role: string;
  scopeType: string;
  scopeId: string | null;
  label: string;
}

interface WorkspacesResponse {
  state: "NO_ACCESS" | "SINGLE" | "MULTIPLE";
  workspaces: WorkspaceInstance[];
  active: WorkspaceInstance | null;
  defaultWorkspaceId: string | null;
}

export function WorkspaceSwitcher({ onSwitch }: { onSwitch?: (id: string) => void }) {
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [data, setData] = useState<WorkspacesResponse | null>(null);
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/me/workspaces", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { data?: WorkspacesResponse };
      const payload = json.data ?? (json as unknown as WorkspacesResponse);
      setData(payload);
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 0/1/N rule: hide entirely in both single and zero-workspace states.
  if (state === "ready" && data && data.state !== "MULTIPLE") return null;

  const current = data?.active ?? data?.workspaces?.[0] ?? null;

  const handleSwitch = async (id: string) => {
    setSwitching(true);
    try {
      const res = await fetch("/api/me/active-context", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: id }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setOpen(false);
      onSwitch?.(id);
      await load();
    } catch {
      // Keep current context; surface via error state without fake success.
      setSwitching(false);
    } finally {
      setSwitching(false);
    }
  };

  if (state === "idle") return null;

  if (state === "error") {
    return (
      <div className="hidden lg:flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs text-text-muted">
        Workspace unavailable
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={switching}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-md border border-border bg-bg-surface px-2.5 py-1.5 text-sm font-medium text-text-primary hover:bg-bg-elevated disabled:opacity-60"
      >
        <LayoutDashboard className="size-4 shrink-0 text-text-muted" />
        <span className="max-w-[180px] truncate">{current?.label ?? "Workspace"}</span>
        <ChevronDown className={`size-3.5 shrink-0 text-text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />
          <div
            role="listbox"
            aria-label="Switch workspace"
            className="absolute right-0 top-full z-50 mt-1 w-64 overflow-hidden rounded-lg border border-border bg-bg-surface shadow-xl"
          >
            <div className="border-b border-border px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
              Workspaces
            </div>
            <ul className="max-h-72 overflow-y-auto py-1">
              {data?.workspaces.map((w) => (
                <li key={w.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={w.id === current?.id}
                    onClick={() => handleSwitch(w.id)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-bg-elevated ${
                      w.id === current?.id ? "font-semibold text-text-primary" : "text-text-secondary"
                    }`}
                  >
                    <span className="truncate">{w.label}</span>
                    {w.id === current?.id && <span className="text-[11px] text-text-muted">Active</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
