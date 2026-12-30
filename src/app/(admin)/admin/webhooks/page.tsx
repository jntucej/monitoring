"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, RefreshCw, Loader2, Webhook } from "lucide-react";
import { useUIStore } from "@/stores/uiStore";

interface Webhook {
  id: string;
  name: string;
  url: string;
  event: string;
  secret: string | null;
  enabled: boolean;
  last_status: string | null;
  last_at: string | null;
}

export default function AdminWebhooksPage() {
  const { addToast } = useUIStore();
  const [webhooks, setWebhooks] = useState<Webhook[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", url: "", event: "*" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/webhooks");
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) setWebhooks(body.data ?? []);
      else setWebhooks([]);
    } catch {
      setWebhooks([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async () => {
    if (!form.name.trim() || !form.url.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/admin/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const body = await res.json().catch(() => null);
      if (res.ok) {
        addToast({ variant: "success", title: "Webhook created", message: "" });
        setForm({ name: "", url: "", event: "*" });
        load();
      } else {
        addToast({ variant: "error", title: "Create failed", message: body?.error?.message ?? "Could not create webhook." });
      }
    } catch {
      addToast({ variant: "error", title: "Create failed", message: "Network error." });
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/webhooks?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        addToast({ variant: "success", title: "Webhook deleted", message: "" });
        load();
      } else {
        addToast({ variant: "error", title: "Delete failed", message: "" });
      }
    } catch {
      addToast({ variant: "error", title: "Delete failed", message: "Network error." });
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      <PageHeader
        title="Webhooks"
        subtitle="Outbound webhook endpoints for events and integrations"
      />

      <WidgetBoundary title="Create Webhook">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Name"
            className="rounded-lg border border-border bg-bg-elevated p-2 text-sm"
          />
          <input
            value={form.url}
            onChange={(e) => setForm({ ...form, url: e.target.value })}
            placeholder="https://..."
            className="rounded-lg border border-border bg-bg-elevated p-2 text-sm md:col-span-2"
          />
          <input
            value={form.event}
            onChange={(e) => setForm({ ...form, event: e.target.value })}
            placeholder="Event (e.g. *)"
            className="rounded-lg border border-border bg-bg-elevated p-2 text-sm"
          />
          <Button onClick={handleCreate} disabled={creating || !form.name.trim() || !form.url.trim()}>
            {creating ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Create
          </Button>
        </div>
      </WidgetBoundary>

      <WidgetBoundary title={`Webhooks (${webhooks.length})`}>
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-text-muted">
            <Loader2 className="size-4 animate-spin" /> Loading…
          </div>
        ) : webhooks.length === 0 ? (
          <p className="text-sm text-text-muted">No webhooks configured.</p>
        ) : (
          <div className="space-y-2">
            {webhooks.map((w) => (
              <div key={w.id} className="flex items-center gap-3 rounded-lg border border-border bg-bg-elevated p-3 text-sm">
                <Webhook className="size-4 text-text-muted shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-text-primary truncate">{w.name}</p>
                  <p className="text-xs text-text-muted truncate">{w.url} · event: {w.event}</p>
                </div>
                <Badge variant={w.enabled ? "success" : "error"}>{w.enabled ? "Enabled" : "Disabled"}</Badge>
                {w.last_status && (
                  <Badge variant="error">last: {w.last_status}</Badge>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDelete(w.id)}
                  aria-label="Delete webhook"
                >
                  <Trash2 className="size-4 text-red-600" />
                </Button>
              </div>
            ))}
          </div>
        )}
        <div className="mt-3">
          <Button variant="ghost" onClick={load} disabled={loading}>
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      </WidgetBoundary>
    </div>
  );
}
