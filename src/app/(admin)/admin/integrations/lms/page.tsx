"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RefreshCw, Play, CheckCircle2, Loader2, AlertTriangle } from "lucide-react";
import { useUIStore } from "@/stores/uiStore";

interface LmsConfig {
  configured?: boolean;
  url?: string;
  enabled?: boolean;
  [k: string]: unknown;
}

export default function AdminLmsIntegrationPage() {
  const { addToast } = useUIStore();
  const [config, setConfig] = useState<LmsConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/integrations/lms/status");
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) setConfig(body.data ?? null);
      else setConfig(null);
    } catch {
      setConfig(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
    const id = setInterval(loadStatus, 30_000);
    return () => clearInterval(id);
  }, [loadStatus]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/integrations/lms/sync", { method: "POST" });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success !== false) {
        addToast({ variant: "success", title: "LMS sync triggered", message: "Sync started." });
        loadStatus();
      } else {
        addToast({ variant: "error", title: "LMS sync failed", message: body?.error?.message ?? "Could not trigger sync." });
      }
    } catch {
      addToast({ variant: "error", title: "LMS sync failed", message: "Network error." });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      <PageHeader
        title="LMS Integration"
        subtitle="Connect and sync with your Learning Management System"
      />

      <WidgetBoundary title="LMS Status">
        <div className="rounded-lg border border-border bg-bg-surface p-4 space-y-3">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-text-muted">
              <Loader2 className="size-4 animate-spin" /> Loading LMS config…
            </div>
          ) : !config ? (
            <div className="flex items-center gap-2 text-sm text-amber-600">
              <AlertTriangle className="size-4" /> Could not reach LMS integration service.
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2">
                {config.configured ? (
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="size-3" /> Configured
                  </Badge>
                ) : (
                  <Badge variant="error">Not configured</Badge>
                )}
                {config.enabled != null && (
                  <Badge variant={config.enabled ? "success" : "error"}>
                    {config.enabled ? "Enabled" : "Disabled"}
                  </Badge>
                )}
              </div>
              {config.url && (
                <p className="text-sm text-text-muted break-all">URL: {config.url}</p>
              )}
              <div className="flex gap-2">
                <Button onClick={loadStatus} disabled={loading}>
                  <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Refresh
                </Button>
                <Button onClick={handleSync} disabled={syncing || !config.configured}>
                  {syncing ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
                  Sync attendance
                </Button>
              </div>
            </>
          )}
        </div>
      </WidgetBoundary>
    </div>
  );
}
