"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw, Loader2, ShieldCheck } from "lucide-react";
import { useUIStore } from "@/stores/uiStore";

interface RoleEntry {
  key: string;
  value: string;
  scope: string | null;
  parentRole: string | null;
  isActive: boolean | null;
  createdAt: string | null;
}

export default function AdminRolesHierarchyPage() {
  const { addToast } = useUIStore();
  const [roles, setRoles] = useState<RoleEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/roles/hierarchy");
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) setRoles(body.hierarchy ?? []);
      else setRoles([]);
    } catch {
      addToast({ variant: "error", title: "Load failed", message: "Could not load role hierarchy." });
      setRoles([]);
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      <PageHeader
        title="Roles & Hierarchy"
        subtitle="System role registry with scopes, parent roles, and activation status"
      />

      <WidgetBoundary title={`Roles (${roles.length})`}>
        <div className="rounded-lg border border-border bg-bg-surface p-4">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-text-muted">
              <Loader2 className="size-4 animate-spin" /> Loading…
            </div>
          ) : roles.length === 0 ? (
            <p className="text-sm text-text-muted">No roles registered.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left pb-2 text-text-muted">Key</th>
                    <th className="text-left pb-2 text-text-muted">Value</th>
                    <th className="text-left pb-2 text-text-muted">Scope</th>
                    <th className="text-left pb-2 text-text-muted">Parent Role</th>
                    <th className="text-left pb-2 text-text-muted">Active</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {roles.map((r) => (
                    <tr key={r.key} className="hover:bg-bg-hover">
                      <td className="py-2 text-text-primary">{r.key}</td>
                      <td className="py-2 text-text-muted">{r.value}</td>
                      <td className="py-2 text-text-muted">{r.scope ?? "—"}</td>
                      <td className="py-2 text-text-muted">{r.parentRole ?? "—"}</td>
                      <td className="py-2">
                        <Badge variant={r.isActive ? "success" : "error"}>
                          {r.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <Button variant="ghost" onClick={load} disabled={loading}>
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
          </div>
        </div>
      </WidgetBoundary>
    </div>
  );
}
