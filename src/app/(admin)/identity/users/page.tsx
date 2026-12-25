"use client";

import { useEffect, useMemo, useState } from "react";
import { useIdentityApi } from "@/hooks/useIdentityApi";
import {
  IdentityPageHeader,
  IdentityStatusBadge,
  IdentityEmptyState,
  IdentityErrorState,
  IdentityConfirmDialog,
} from "@/components/identity/identity-primitives";
import { IdentityDataTable, type Column } from "@/components/identity/IdentityDataTable";
import type { InstitutionalUser } from "@/lib/identity/types";
import { Search, Download, UserCheck, UserX, CheckCircle2, AlertTriangle } from "lucide-react";

type UserPage = {
  items: InstitutionalUser[];
  total: number;
  page: number;
  total_pages: number;
};

export default function InstitutionalUsersPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const [limit] = useState(25);
  const [sort, setSort] = useState("name");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMessage, setBulkMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  // Deep links such as /identity/users?status=active (from the overview cards).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const s = params.get("status");
    const r = params.get("role");
    if (s) setStatus(s);
    if (r) setRole(r);
  }, []);

  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (status) p.set("status", status);
    if (role) p.set("role", role);
    p.set("page", String(page));
    p.set("limit", String(limit));
    p.set("sort", sort);
    p.set("order", order);
    return p.toString();
  }, [q, status, role, page, limit, sort, order]);

  // Filters/page changed — a selection captured against the old rows is stale.
  useEffect(() => {
    setSelected(new Set());
  }, [query]);

  const res = useIdentityApi<UserPage>(`/api/v1/identity/users?${query}`);

  const rows = res.data?.items ?? [];
  const totalPages = res.data?.total_pages ?? 1;
  const currentPage = res.data?.page ?? page;

  const columns: Column<InstitutionalUser>[] = [
    {
      key: "name",
      header: "User",
      sortable: true,
      render: (u) => (
        <a href={`/identity/users/${u.id}`} className="font-medium text-action-primary hover:underline">
          {u.fullName}
        </a>
      ),
    },
    {
      key: "institutionalId",
      header: "Institutional ID",
      render: (u) => <span className="font-mono text-xs">{u.institutionalId}</span>,
    },
    { key: "email", header: "Email", render: (u) => <span className="text-text-secondary">{u.email}</span> },
    { key: "role", header: "Role", render: (u) => <span className="text-xs uppercase">{u.role}</span> },
    { key: "department", header: "Department", render: (u) => u.department ?? "—" },
    { key: "status", header: "Status", render: (u) => <IdentityStatusBadge status={u.status} /> },
    {
      key: "lastLoginAt",
      header: "Last login",
      sortable: true,
      defaultHidden: true,
      render: (u) => (
        <span className="tabular-nums">
          {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString() : "—"}
        </span>
      ),
    },
  ];

  const toggleSelect = (key: string) => {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelected(next);
  };

  const clearSelection = () => setSelected(new Set());

  const applyBulk = async (patch: Record<string, string>) => {
    const userIds = [...selected];
    if (!userIds.length) return;
    setBulkBusy(true);
    setBulkMessage(null);
    try {
      const response = await fetch("/api/v1/identity/provisioning/bulk-update/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userIds, patch }),
      });
      const body = (await response.json().catch(() => null)) as
        | { success?: boolean; data?: { updated: number }; error?: { message: string } }
        | null;
      if (!response.ok || !body?.success) {
        throw new Error(body?.error?.message ?? `bulk update failed (${response.status})`);
      }
      setBulkMessage({ kind: "ok", text: `Updated ${body.data?.updated ?? 0} user(s) → ${patch.status ?? "patched"}` });
      clearSelection();
      res.reload();
    } catch (e) {
      setBulkMessage({ kind: "error", text: e instanceof Error ? e.message : "bulk update failed" });
    } finally {
      setBulkBusy(false);
      setConfirmDeactivate(false);
    }
  };

  return (
    <div>
      <IdentityPageHeader
        title="User Directory"
        subtitle="Search, filter, and manage institutional users"
        actions={
          selected.size > 0 ? (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-text-muted tabular-nums">{selected.size} selected</span>
              <button
                disabled={bulkBusy}
                onClick={() => void applyBulk({ status: "active" })}
                className="inline-flex items-center gap-1 rounded border border-emerald-500/30 px-2 py-1 text-emerald-400 hover:bg-emerald-500/10 disabled:opacity-40"
              >
                <UserCheck className="w-3.5 h-3.5" /> Activate
              </button>
              <button
                disabled={bulkBusy}
                onClick={() => setConfirmDeactivate(true)}
                className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-rose-400 hover:bg-rose-500/20 disabled:opacity-40"
              >
                <UserX className="w-3.5 h-3.5" /> Deactivate
              </button>
              <button onClick={clearSelection} className="rounded border border-border px-2 py-1 hover:bg-bg-elevated">
                Clear
              </button>
            </div>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, email, or institutional ID…"
            className="w-full rounded-lg border border-border bg-bg-surface py-2 pl-9 pr-3 text-sm placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-action-primary"
          />
        </div>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="suspended">Suspended</option>
          <option value="pending_approval">Pending approval</option>
          <option value="provisioned">Provisioned</option>
          <option value="deactivated">Deactivated</option>
        </select>
        <select
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm"
        >
          <option value="">All roles</option>
          <option value="student">Student</option>
          <option value="faculty">Faculty</option>
          <option value="staff">Staff</option>
          <option value="admin">Admin</option>
        </select>
        <a
          href={`/api/v1/identity/users?${query}`}
          target="_blank"
          rel="noopener noreferrer"
          download="users-export.json"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs hover:bg-bg-elevated"
        >
          <Download className="w-3.5 h-3.5" /> Export
        </a>
      </div>

      {bulkMessage && (
        <p
          className={`mb-3 flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs ${
            bulkMessage.kind === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
              : "border-rose-500/30 bg-rose-500/10 text-rose-400"
          }`}
        >
          {bulkMessage.kind === "ok" ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
          {bulkMessage.text}
        </p>
      )}

      {res.error && !res.loading ? (
        <IdentityErrorState
          message={res.error}
          onRetry={() => void res.reload()}
        />
      ) : (
        <IdentityDataTable
          columns={columns}
          rows={rows}
          rowKey={(u) => u.id}
          sortKey={sort}
          sortDir={order}
          onSort={(k, d) => {
            setSort(k);
            setOrder(d);
          }}
          selected={selected}
          onToggleSelect={toggleSelect}
          onToggleSelectAll={() => {
            setSelected(selected.size === rows.length ? new Set() : new Set(rows.map((u) => u.id)));
          }}
          loading={res.loading}
          emptyState={<IdentityEmptyState title="No users match your filters" hint="Adjust the search or filters above." />}
        />
      )}

      {res.data && totalPages > 1 && (
        <div className="mt-3 flex items-center justify-between text-xs text-text-muted">
          <span className="tabular-nums">
            Page {currentPage} of {totalPages} · {res.data.total} users
          </span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border border-border px-2 py-1 disabled:opacity-40">
              Prev
            </button>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border border-border px-2 py-1 disabled:opacity-40">
              Next
            </button>
          </div>
        </div>
      )}

      <IdentityConfirmDialog
        open={confirmDeactivate}
        title={`Deactivate ${selected.size} user(s)`}
        body="Deactivating blocks sign-in. Sessions are not revoked automatically — revoke them from the user detail page if needed."
        confirmLabel="Deactivate"
        onConfirm={() => void applyBulk({ status: "deactivated" })}
        onCancel={() => setConfirmDeactivate(false)}
      />
    </div>
  );
}
