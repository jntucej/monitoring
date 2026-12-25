"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/ui/DataTable";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/EmptyState";
import { Plus } from "lucide-react";
import { AddAssignmentModal } from "@/components/identity/AddAssignmentModal";

interface Assignment {
  id: string;
  user_id: string;
  role: string;
  scope_type: string;
  scope_id: string | null;
  status: string;
  user_email: string | null;
  user_handle: string | null;
  grantor_email: string | null;
  granted_at: string | null;
  revoked_at: string | null;
}

export default function AssignmentsDirectoryPage() {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterRole, setFilterRole] = useState("ALL");
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [modalOpen, setModalOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const url = new URL("/api/sysadmin/assignments", window.location.origin);
      url.searchParams.set("limit", "100");
      if (filterRole !== "ALL") url.searchParams.set("role", filterRole);
      if (filterStatus !== "ALL") url.searchParams.set("status", filterStatus);
      const res = await fetch(url.toString(), { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setAssignments(json.assignments ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load assignments");
    } finally {
      setLoading(false);
    }
  }, [filterRole, filterStatus]);

  useEffect(() => { load(); }, [load]);

  const statusBadge = (status: string) => (
    <Badge variant={status === "active" ? "success" : status === "revoked" ? "error" : "leave"} className="text-[10px] uppercase tracking-wider">
      {status}
    </Badge>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] p-4 md:p-6">
        <PageHeader title="Assignments" subtitle="Sysadmin · user assignment directory" />
        <div className="animate-pulse h-64 rounded-lg border border-border bg-bg-surface p-4" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] p-4 md:p-6">
        <PageHeader title="Assignments" subtitle="Sysadmin · user assignment directory" />
        <EmptyState title="Unable to load assignments" description={error} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F9] p-4 md:p-6">
      <div className="mx-auto max-w-[1440px]">
        <PageHeader title="Assignments" subtitle="One identity, multiple assignments · backend-authoritative directory"
          actions={<Button onClick={() => setModalOpen(true)}><Plus className="mr-2 size-4" /> Add assignment</Button>} />

        <div className="flex flex-wrap gap-3 items-end mb-4">
          <select className="h-9 rounded-md border border-border bg-bg-surface px-2 text-sm" value={filterRole} onChange={(e) => setFilterRole(e.target.value)}>
            <option value="ALL">All roles</option>
            {["principal","vice_principal","hod","faculty","student","staff","operator","admin","sysadmin","supervisor"].map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <select className="h-9 rounded-md border border-border bg-bg-surface px-2 text-sm" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="ALL">All statuses</option>
            {["active","pending","revoked","expired","rejected"].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <DataTable
          keyExtractor={(a) => a.id}
          columns={[
            { header: "User", accessor: (a) => a.user_email ?? "—" },
            { header: "Handle / ID", accessor: (a) => a.user_handle ?? "—" },
            { header: "Role", accessor: (a) => a.role },
            { header: "Scope type", accessor: (a) => a.scope_type },
            { header: "Scope id", accessor: (a) => a.scope_id ?? "—" },
            { header: "Status", accessor: (a) => statusBadge(a.status) },
            { header: "Granted", accessor: (a) => (a.granted_at ? new Date(a.granted_at).toLocaleString() : "—") },
          ]}
          data={assignments}
        />

        {assignments.length === 0 && (
          <EmptyState title="No assignments" description="Assignments are created by sysadmin via /api/sysadmin/assignments." />
        )}
      </div>
      <AddAssignmentModal open={modalOpen} onClose={() => setModalOpen(false)} onSuccess={load} />
    </div>
  );
}
