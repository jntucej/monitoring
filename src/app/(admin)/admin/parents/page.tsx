"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useState } from "react";
import {Search, Users, RefreshCw, ChevronRight}  from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuthHeaders } from "@/lib/utils";
import { EntityInspector, KVPairs, InspectorButton, Timeline } from "@/components/shared/EntityInspector";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

interface ParentRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  uniqueId: string | null;
  status: string;
  children: Array<{ id: string; roll: string; name: string; status: string }>;
}

/**
 * Admin Parents — guardian/parent roster with linked children.
 * Backend: /api/parents (admin|sysadmin scope).
 */
function AdminParentsInner() {
  const [rows, setRows] = useState<ParentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [active, setActive] = useState<ParentRow | null>(null);

  /** Standardized inspection model for a guardian row. */
  const parentInspection = active
    ? {
        kind: "parent",
        title: active.name,
        subtitle: active.uniqueId ?? active.id,
        status: (
          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-bg-elevated text-text-muted">
            {active.status}
          </span>
        ),
        sections: [
          {
            title: "Overview",
            content: (
              <KVPairs
                items={[
                  { label: "Email", value: active.email },
                  ...(active.phone ? [{ label: "Phone", value: active.phone }] : []),
                  { label: "Linked children", value: String(active.children.length) },
                ]}
              />
            ),
          },
          {
            title: "Linked children",
            content:
              active.children.length === 0 ? (
                <p className="text-xs text-text-muted">No children linked to this guardian.</p>
              ) : (
                <Timeline
                  items={active.children.map((c) => ({
                    label: c.name,
                    detail: c.roll ? `Roll ${c.roll}` : undefined,
                    tone: "neutral" as const,
                  }))}
                />
              ),
          },
          {
            title: "Actions",
            content: (
              <div className="flex flex-wrap gap-2">
                <InspectorButton href="/admin/parents" variant="primary">
                  <ChevronRight className="size-3.5" /> All guardians
                </InspectorButton>
              </div>
            ),
          },
        ],
      }
    : null;


  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/parents?q=${encodeURIComponent(q)}`, { headers: getAuthHeaders() });
      const body = await res.json();
      const rawRows = body?.data;
      const rows = Array.isArray(rawRows) ? rawRows : Array.isArray(rawRows?.items) ? rawRows.items : [];
      setRows(rows as ParentRow[]);
    } catch (e) {
      console.error("parents", e);
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  if (loading) {
    return (
      <div className="space-y-4 p-4 md:p-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Manage and monitor parents & guardians for campus operations."
        why="Unlinking a parent here immediately removes their live movement visibility for that student."
        contextLabel="Parents & Guardians"
        statusSummary="Review current parents & guardians state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryActions={[
          { label: "Campus Reports", href: "/admin/reports" },
          { label: "Open in parent portal", href: "/guardian" },
        ]}
      />
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader
        title="Parents & Guardians"
        subtitle={`${rows.length} guardian records with linked children`}
        onRefresh={load}
      />

      <WidgetBoundary title="Guardians">
        <div className="glass-card">
          <div className="surface-card p-4 flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search guardians by name / email / phone…"
                className="surface-card w-full pl-9 pr-3 py-2.5 bg-bg-elevated text-sm text-text-primary focus:outline-none focus:"
              />
            </div>
            <button onClick={load} className="text-text-muted hover:text-text-primary"><RefreshCw className="w-4 h-4" /></button>
          </div>

          {rows.length === 0 ? (
            <EmptyState
              icon={<Users className="w-6 h-6" />}
              title="No guardians found"
              description="Guardians are linked to student records via their ID."
            />
          ) : (
            <div className="divide-y divide-border">
              {rows.map((r) => (
                <div
                  key={r.id}
                  onClick={() => setActive(r)}
                  className="p-4 flex items-start gap-3 cursor-pointer hover:bg-bg-elevated/30 transition"
                >
                  <div className="size-6 rounded-xl bg-bg-elevated flex items-center justify-center text-text-secondary shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-text-primary">{r.name}</p>
                      <span className="surface-card px-2 py-0.5 text-xs bg-bg-elevated text-text-muted uppercase tracking-wide">{r.status}</span>
                      {r.uniqueId && <span className="surface-card px-2 py-0.5 text-xs bg-bg-elevated text-text-muted font-mono">{r.uniqueId}</span>}
                    </div>
                    <p className="text-xs text-text-muted font-mono mt-0.5">{r.email}{r.phone ? ` · ${r.phone}` : ""}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {r.children.length === 0 && (
                        <span className="text-xs text-text-muted">No linked children</span>
                      )}
                      {r.children.map((c) => (
                        <span key={c.id} className="surface-card px-2 py-0.5 bg-action-primary/10 text-xs text-action-primary">
                          {c.name} {c.roll ? `· ${c.roll}` : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />
                </div>
              ))}
            </div>
          )}
        </div>
      </WidgetBoundary>

      <EntityInspector inspection={parentInspection} onClose={() => setActive(null)} />      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}

export default function AdminParentsPage() {
  return (
    
      <AdminParentsInner />
    
    

  );
}
