"use client";

/**
 * /operator/entry-type — set or view a student's entry type at a gate.
 * Consumes GET/POST /api/operator/entry-type.
 */
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OperatorCard,
  OperatorAlert,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useState, useEffect } from "react";
import { getAuthHeaders } from "@/lib/utils";

type EntryType = "hosteller" | "day_scholar";

interface EntryTypeResponse {
  success: boolean;
  data?: {
    studentUserId: string;
    entryType: EntryType | null;
    entryTypeWritten: boolean;
    gateId: string;
  };
  error?: { code: string; message: string };
}

export default function EntryTypePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<EntryTypeResponse["data"] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [selectedType, setSelectedType] = useState<EntryType>("hosteller");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/operator/entry-type", {
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        if (!r.ok) {
          if (r.status === 401 || r.status === 403) {
            setError("Not authorised to view entry type.");
          } else {
            setError(`Failed to load entry type (HTTP ${r.status})`);
          }
          setLoading(false);
          return;
        }
        const j: EntryTypeResponse = await r.json();
        if (!cancelled) {
          setData(j.data ?? null);
          setLoading(!j.success);
        }
      } catch {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitStatus(null);
    try {
      const r = await fetch("/api/operator/entry-type", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ entryType: selectedType }),
      });
      const j: EntryTypeResponse = await r.json();
      if (!r.ok || !j.success) {
        setSubmitStatus({ ok: false, message: j.error?.message ?? `HTTP ${r.status}` });
        return;
      }
      setSubmitStatus({ ok: true, message: "Entry type updated." });
      setData(prev => prev ? { ...prev, entryType: selectedType, entryTypeWritten: true } : null);
    } catch {
      setSubmitStatus({ ok: false, message: "Failed to update entry type" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Entry Type"
        subtitle="Set whether the current student is a hosteller or day scholar"
        breadcrumb={[
          { label: "Desk", href: "/operator" },
          { label: "Entry Type", href: "/operator/entry-type" },
        ]}
      />
      <ContextSituationBar
        roleLabel="Operator"
        purpose="Record the student's entry type before processing a gate scan"
        contextLabel="Entry Type"
        statusSummary={data ? `${data.studentUserId} — ${data.entryType ?? "unset"} (${data.entryTypeWritten ? "written" : "not written"})` : "Loading…"}
        why="Entry type determines which rules apply at the gate (hostel vs day-scholar curfew/leave)."
        primaryAction={{ label: "Gate Desk", href: "/operator" }}
      />
      {error && (
        <OperatorAlert tone="danger">
          <p className="font-semibold text-sm">Unable to load entry type</p>
          <p className="text-[11px]">{error}</p>
        </OperatorAlert>
      )}
      {loading && !error && <OperatorPageLoading />}
      {!loading && !error  && !!data && (
        <>
          <OperatorCard title="Current Entry Type" description="For the student at this gate">
            <div className="flex items-center justify-between gap-3">
              <div className="text-sm">
                <p className="text-text-primary font-semibold">{data.studentUserId}</p>
                <p className="text-xs text-text-muted">
                  Gate {data.gateId} • {data.entryTypeWritten ? "Written" : "Not written"}
                </p>
              </div>
              <BadgeEntry type={data.entryType} />
            </div>
          </OperatorCard>

          <OperatorCard title="Update Entry Type" description="Select the student's entry type and submit">
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted block">Entry type</label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant={selectedType === "hosteller" ? "primary" : "secondary"}
                    size="sm"
                    onClick={() => setSelectedType("hosteller")}
                  >
                    Hosteller
                  </Button>
                  <Button
                    type="button"
                    variant={selectedType === "day_scholar" ? "primary" : "secondary"}
                    size="sm"
                    onClick={() => setSelectedType("day_scholar")}
                  >
                    Day Scholar
                  </Button>
                </div>
              </div>
              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? "Updating…" : "Update Entry Type"}
              </Button>
            </form>
          </OperatorCard>

          {submitStatus && (
            <OperatorAlert tone={submitStatus.ok ? "success" : "danger"}>
              <p className="font-semibold text-sm">{submitStatus.ok ? "Updated" : "Failed"}</p>
              <p className="text-[11px]">{submitStatus.message}</p>
            </OperatorAlert>
          )}
        </>
      )}
      {!loading && !error && !data && (
        <p className="text-sm text-text-muted text-center py-8">No entry type data available for this gate.</p>
      )}
      <DrillDownNav
        links={[
          { href: "/operator", label: "Desk" },
          { href: "/operator/entry-type", label: "Entry Type" },
        ]}
      />
    </div>
  );
}

function BadgeEntry({ type }: { type: EntryType | null }) {
  const tone = type === "hosteller" ? "success" : "info";
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${tone === "success" ? "border-action-success/25 bg-action-success/10 text-action-success" : "border-action-info/25 bg-action-info/10 text-action-info"}`}>
      {type ?? "unset"}
    </span>
  );
}
