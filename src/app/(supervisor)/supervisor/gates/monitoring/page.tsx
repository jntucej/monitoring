"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { Loader2, DoorOpen, ArrowDownLeft, ArrowUpRight, Search, Filter } from "lucide-react";

interface GateRow {
  id: string;
  locationCode?: string;
  name: string;
  location?: string | null;
  isActive?: boolean;
  status?: string;
  entriesToday?: number;
  exitsToday?: number;
  totalScansToday?: number;
  lastActive?: string;
}

interface MovementLog {
  id: string;
  roll?: string;
  name?: string;
  personType?: string;
  department?: string;
  year?: number;
  direction: string;
  reason?: string;
  gateId?: string;
  locationName?: string;
  operatorName?: string;
  timestamp: string;
  isManual?: boolean;
  isCorrection?: boolean;
}

interface GatesResp {
  success: boolean;
  data?: GateRow[];
}

interface LogsResp {
  success: boolean;
  data?: { logs: MovementLog[]; total: number; pages: number; page: number; limit: number };
}

function GateMonitoringInner() {
  const [gateFilter, setGateFilter] = useState("");
  const [directionFilter, setDirectionFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const gatesRes = useApiResource<GatesResp>("/api/gates", { ttlMs: 15_000 });
  const logsRes = useApiResource<LogsResp>(
    `/api/gate/logs?${new URLSearchParams({
      ...(gateFilter ? { gateId: gateFilter } : {}),
      ...(directionFilter ? { direction: directionFilter } : {}),
      ...(search ? { search } : {}),
      page: String(page),
      limit: "50",
    }).toString()}`,
    { ttlMs: 10_000 },
  );

  const gates = Array.isArray(gatesRes.data?.data) ? gatesRes.data.data : [];
  const logs = logsRes.data?.data?.logs ?? [];
  const total = logsRes.data?.data?.total ?? 0;
  const pages = logsRes.data?.data?.pages ?? 0;

  const selectedGate = gates.find((g) => g.id === gateFilter);

  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: "Supervisor", href: "/supervisor" },
          { label: "Gates", href: "/supervisor/gates/live" },
          { label: "Monitoring" },
        ]}
      />
      <div>
        <h1 className="text-lg font-semibold text-text-primary">Gate Monitoring</h1>
        <p className="text-xs text-text-muted">
          Unified view of all gate records — movement logs, passes, devices, and live status
        </p>
      </div>

      {/* Gate status cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {gatesRes.loading && gates.length === 0 ? (
          <div className="col-span-full flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-text-muted" />
          </div>
        ) : gates.length === 0 ? (
          <div className="col-span-full">
            <EmptyState title="No gates" description="No gates registered in the system." />
          </div>
        ) : (
          gates.map((g) => (
            <Card
              key={g.id}
              className={`cursor-pointer transition-colors ${
                gateFilter === g.id ? "ring-2 ring-action-primary" : "hover:bg-bg-elevated"
              }`}
              onClick={() => {
                setGateFilter(gateFilter === g.id ? "" : g.id);
                setPage(1);
              }}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <DoorOpen className="h-4 w-4 text-action-info" />
                    <span className="font-semibold text-text-primary">{g.name}</span>
                  </div>
                  <Badge variant={g.status === "online" ? "success" : g.status === "maintenance" ? "dayout" : "offline"}>
                    {g.status ?? (g.isActive ? "active" : "inactive")}
                  </Badge>
                </div>
                <div className="mt-2 text-xs text-text-muted">
                  {g.locationCode} · {g.location ?? "—"}
                </div>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-text-secondary">
                    In: {g.entriesToday ?? 0} / Out: {g.exitsToday ?? 0}
                  </span>
                  <span className="text-text-muted">
                    Total: {g.totalScansToday ?? 0}
                  </span>
                </div>
                {g.lastActive && (
                  <div className="mt-1 text-[10px] text-text-muted">
                    Last activity: {g.lastActive}
                  </div>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Filter className="h-4 w-4" />
            Movement log filters
            {selectedGate && (
              <Badge variant="entry" className="ml-2">
                {selectedGate.name}
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-text-muted" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search roll, name, department..."
                className="pl-9"
              />
            </div>
            <select
              value={directionFilter}
              onChange={(e) => {
                setDirectionFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-md border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary"
            >
              <option value="">All directions</option>
              <option value="IN">IN</option>
              <option value="OUT">OUT</option>
            </select>
            {gateFilter && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setGateFilter("");
                  setPage(1);
                }}
              >
                Clear gate filter
              </Button>
            )}
          </div>

          {/* Movement log table */}
          {logsRes.loading && logs.length === 0 ? (
            <ListSkeleton rows={5} />
          ) : logsRes.error ? (
            <div className="py-4 text-center text-sm text-amber-700">
              Failed to load logs: {logsRes.error}
            </div>
          ) : logs.length === 0 ? (
            <EmptyState
              title="No movement logs"
              description="No movement records found for the selected filters."
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-text-muted">
                      <th className="pb-2 pr-3">Time</th>
                      <th className="pb-2 pr-3">Direction</th>
                      <th className="pb-2 pr-3">Name / Roll</th>
                      <th className="pb-2 pr-3">Type</th>
                      <th className="pb-2 pr-3">Dept / Year</th>
                      <th className="pb-2 pr-3">Reason</th>
                      <th className="pb-2 pr-3">Gate</th>
                      <th className="pb-2">Operator</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((l) => (
                      <tr key={l.id} className="border-b border-border/50 hover:bg-bg-elevated/50">
                        <td className="py-2 pr-3 text-xs text-text-muted whitespace-nowrap">
                          {new Date(l.timestamp).toLocaleString()}
                        </td>
                        <td className="py-2 pr-3">
                          <Badge variant={l.direction === "IN" ? "entry" : "exit"}>
                            {l.direction}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3">
                          <div className="font-medium text-text-primary">{l.name ?? "—"}</div>
                          <div className="text-[10px] text-text-muted">{l.roll ?? "—"}</div>
                        </td>
                        <td className="py-2 pr-3 text-xs text-text-secondary">
                          {l.personType ?? "—"}
                        </td>
                        <td className="py-2 pr-3 text-xs text-text-secondary">
                          {l.department ?? "—"} {l.year ? `Y${l.year}` : ""}
                        </td>
                        <td className="py-2 pr-3 text-xs text-text-secondary">
                          {l.reason ?? "—"}
                          {l.isManual && <span className="ml-1 text-amber-600">(manual)</span>}
                          {l.isCorrection && <span className="ml-1 text-rose-600">(correction)</span>}
                        </td>
                        <td className="py-2 pr-3 text-xs text-text-secondary">
                          {l.locationName ?? l.gateId ?? "—"}
                        </td>
                        <td className="py-2 text-xs text-text-secondary">
                          {l.operatorName ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {pages > 1 && (
                <div className="flex items-center justify-between pt-3">
                  <span className="text-xs text-text-muted">
                    Showing {logs.length} of {total} records
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <span className="flex items-center text-xs text-text-muted">
                      Page {page} of {pages}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={page >= pages}
                      onClick={() => setPage((p) => Math.min(pages, p + 1))}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>      <DrillDownNav links={ [
  { href: "/supervisor", label: "Home" },
] } />

    </div>
  );
}

export default function GateMonitoringPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-text-muted">
          Loading gate monitoring...
        </div>
      }
    >
      <GateMonitoringInner />
    </Suspense>
  );
}
