"use client";

// Assignment profile (Phase E).
// Backend-authoritative: revoke via PATCH/DELETE /api/sysadmin/assignments/[id].

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/EmptyState";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";

interface Assignment {
  id: string;
  user_id: string;
  role: string;
  scope_type: string;
  scope_id: string | null;
  status: string;
  valid_from: string | null;
  valid_until: string | null;
  granted_by: string | null;
  granted_at: string | null;
  revoked_by: string | null;
  revoked_at: string | null;
  revoke_reason: string | null;
  user_email: string | null;
  user_handle: string | null;
  grantor_email: string | null;
}

export default function AssignmentProfilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/sysadmin/assignments?id=${id}`, { cache: "no-store" });
      // The list endpoint returns assignments; we need one by id, so we filter client-side.
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const found = (json.assignments ?? []).find((a: Assignment) => a.id === id);
      if (!found) throw new Error("Assignment not found");
      setAssignment(found);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load assignment");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const revoke = async (hard = false) => {
    setRevoking(true);
    try {
      const res = await fetch(`/api/sysadmin/assignments/${id}`, {
        method: hard ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revokeReason: "Revoked by sysadmin" }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      router.refresh();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Revoke failed");
    } finally {
      setRevoking(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] p-4 md:p-6">
        <PageHeader title="Assignment" subtitle="Sysadmin · profile" />
        <div className="animate-pulse h-64 rounded-lg border border-border bg-bg-surface p-4" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] p-4 md:p-6">
        <PageHeader title="Assignment" subtitle="Sysadmin · profile" />
        <EmptyState title="Unable to load assignment" description={error} />
      </div>
    );
  }

  if (!assignment) {
    return <EmptyState title="Assignment not found" description="This assignment may have been removed." />;
  }

  return (
    <div className="min-h-screen bg-[#F6F7F9] p-4 md:p-6">
      <div className="mx-auto max-w-[1200px]">
        <PageHeader title="Assignment profile" subtitle={assignment.user_email ?? assignment.user_id} />

        <div className="rounded-lg border border-border bg-bg-surface p-4 space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Role</div>
              <div className="text-sm text-text-secondary">{assignment.role}</div>
            </div>
            <Badge variant={assignment.status === "active" ? "default" : assignment.status === "revoked" ? "destructive" : "secondary"} className="text-[10px] uppercase tracking-wider">
              {assignment.status}
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
            <div><span className="text-text-muted">Scope type:</span> {assignment.scope_type}</div>
            <div><span className="text-text-muted">Scope id:</span> {assignment.scope_id ?? "—"}</div>
            <div><span className="text-text-muted">Valid from:</span> {assignment.valid_from ?? "—"}</div>
            <div><span className="text-text-muted">Valid until:</span> {assignment.valid_until ?? "—"}</div>
            <div><span className="text-text-muted">Granted:</span> {assignment.granted_at ?? "—"}</div>
            <div><span className="text-text-muted">Grantor:</span> {assignment.grantor_email ?? "—"}</div>
            <div><span className="text-text-muted">Revoked at:</span> {assignment.revoked_at ?? "—"}</div>
            <div><span className="text-text-muted">Revoked by:</span> {assignment.revoked_by ?? "—"}</div>
            <div><span className="text-text-muted">Reason:</span> {assignment.revoke_reason ?? "—"}</div>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <Button variant="destructive" disabled={revoking || assignment.status === "revoked"} onClick={() => revoke(false)}>
            Revoke assignment
          </Button>
          <Button variant="secondary" disabled={revoking} onClick={() => revoke(true)}>
            <Trash2 className="mr-2 size-4" /> Hard revoke
          </Button>
        </div>
      </div>
    </div>
  );
}
