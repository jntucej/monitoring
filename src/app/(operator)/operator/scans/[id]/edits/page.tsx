"use client";

/**
 * /operator/scans/[id]/edits — view the category-edit trail for a movement log.
 * Consumes GET /api/operator/scans/[id]/edits.
 */
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OperatorCard,
  OperatorAlert,
} from "@/components/operator/shared/OperatorUI";
import { useState, useEffect } from "react";
import { getAuthHeaders } from "@/lib/utils";

interface EditRecord {
  scanId: string;
  category: string;
  reason: string;
  editedBy: string;
  editedAt: string;
}

interface EditsResponse {
  success: boolean;
  data?: EditRecord[];
  error?: { code: string; message: string };
}

interface ScanEditsPageProps {
  params: { id: string };
}

export default function ScanEditsPage({ params }: ScanEditsPageProps) {
  const { id } = params;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<EditRecord[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(`/api/operator/scans/${encodeURIComponent(id)}/edits`, {
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        if (!r.ok) {
          if (r.status === 401 || r.status === 403) {
            setError("Not authorised to view scan edits.");
          } else {
            setError(`Failed to load scan edits (HTTP ${r.status})`);
          }
          setLoading(false);
          return;
        }
        const j: EditsResponse = await r.json();
        if (!cancelled) {
          setData(j.data ?? null);
          setLoading(!j.success);
        }
      } catch {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Scan Edit History"
        subtitle={`Category corrections for scan ${id.slice(0, 8)}…`}
        breadcrumb={[
          { label: "Desk", href: "/operator" },
          { label: "Transactions", href: "/operator/transactions" },
          { label: "Edit History", href: `/operator/scans/${id}/edits` },
        ]}
      />
      <ContextSituationBar
        roleLabel="Operator"
        purpose="Review the full category-correction trail for a movement log"
        contextLabel="Scan Edit Trail"
        statusSummary={`Scan ${id.slice(0, 8)}… — ${data?.length ?? 0} correction(s) recorded.`}
        why="Every category change is logged with operator, reason, and timestamp for accountability."
        primaryAction={{ label: "Transactions", href: "/operator/transactions" }}
      />
      {error && (
        <OperatorAlert tone="danger">
          <p className="font-semibold text-sm">Unable to load edit history</p>
          <p className="text-[11px]">{error}</p>
        </OperatorAlert>
      )}
      {loading && !error && <OperatorPageLoading />}
      {!loading && !error && (
        <>
          {data && data.length === 0 ? (
            <p className="text-sm text-text-muted text-center py-8">
              No category corrections recorded for this scan.
            </p>
          ) : data && (
            <OperatorCard title="Edit Trail" description={`Scan ${id.slice(0, 8)}… corrections, newest first`}>
              <div className="space-y-3">
                {data.map((edit) => (
                  <div key={edit.editedAt} className="border-b border-border/50 pb-3 text-sm last:border-0">
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <p className="text-xs font-semibold text-text-primary">{edit.category}</p>
                        <p className="text-[11px] text-text-muted">{edit.reason}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-semibold text-text-secondary">{edit.editedBy}</p>
                        <p className="text-[10px] text-text-muted">{edit.editedAt}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </OperatorCard>
          )}
        </>
      )}
      <DrillDownNav
        links={[
          { href: "/operator/transactions", label: "Transactions" },
          { href: `/operator/scans/${id}/edits`, label: "Edit History" },
        ]}
      />
    </div>
  );
}
