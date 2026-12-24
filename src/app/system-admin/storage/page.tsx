// src/app/system-admin/storage/page.tsx
// Storage monitoring page. Consumes /api/system-admin/storage.

"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, HardDrive, AlertCircle, CheckCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface StorageResource {
  id: string | null;
  resourceName: string;
  resourceType: string | null;
  location: string | null;
  classification: string | null;
  criticality: string | null;
  backupRequired: boolean | null;
  backupMethod: string | null;
  retentionPolicy: string | null;
  estimatedSizeBytes: number | null;
  lastSeenAt: string | null;
  lastBackupAt: string | null;
  notes: string | null;
}

interface StorageData {
  available: boolean;
  source: string;
  error?: string;
  count: number;
  withBackup: number;
  withoutBackup: number;
  resources: StorageResource[];
}

function bytesLabel(bytes: number | null) {
  if (bytes === null) return "—";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + " MB";
  return (bytes / 1024 / 1024 / 1024).toFixed(2) + " GB";
}

export default function StoragePage() {
  const [data, setData] = React.useState<StorageData | undefined>(undefined);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/system-admin/storage", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => { if (!cancelled) setData(json); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load storage data"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  return (
    <section className="space-y-6" data-theme="sysadmin">
      <AdminPageHeader
        title="Storage"
        subtitle="Discovered persistent resources, backup coverage, and sizes from the storage_inventory table."
        breadcrumbs={[{ label: "System Admin" }, { label: "Detect" }, { label: "Storage" }]}
      />

      <section className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <MetricCard
          label="Resources"
          value={data?.count ?? 0}
          status={loading || !data ? "unknown" : "healthy"}
          trend="neutral"
          icon={HardDrive}
        />
        <MetricCard
          label="Backup configured"
          value={data?.withBackup ?? 0}
          status={loading || !data ? "unknown" : data.withBackup === data.count ? "healthy" : "degraded"}
          trend="neutral"
          icon={CheckCircle}
        />
        <MetricCard
          label="No backup"
          value={data?.withoutBackup ?? 0}
          status={loading || !data ? "unknown" : data.withoutBackup > 0 ? "degraded" : "healthy"}
          trend="neutral"
          icon={AlertCircle}
        />
        <MetricCard
          label="Source"
          value={data?.source ?? "—"}
          status={loading || !data ? "unknown" : data.error ? "critical" : "healthy"}
          trend="neutral"
          icon={Activity}
        />
      </section>

      <Card className="border sysadmin-border bg-sys-surface">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HardDrive className="h-4 w-4" /> Storage inventory
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-40 flex items-center justify-center">
              <Skeleton className="h-8 w-32" />
            </div>
          ) : error ? (
            <div className="p-4 rounded-lg bg-sys-critical-bg/10 border border-sys-critical-border/30 text-sys-critical-600 text-sm">
              {error}
            </div>
          ) : !data?.available ? (
            <div className="p-4 rounded-lg bg-sys-neutral-bg/10 border border-sys-neutral-border/30 text-sys-neutral-600 text-sm">
              {data.error || "Storage data unavailable. The storage_inventory table may not exist."}
            </div>
          ) : data?.resources.length === 0 ? (
            <div className="p-4 text-center text-sys-text-muted">
              No storage resources discovered. Insert rows into public.storage_inventory to populate this view.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-left">Resource</TableHead>
                  <TableHead className="text-left w-32">Type</TableHead>
                  <TableHead className="text-left w-32">Location</TableHead>
                  <TableHead className="text-left w-24">Classification</TableHead>
                  <TableHead className="text-left w-20">Criticality</TableHead>
                  <TableHead className="text-center w-18">Backup</TableHead>
                  <TableHead className="text-right w-24">Estimated size</TableHead>
                  <TableHead className="text-left w-24">Last seen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.resources.map((r) => (
                  <TableRow key={r.id ?? r.resourceName}>
                    <TableCell className="font-mono text-sm">{r.resourceName}</TableCell>
                    <TableCell className="text-sm text-sys-text-secondary">{r.resourceType ?? "—"}</TableCell>
                    <TableCell className="font-mono text-xs text-sys-text-secondary">{r.location ?? "—"}</TableCell>
                    <TableCell className="text-sm text-sys-text-secondary">{r.classification ?? "—"}</TableCell>
                    <TableCell className="text-sm text-sys-text-secondary">{r.criticality ?? "—"}</TableCell>
                    <TableCell className="text-center">
                      <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", r.backupRequired === true ? "bg-sys-success-bg text-sys-success-600 border-sys-success-border/50" : "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50")}>
                        {r.backupRequired === true ? "Yes" : "No"}
                      </span>
                    </TableCell>
                    <TableCell className="text-right text-sm font-mono">{bytesLabel(r.estimatedSizeBytes)}</TableCell>
                    <TableCell className="font-mono text-xs">{r.lastSeenAt ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
