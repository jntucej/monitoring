"use client";

// ProfileSwitcher — header context switcher for any user with any role.
//
// Unlike WorkspaceSwitcher (which hid itself for 0/1 workspaces), this renders
// for every authenticated user with at least one eligible assignment and shows
// the user's current profile. Only multiple workspaces enable the dropdown;
// single-workspace users see their current profile read-only (no switch needed),
// and users with zero eligible assignments see nothing.
//
// The list comes from /api/me/workspaces (backend-derived); the client never
// derives the count from roles[].

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, UserRound } from "lucide-react";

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
}

interface Props {
  onSwitch?: (id: string) => void;
}

export function ProfileSwitcher({ onSwitch }: Props) {
  const [data, setData] = useState<WorkspacesResponse | null>(null);
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/me/workspaces", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { data?: WorkspacesResponse } | WorkspacesResponse;
      setData((json as any).data ?? json);
    } catch {
      /* honest empty state */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!data) return null;

  if (data.state === "NO_ACCESS") return null;

  const current = data.active ?? data.workspaces[0] ?? null;
  const multiple = data.workspaces.length > 1;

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
      /* no-op; keep current context */
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={!multiple || switching}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-md border border-border bg-bg-surface px-2.5 py-1.5 text-sm font-medium text-text-primary hover:bg-bg-elevated disabled:opacity-70 disabled:cursor-default"
      >
        <UserRound className="size-4 shrink-0 text-text-muted" />
        <span className="max-w-[180px] truncate">{current?.label ?? "Profile"}</span>
        {multiple && (
          <ChevronDown className={`size-3.5 shrink-0 text-text-muted transition-transform ${open ? "rotate-180" : ""}`} />
        )}
      </button>

      {open && multiple && (
        <>
          <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />
          <div
            role="listbox"
            aria-label="Switch profile"
            className="absolute right-0 top-full z-50 mt-1 w-64 overflow-hidden rounded-lg border border-border bg-bg-surface shadow-xl"
          >
            <div className="border-b border-border px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
              Profiles
            </div>
            <ul className="max-h-72 overflow-y-auto py-1">
              {data.workspaces.map((w) => (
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
