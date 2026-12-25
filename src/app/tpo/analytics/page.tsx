"use client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/EmptyState";

interface DashStats {
  total_companies: number; active_drives: number; total_eligible_students: number;
  students_notified: number; applications_submitted: number; students_selected: number;
  pending_approvals: number; failed_deliveries: number;
}
interface AnalyticsData {
  dashboard: DashStats | null;
  batches: { batch: number; drives: number; applications: number; selected: number }[];
  companies: { company: string; drives: number; applications: number; selected: number }[];
}

export default function TpoAnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const dash = await fetch("/api/tpo/dashboard").then(r => r.json());
        const drives = await fetch("/api/tpo/drives").then(r => r.json());
        const apps = await fetch("/api/tpo/applications").then(r => r.json());

        const driveList = drives?.data?.drives ?? [];
        const appList = apps?.data?.applications ?? [];

        // Batch comparison from actual data
        const batchMap = new Map<number, { drives: number; applications: number; selected: number }>();
        for (const d of driveList) {
          const b = d.eligible_batches?.[0] ?? 0;
          const e = batchMap.get(b) ?? { drives: 0, applications: 0, selected: 0 };
          e.drives++;
          batchMap.set(b, e);
        }
        const batches = [...batchMap.entries()].map(([batch, v]) => ({ batch, drives: v.drives, applications: v.applications, selected: v.selected }));

        // Company performance
        const companyMap = new Map<string, { drives: number; applications: number; selected: number }>();
        for (const d of driveList) {
          const c = d.company_name ?? "Unknown";
          const e = companyMap.get(c) ?? { drives: 0, applications: 0, selected: 0 };
          e.drives++;
          companyMap.set(c, e);
        }
        const companies = [...companyMap.entries()].map(([company, v]) => ({ company, drives: v.drives, applications: v.applications, selected: v.selected }));

        setData({
          dashboard: dash?.data?.stats ?? null,
          batches,
          companies,
        });
      } catch (e: any) {
        setError(e?.message ?? "failed to load analytics");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <div style={{ padding: 24 }}><Skeleton className="h-24 w-full" /><Skeleton className="h-40 w-full mt-4" /></div>;
  if (error) return <EmptyState title="Could not load analytics" description={error} />;
  if (!data) return <EmptyState title="No data yet" description="Run eligibility and create drives to see analytics." />;

  const s = data.dashboard ?? ({} as DashStats);
  return (
    <div style={{ padding: 24 }}>
      <h1>Placement Analytics</h1>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 24 }}>
        <Card><h3>Companies</h3><p style={{ fontSize: 24 }}>{s.total_companies ?? 0}</p></Card>
        <Card><h3>Active drives</h3><p style={{ fontSize: 24 }}>{s.active_drives ?? 0}</p></Card>
        <Card><h3>Eligible students</h3><p style={{ fontSize: 24 }}>{s.total_eligible_students ?? 0}</p></Card>
        <Card><h3>Applications</h3><p style={{ fontSize: 24 }}>{s.applications_submitted ?? 0}</p></Card>
        <Card><h3>Selected</h3><p style={{ fontSize: 24 }}>{s.students_selected ?? 0}</p></Card>
        <Card><h3>Failed deliveries</h3><p style={{ fontSize: 24 }}>{s.failed_deliveries ?? 0}</p></Card>
      </div>

      <h2>Batch comparison</h2>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr><th>Batch</th><th>Drives</th><th>Applications</th><th>Selected</th></tr></thead>
        <tbody>
          {data.batches.map(b => <tr key={b.batch}><td>{b.batch}</td><td>{b.drives}</td><td>{b.applications}</td><td>{b.selected}</td></tr>)}
        </tbody>
      </table>

      <h2>Company performance</h2>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr><th>Company</th><th>Drives</th><th>Applications</th><th>Selected</th></tr></thead>
        <tbody>
          {data.companies.map(c => <tr key={c.company}><td>{c.company}</td><td>{c.drives}</td><td>{c.applications}</td><td>{c.selected}</td></tr>)}
        </tbody>
      </table>
    </div>
  );
}
