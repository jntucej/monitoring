"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw, Loader2, ShieldAlert } from "lucide-react";
import { useUIStore } from "@/stores/uiStore";

export default function AdminLockdownStatePage() {
  const { addToast } = useUIStore();
  const [state, setState] = useState<{
    active: boolean;
    reason: string | null;
    activatedBy: string | null;
    activatedAt: string | null;
    scope: string | null;
    departments: string | null;
    expiresAt: string | null;
    updatedAt: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/lockdown/state");
      const body = await res.json().catch(() => null);
      const payload = body?.data ?? body;
      if (res.ok && body?.success !== false) setState(payload ?? null);
      else setState(null);
    } catch {
      addToast({ variant: "error", title: "Load failed", message: "Could not load lockdown state." });
      setState(null);
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      <PageHeader
        title="Lockdown State"
        subtitle="Current system lockdown status, activation details, and scope"
      />

      <WidgetBoundary title="Lockdown Status">
        <div className="rounded-lg border border-border bg-bg-surface p-6">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-text-muted">
              <Loader2 className="size-4 animate-spin" /> Loading…
            </div>
          ) : !state ? (
            <p className="text-sm text-text-muted">No lockdown state available.</p>
          ) : (
            <>
              <div className="flex items-center gap-3 mb-4">
                <ShieldAlert className={`size-6 ${state.active ? "text-red-600 animate-pulse" : "text-text-muted"}`} />
                <Badge variant={state.active ? "error" : "success"}>
                  {state.active ? "LOCKDOWN ACTIVE" : "Normal Operations"}
                </Badge>
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-border pb-2">
                  <span className="text-text-muted">Reason</span>
                  <span className="text-text-primary">{state.reason ?? "—"}</span>
                </div>
                <div className="flex justify-between border-b border-border pb-2">
                  <span className="text-text-muted">Scope</span>
                  <span className="text-text-primary">{state.scope ?? "—"}</span>
                </div>
                <div className="flex justify-between border-b border-border pb-2">
                  <span className="text-text-muted">Departments</span>
                  <span className="text-text-primary">{state.departments ?? "—"}</span>
                </div>
                <div className="flex justify-between border-b border-border pb-2">
                  <span className="text-text-muted">Activated By</span>
                  <span className="text-text-primary">{state.activatedBy ?? "—"}</span>
                </div>
                <div className="flex justify-between border-b border-border pb-2">
                  <span className="text-text-muted">Activated At</span>
                  <span className="text-text-primary">{state.activatedAt ?? "—"}</span>
                </div>
                <div className="flex justify-between border-b border-border pb-2">
                  <span className="text-text-muted">Expires At</span>
                  <span className="text-text-primary">{state.expiresAt ?? "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Updated At</span>
                  <span className="text-text-primary">{state.updatedAt ?? "—"}</span>
                </div>
              </div>
            </>
          )}
          <div className="mt-4 flex gap-2">
            <Button variant="ghost" onClick={load} disabled={loading}>
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
          </div>
        </div>
      </WidgetBoundary>
    </div>
  );
}
