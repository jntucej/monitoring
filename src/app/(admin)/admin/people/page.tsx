"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw, Loader2, Users } from "lucide-react";
import { useUIStore } from "@/stores/uiStore";

interface Person {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  departmentId: string | null;
  createdAt: string | null;
  lastSignInAt: string | null;
}

export default function AdminPeoplePage() {
  const { addToast } = useUIStore();
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/people");
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) setPeople(body.people ?? []);
      else setPeople([]);
    } catch {
      addToast({ variant: "error", title: "Load failed", message: "Could not load people roster." });
      setPeople([]);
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
        title="People"
        subtitle="Roster of all system users with roles, departments, and status"
      />

      <WidgetBoundary title={`People (${people.length})`}>
        <div className="rounded-lg border border-border bg-bg-surface p-4">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-text-muted">
              <Loader2 className="size-4 animate-spin" /> Loading…
            </div>
          ) : people.length === 0 ? (
            <p className="text-sm text-text-muted">No people found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left pb-2 text-text-muted">Name</th>
                    <th className="text-left pb-2 text-text-muted">Email</th>
                    <th className="text-left pb-2 text-text-muted">Role</th>
                    <th className="text-left pb-2 text-text-muted">Status</th>
                    <th className="text-left pb-2 text-text-muted">Department</th>
                    <th className="text-left pb-2 text-text-muted">Last Sign In</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {people.map((p) => (
                    <tr key={p.id} className="hover:bg-bg-hover">
                      <td className="py-2 text-text-primary">{p.name}</td>
                      <td className="py-2 text-text-muted">{p.email}</td>
                      <td className="py-2">
                        <Badge variant="error">{p.role}</Badge>
                      </td>
                      <td className="py-2">
                        <Badge variant={p.status === "active" ? "success" : "error"}>
                          {p.status}
                        </Badge>
                      </td>
                      <td className="py-2 text-text-muted">{p.departmentId ?? "—"}</td>
                      <td className="py-2 text-text-muted">{p.lastSignInAt ?? "—"}</td>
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
