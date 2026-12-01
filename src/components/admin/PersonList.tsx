"use client";
import React, { useEffect, useState } from "react";
import { useAuthStore } from "@/stores/authStore";

type Overview = {
  total?: number;
  active?: number;
  suspended?: number;
  byRole?: Record<string, number>;
  byState?: Record<string, number>;
  rows?: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    state?: string;
    two_factor_enabled?: boolean;
    created_at?: string;
  }>;
};

export default function PersonList() {
  const token = useAuthStore((s) => s.token);
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/people/overview", {
      headers: { Authorization: "Bearer " + (token || "") },
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))))
      .then((j) => setData((j?.data ?? j) as Overview))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) return <div className="p-4 text-sm text-text-muted">Loading roster…</div>;
  if (error) return <div className="p-4 text-sm text-danger">{error}</div>;

  const rows = data?.rows ?? [];
  const byRole = data?.byRole ?? {};
  const inactive = (s?: string) => s && s.toUpperCase() !== "ACTIVE";

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Person Roster</h2>
        <span className="text-xs text-text-tertiary">
          {data?.total ?? rows.length} people · {data?.active ?? 0} active · {data?.suspended ?? 0} suspended
        </span>
      </div>

      {Object.keys(byRole).length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {Object.entries(byRole)
            .sort((a, b) => b[1] - a[1])
            .map(([role, count]) => (
              <span
                key={role}
                className="rounded-full border border-border bg-bg-surface px-2.5 py-0.5 text-[11px] text-text-secondary"
              >
                {role} <span className="tabular-nums text-text-tertiary">{count}</span>
              </span>
            ))}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-border bg-bg-surface">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border text-text-tertiary">
            <tr>
              <th className="px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Role</th>
              <th className="px-3 py-2 font-medium">Email</th>
              <th className="px-3 py-2 font-medium">State</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-text-tertiary">
                  No people returned by /api/admin/people/overview
                </td>
              </tr>
            ) : (
              rows.map((p) => (
                <tr key={p.id} className="border-b border-border/40 last:border-0">
                  <td className="px-3 py-2 font-medium text-text-primary">{p.name || p.email}</td>
                  <td className="px-3 py-2 text-text-secondary">{p.role}</td>
                  <td className="px-3 py-2 text-text-tertiary">{p.email}</td>
                  <td className="px-3 py-2">
                    <span className={inactive(p.state) ? "text-text-tertiary" : "text-emerald-600"}>
                      {p.state ?? "—"}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
