"use client";

/**
 * /operator/scans/[id]/category — edit a movement log's category with audit reason.
 * Consumes PATCH /api/operator/scans/[id]/category.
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

interface CategoryResponse {
  success: boolean;
  data?: { id: string };
  error?: { code: string; message: string };
}

interface ScanCategoryPageProps {
  params: { id: string };
}

export default function ScanCategoryPage({ params }: ScanCategoryPageProps) {
  const { id } = params;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [category, setCategory] = useState("");
  const [reason, setReason] = useState("");

  useEffect(() => {
    setLoading(false);
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitStatus(null);
    try {
      const r = await fetch(`/api/operator/scans/${encodeURIComponent(id)}/category`, {
        method: "PATCH",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ category, reason }),
      });
      const j: CategoryResponse = await r.json();
      if (!r.ok || !j.success) {
        setSubmitStatus({ ok: false, message: j.error?.message ?? `HTTP ${r.status}` });
        return;
      }
      setSubmitStatus({ ok: true, message: "Scan category updated." });
      setCategory("");
      setReason("");
    } catch {
      setSubmitStatus({ ok: false, message: "Failed to update scan category" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Edit Scan Category"
        subtitle={`Change the category of scan ${id.slice(0, 8)}… with an audit reason`}
        breadcrumb={[
          { label: "Desk", href: "/operator" },
          { label: "Transactions", href: "/operator/transactions" },
          { label: "Scan Category", href: `/operator/scans/${id}/category` },
        ]}
      />
      <ContextSituationBar
        roleLabel="Operator"
        purpose="Reclassify a movement log entry with a mandatory audit reason"
        contextLabel="Scan Category Edit"
        statusSummary={`Scan ${id.slice(0, 8)}… — enter a new category and reason.`}
        why="Category edits are audited in scan_corrections; a reason is required."
        primaryAction={{ label: "Transactions", href: "/operator/transactions" }}
      />
      {error && (
        <OperatorAlert tone="danger">
          <p className="font-semibold text-sm">Unable to load scan edit</p>
          <p className="text-[11px]">{error}</p>
        </OperatorAlert>
      )}
      {!loading && !error && (
        <>
          <OperatorCard title="Set Category" description="All edits are recorded with operator, reason, and timestamp.">
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-text-muted block">Category</label>
                <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. hostel_out, day_scholar_out" required disabled={submitting} />
              </div>
              <div>
                <label className="text-xs font-semibold text-text-muted block">Reason (required for audit)</label>
                <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is the category being changed?" required disabled={submitting} />
              </div>
              <Button type="submit" disabled={submitting || !category || !reason} className="w-full">
                {submitting ? "Updating…" : "Update Category"}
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
      <DrillDownNav
        links={[
          { href: "/operator/transactions", label: "Transactions" },
          { href: `/operator/scans/${id}/category`, label: "Edit Category" },
        ]}
      />
    </div>
  );
}
