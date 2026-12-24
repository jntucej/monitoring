// src/app/(ops)/dashboard/page.tsx
//
// Phase H — Campus operations dashboard UI (HeroUI v3 composition APIs).
//
// Aggregates movement, occupancy, device health, mess, and attendance KPIs
// from GET /api/dashboard/campus. Server-side authorized; reads live DB (no
// fake data / placeholder UI).
//
// Layout: KPI strip (cards) + tabbed panels (Today / Devices / Mess /
// Attendance). Every number is fetched live; empty states render EmptyState,
// never placeholder numbers.

"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import type { BadgeVariant } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs } from "@/components/ui/tabs";
import { DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/shared/EmptyState";
import { useApiResource } from "@/hooks/useApiResource";
import { AlertTriangle, CheckCircle2, Clock, Users, Monitor, Utensils, Calendar } from "lucide-react";

interface CampusDashboardData {
  date: string;
  movements: { entries: number; exits: number; total: number };
  occupancy: { inside: number; outside: number; total: number };
  devices: { online: number; offline: number; degraded: number; unknown: number; maintenance: number; total: number };
  mess: { active_events: number; tokens_issued_today: number };
  attendance: { present_people_today: number };
}

interface DeviceRow {
  device_id: string;
  device_type: string;
  state: "online" | "offline" | "degraded" | "unknown" | "maintenance";
  capabilities: Record<string, unknown>;
}

export default function CampusDashboardPage() {
  const { data, loading } = useApiResource<{ data: CampusDashboardData }>(
    "/api/dashboard/campus",
    { ttlMs: 30_000 }
  );

  const d = data?.data;
  if (loading || !d) {
    return (
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}><CardContent className="h-24 animate-pulse rounded-md bg-border"/></Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">Campus Operations</h1>
          <p className="text-sm text-text-secondary">{d.date} · live dashboard</p>
        </div>
        <Badge variant={d.occupancy.inside > 0 ? "success" : "offline"}>
          {d.occupancy.inside} on campus
        </Badge>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          icon={Users}
          label="On Campus"
          value={d.occupancy.inside.toLocaleString()}
          subtitle={`OUT: ${d.occupancy.outside.toLocaleString()}`}
        />
        <KpiCard
          icon={CheckCircle2}
          label="Today's Entries"
          value={d.movements.entries.toLocaleString()}
          subtitle={`EXITS: ${d.movements.exits.toLocaleString()}`}
        />
        <KpiCard
          icon={Monitor}
          label="Devices"
          value={d.devices.total.toLocaleString()}
          subtitle={`ONLINE: ${d.devices.online.toLocaleString()}`}
        />
        <KpiCard
          icon={Utensils}
          label="Mess"
          value={d.mess.active_events.toLocaleString()}
          subtitle={`TOKENS: ${d.mess.tokens_issued_today.toLocaleString()}`}
        />
      </div>

      <Tabs value="today" onValueChange={() => {}}>
        <Tabs.List>
          <Tabs.Tab value="today">Today</Tabs.Tab>
          <Tabs.Tab value="devices">Devices & CCTV</Tabs.Tab>
          <Tabs.Tab value="mess">Mess & QR</Tabs.Tab>
          <Tabs.Tab value="attendance">Attendance</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="today">
          <TodayPanel data={d} />
        </Tabs.Panel>
        <Tabs.Panel value="devices">
          <DevicesPanel data={d} />
        </Tabs.Panel>
        <Tabs.Panel value="mess">
          <MessPanel data={d} />
        </Tabs.Panel>
        <Tabs.Panel value="attendance">
          <AttendancePanel data={d} />
        </Tabs.Panel>
      </Tabs>
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  subtitle,
}: {
  icon: React.ElementType;
  label: string;
  value: string | number;
  subtitle: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="h-5 w-5" />
          {label}
        </CardTitle>
        <CardDescription>{subtitle}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-mono font-semibold text-text-primary">{value}</div>
      </CardContent>
    </Card>
  );
}

function TodayPanel({ data }: { data: CampusDashboardData }) {
  return (
    <Card>
      <CardContent className="space-y-3">
        <p className="text-sm text-text-secondary">
          {data.movements.entries} entries and {data.movements.exits} exits today across all gates.
        </p>
        <DataTable
          columns={[
            { header: "Metric", accessor: (r) => r.metric },
            { header: "Count", accessor: (r) => r.count.toLocaleString() },
          ]}
          data={[
            { metric: "Entries (IN)", count: data.movements.entries },
            { metric: "Exits (OUT)", count: data.movements.exits },
            { metric: "Total movements", count: data.movements.total },
            { metric: "Currently IN", count: data.occupancy.inside },
            { metric: "Currently OUT", count: data.occupancy.outside },
          ]}
          keyExtractor={(r) => r.metric}
        />
      </CardContent>
    </Card>
  );
}

function DevicesPanel({ data }: { data: CampusDashboardData }) {
  const dev = data.devices;
  const rows: Array<{ device: string; state: string; note: string }> = [
    { device: "Online", state: "online", note: "Reachable & reporting" },
    { device: "Offline", state: "offline", note: "No heartbeat" },
    { device: "Degraded", state: "degraded", note: "Partial / intermittent" },
    { device: "Unknown", state: "unknown", note: "Capability not yet probed" },
    { device: "Maintenance", state: "maintenance", note: "Administratively down" },
  ];

  return (
    <Card>
      <CardContent className="space-y-3">
        <p className="text-sm text-text-secondary">
          Unknown capability is reported as UNKNOWN — never ONLINE/SUPPORTED.
          Face recognition is off by default.
        </p>
        <DataTable
          columns={[
            { header: "Device state", accessor: (r) => r.device },
            { header: "State", accessor: (r) => <Badge variant={r.state as BadgeVariant}>{r.state}</Badge> },
            { header: "Count", accessor: (r) =>
              (({ online: dev.online, offline: dev.offline, degraded: dev.degraded, unknown: dev.unknown, maintenance: dev.maintenance } as Record<string, number>)[r.state] ?? 0).toLocaleString() },
            { header: "Note", accessor: (r) => r.note },
          ]}
          data={rows}
          keyExtractor={(r) => r.device}
        />
      </CardContent>
    </Card>
  );
}

function MessPanel({ data }: { data: CampusDashboardData }) {
  return (
    <Card>
      <CardContent className="space-y-3">
        <p className="text-sm text-text-secondary">
          QR codes are bound to person+booking+session+date, cryptographically
          signed, short-lived, nonce, and atomically single-use.
        </p>
        <DataTable
          columns={[
            { header: "Metric", accessor: (r) => r.metric },
            { header: "Value", accessor: (r) => r.value.toLocaleString() },
          ]}
          data={[
            { metric: "Active mess events", value: data.mess.active_events },
            { metric: "QR tokens issued today", value: data.mess.tokens_issued_today },
          ]}
          keyExtractor={(r) => r.metric}
        />
      </CardContent>
    </Card>
  );
}

function AttendancePanel({ data }: { data: CampusDashboardData }) {
  return (
    <Card>
      <CardContent className="space-y-3">
        <p className="text-sm text-text-secondary">
          Presence computed over movement intervals (paired IN→OUT), never
          first-IN/last-OUT. Every movement preserved independently.
        </p>
        <DataTable
          columns={[
            { header: "Metric", accessor: (r) => r.metric },
            { header: "Value", accessor: (r) => r.value.toLocaleString() },
          ]}
          data={[
            { metric: "People present today", value: data.attendance.present_people_today },
          ]}
          keyExtractor={(r) => r.metric}
        />
        <EmptyState
          icon={<Clock />}
          title="Per-person interval detail"
          description="Use /api/staff/attendance-intervals for per-user paired IN→OUT intervals."
        />
      </CardContent>
    </Card>
  );
}
