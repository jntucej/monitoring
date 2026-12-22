"use client";

import { useEffect, useState, use } from "react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { EntityInspector } from "@/components/shared/EntityInspector";
import { scanInspection } from "@/components/shared/inspectionModels";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { useToast } from "@/components/ui/toast";
import { getAuthHeaders } from "@/lib/utils";
import { ChevronLeft, Loader2 } from "lucide-react";

interface ScanModel {
  id: string;
  roll: string | null;
  name: string | null;
  person_type: string | null;
  direction: string;
  reason: string | null;
  location_id: string | null;
  location_name: string | null;
  timestamp: string;
  scan_type: string | null;
  is_correction: boolean | null;
}

export default function ExceptionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [record, setRecord] = useState<ScanModel | null>(null);
  const [id, setId] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const p = await params;
      if (!cancelled) setId(p.id);
    })();
    return () => { cancelled = true; };
  }, [params]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch(`/api/admin/exceptions/${id}`, {
          headers: await getAuthHeaders(),
          cache: "no-store",
        });
        if (!res.ok) {
          if (res.status === 404) throw new Error("Exception not found");
          throw new Error(`Failed to load exception (${res.status})`);
        }
        const json = await res.json();
        if (!cancelled) {
          setRecord(json?.data ?? null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load exception");
          addToast({
            title: "Error",
            message: err instanceof Error ? err.message : "Failed to load exception",
            variant: "error",
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id, addToast]);

  const inspection = record ? scanInspection(record) : null;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] p-4 text-slate-900 md:p-6">
        <DrillDownNav links={[ { href: "/admin/exceptions", label: "Exceptions" } ]} />
        <div className="flex items-center justify-center h-64">
          <Loader2 className="size-6 animate-spin text-action-primary" />
        </div>
      </div>
    );
  }

  if (error || !record) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] p-4 text-slate-900 md:p-6">
        <DrillDownNav links={[ { href: "/admin/exceptions", label: "Exceptions" } ]} />
        <div className="max-w-xl mx-auto rounded-3xl border border-border bg-bg-elevated p-8 shadow-sm">
          <h2 className="text-lg font-bold text-text-primary mb-2">
            {error === "Exception not found" ? "Exception not found" : "Failed to load exception"}
          </h2>
          <p className="text-xs text-text-muted mb-6">{error}</p>
          <button
            onClick={() => window.location.href = "/admin/exceptions"}
            className="inline-flex items-center gap-1.5 rounded-full bg-action-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Back to exceptions
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F9] p-4 text-slate-900 md:p-6">
      <DrillDownNav links={[
        { href: "/admin/exceptions", label: "Exceptions" },
        { href: `/admin/exceptions/${id}`, label: "Detail" },
      ]} />

      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose={`Scan exception detail for ${record.name ?? record.roll ?? "unknown person"}`}
        why="Review the full scan record, reason, gate, and resolution state. Resolve or escalate from here."
        contextLabel={`Scan #${id}`}
        statusSummary="Exception review detail"
        primaryAction={{ label: "Back to exceptions", href: "/admin/exceptions" }}
      />
      <PageHeader
        title="Exception detail"
        subtitle={`Scan #${id} — ${record.name || "—"}${record.roll ? ` (${record.roll})` : ""}`}
        onRefresh={() => window.location.reload()}
      />
      <EntityInspector
        inspection={inspection!}
        onClose={() => {
          window.location.href = "/admin/exceptions";
        }}
        onBack={() => {
          window.location.href = "/admin/exceptions";
        }}
      />
    </div>
  );
}
