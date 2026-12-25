"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { PageLoading } from "@/components/shared/LoadingStates";
import { EmptyState } from "@/components/shared/EmptyState";
import { ChevronRight, Users, Briefcase, Building2, CalendarDays, MapPin } from "lucide-react";

interface StaffRecord {
  id: string;
  name: string;
  role: string | null;
  department: string | null;
  email?: string;
  phone?: string;
  uniqueId?: string;
  status?: string;
  isHod?: boolean;
  staffCategory?: string | null;
  joiningDate?: string | null;
  designation?: string | null;
  reportsTo?: { id: string; name: string; role?: string | null } | null;
  subordinates?: Array<{ id: string; name: string; role?: string | null }>;
  stats?: {
    totalSubordinates?: number;
    directReports?: number;
    departments?: number;
  } | null;
}

interface StaffChildrenResponse {
  data?: StaffRecord[];
  subordinates?: StaffRecord[];
}

/**
 * Node detail page for the principal hierarchy tree.
 * Fetches GET /api/principal/staff/:id and derives role, department,
 * reports-to and subordinate counts from real data. Never fabricates values.
 */
export default function StaffDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error } = useApiResource<StaffRecord>(`/api/principal/staff/${id}`, { ttlMs: 0 });
  const [children, setChildren] = useState<StaffRecord[] | null>(null);
  const [childrenLoading, setChildrenLoading] = useState(false);
  const [childrenError, setChildrenError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setChildrenLoading(true);
    fetch(`/api/hierarchy/relationships?relationship=reports_to`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: any | null) => {
        if (!active) return;
        const list = Array.isArray(json?.relationships) ? json.relationships : [];
        setChildren(list as StaffRecord[]);
        setChildrenError(null);
      })
      .catch((e: unknown) => {
        if (!active) return;
        setChildrenError(e instanceof Error ? e.message : "Request failed");
      })
      .finally(() => {
        if (active) setChildrenLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) return <PageLoading />;

  if (error || !data) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8">
        <EmptyState
          title="Staff record unavailable"
          description={
            error
              ? error
              : "No hierarchy record exists for this identifier. It may have been removed or fall outside your scope."
          }
          action={
            <Link
              href="/principal/hierarchy"
              className="inline-flex h-9 items-center rounded-md bg-bg-surface px-4 text-sm font-medium hover:bg-bg-elevated"
            >
              Back to hierarchy
            </Link>
          }
        />
      </div>
    );
  }

  const subordinateCount =
    data.stats?.totalSubordinates ?? children?.length ?? data.subordinates?.length ?? 0;
  const directReports = data.stats?.directReports ?? children?.length ?? 0;

  return (
    <div className="mx-auto w-full max-w-3xl px-3 py-6 sm:px-6 space-y-4">
      <Link
        href="/principal/hierarchy"
        className="inline-flex items-center gap-1 text-xs text-text-secondary hover:text-text-primary"
      >
        <ChevronRight className="size-3.5 rotate-180" /> Back to hierarchy
      </Link>

      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-text-primary">{data.name}</h1>
            <p className="mt-1 text-sm text-text-secondary">
              {data.role ?? "Unassigned role"}
              {data.department ? ` · ${data.department}` : " · No department assigned"}
            </p>
          </div>
          <div className="shrink-0 rounded-lg bg-bg-elevated px-2.5 py-1.5 text-xs font-medium text-text-muted">
            {data.uniqueId ?? data.id.slice(0, 8)}
          </div>
        </div>

        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <div className="rounded-lg bg-bg-elevated p-2.5">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-text-muted">
              <Briefcase className="size-3" /> Role
            </dt>
            <dd className="mt-1 text-text-primary">{data.role ?? "Not set"}</dd>
          </div>
          <div className="rounded-lg bg-bg-elevated p-2.5">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-text-muted">
              <Building2 className="size-3" /> Department
            </dt>
            <dd className="mt-1 text-text-primary">{data.department ?? "Not assigned"}</dd>
          </div>
          <div className="rounded-lg bg-bg-elevated p-2.5">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-text-muted">
              <Users className="size-3" /> Reports to
            </dt>
            <dd className="mt-1 text-text-primary">
              {data.reportsTo ? (
                <Link className="text-action-primary hover:underline" href={`/principal/staff/${data.reportsTo.id}`}>
                  {data.reportsTo.name}
                </Link>
              ) : (
                "No reporting line recorded"
              )}
            </dd>
          </div>
          <div className="rounded-lg bg-bg-elevated p-2.5">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-text-muted">
              <Users className="size-3" /> Direct reports
            </dt>
            <dd className="mt-1 text-text-primary">
              {directReports > 0 ? directReports : "No direct reports recorded"}
            </dd>
          </div>
        </dl>

        <div className="mt-3 flex flex-wrap gap-3 text-xs text-text-secondary">
          <span>Status: {data.status ?? "Not set"}</span>
          {data.designation && <span>Designation: {data.designation}</span>}
          {data.staffCategory && <span>Category: {data.staffCategory}</span>}
          {data.joiningDate && <span>Joined: {new Date(data.joiningDate).toLocaleDateString("en-IN")}</span>}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
            <CalendarDays className="size-4 text-action-primary" /> Subordinates ({subordinateCount})
          </h2>
          <span className="text-xs text-text-muted">
            {data.stats ? `${data.stats.totalSubordinates ?? 0} total · ${data.stats.directReports ?? 0} direct` : ""}
          </span>
        </div>

        {childrenLoading ? (
          <p className="mt-3 text-xs text-text-muted">Loading subordinates…</p>
        ) : childrenError ? (
          <p className="mt-3 text-xs text-text-muted">
            Subordinate detail unavailable: {childrenError}
          </p>
        ) : !children || children.length === 0 ? (
          <p className="mt-3 text-xs text-text-muted">
            No subordinate records available for this node.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {children.map((child) => (
              <li key={child.id} className="py-2">
                <Link
                  href={`/principal/staff/${child.id}`}
                  className="flex items-center justify-between gap-2 text-sm hover:underline"
                >
                  <span className="text-text-primary">{child.name}</span>
                  <span className="shrink-0 text-xs text-text-muted">
                    {child.role ?? "Unassigned"}
                    {child.department ? ` · ${child.department}` : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        {data.email && (
          <span className="inline-flex items-center gap-1 rounded bg-bg-elevated px-2 py-1 text-text-secondary">
            <MapPin className="size-3" /> {data.email}
          </span>
        )}
      </div>
    </div>
  );
}
