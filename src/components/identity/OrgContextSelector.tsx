"use client";

// Organizational context selector (Phase G).
// Lets a Principal/Vice-Principal narrow their dashboard view to a specific
// campus/department scope. Derived entirely from backend eligibility
// (/api/me/workspaces); the list is never client-derived.

import { useCallback, useEffect, useState } from "react";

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
  onScopeChange?: (scopeId: string | null) => void;
  className?: string;
}

export function OrgContextSelector({ onScopeChange, className }: Props) {
  const [data, setData] = useState<WorkspacesResponse | null>(null);
  const [active, setActive] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/me/workspaces", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      const payload = (json.data ?? json) as WorkspacesResponse;
      setData(payload);
      setActive(payload.active?.id ?? null);
    } catch {
      /* honest empty state — no fabricated data */
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleChange = async (id: string) => {
    setActive(id);
    try {
      await fetch("/api/me/active-context", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: id }),
      });
      const ws = data?.workspaces.find((w) => w.id === id);
      onScopeChange?.(ws?.scopeId ?? null);
    } catch {
      /* no-op; keep current */
    }
  };

  // Only render when there's more than one scope to choose.
  if (!data || data.workspaces.length <= 1) return null;

  return (
    <div className={className ?? "flex items-center gap-2"}>
      <label htmlFor="org-context" className="text-xs font-medium text-text-muted">Scope</label>
      <select
        id="org-context"
        value={active ?? ""}
        onChange={(e) => handleChange(e.target.value)}
        className="h-8 rounded-md border border-border bg-bg-surface px-2 text-xs text-text-primary"
      >
        {data.workspaces.map((w) => (
          <option key={w.id} value={w.id}>{w.label}</option>
        ))}
      </select>
    </div>
  );
}
EOF
npx tsc --noEmit 2>&1 | tail -5