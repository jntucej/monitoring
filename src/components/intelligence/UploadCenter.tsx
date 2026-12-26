"use client";
//
// Intelligence Center — Upload Center.
//
// Explicitly confirms receipt: the only success state shown is the real
// engine receipt returned by POST /api/sysadmin/intelligence/actions
// (document id + initial status + quarantined confirmation). No fabricated
// confirmation, no mock records.
//
import * as React from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, FileUp, CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import { intelligenceUpload } from "./useIntelligence";

interface UploadReceipt {
  document?: {
    id: string;
    filename: string;
    mime_type: string;
    size_bytes: number;
    sha256: string;
    status: string;
    page_count?: number;
  };
  duplicate?: boolean;
  no_university_records_modified?: boolean;
  note?: string;
}

export function UploadCenter({
  onUploaded,
}: {
  onUploaded?: (docId: string) => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<UploadReceipt | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    setReceipt(null);
    const res = await intelligenceUpload(file);
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? "Upload failed");
      return;
    }
    const data = (res.data as { data?: UploadReceipt })?.data ?? (res.data as unknown as UploadReceipt);
    setReceipt(data);
    if (data?.document?.id) onUploaded?.(data.document.id);
  };

  return (
    <section aria-label="Upload center" className="flex flex-col gap-4">
      <input
        ref={inputRef}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void handleFiles(e.target.files)}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        aria-label="Select a document to upload"
        className="surface-card group flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed border-border/60 p-8 text-center transition hover:border-action-primary/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-action-primary disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-8 w-8 animate-spin text-action-primary" /> : <FileUp className="h-8 w-8 text-text-muted group-hover:text-action-primary" />}
        <div>
          <p className="text-sm font-semibold text-text-primary">{busy ? "Uploading…" : "Select a document"}</p>
          <p className="mt-1 text-xs text-text-muted">
            PDF, image, spreadsheet or document. The file is quarantined on receipt — no records are
            modified until you explicitly approve and execute.
          </p>
        </div>
      </button>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-lg bg-action-danger/10 p-3 text-sm text-action-danger">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {busy && (
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-64" />
        </div>
      )}

      {receipt && !busy && (
        <div role="status" aria-live="polite" className="rounded-xl border border-action-success/30 bg-action-success/5 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-action-success">
            <CheckCircle2 className="h-4 w-4" />
            Receipt confirmed
          </div>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
            <Field label="Document" value={receipt.document?.id ?? "—"} mono />
            <Field label="File" value={receipt.document?.filename ?? "—"} />
            <Field label="Size" value={receipt.document ? `${(receipt.document.size_bytes / 1024).toFixed(1)} KB` : "—"} />
            <Field label="SHA-256" value={(receipt.document?.sha256 ?? "—").slice(0, 16) + "…"} mono />
            <Field
              label="Initial status"
              value={
                <Badge variant={(receipt.document?.status === "quarantined" ? "offline" : "success") as "offline" | "success"}>
                  {receipt.document?.status ?? "—"}
                </Badge>
              }
            />
            <Field label="Records modified" value={receipt.no_university_records_modified ? "0 (quarantined)" : "—"} />
          </dl>
          {receipt.duplicate && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-action-warning">
              <ShieldAlert className="h-3.5 w-3.5" /> Duplicate of an existing document — {receipt.note ?? "no new records created"}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function Field({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-medium uppercase tracking-wide text-text-muted">{label}</dt>
      <dd className={`mt-0.5 break-all text-text-primary ${mono ? "font-mono text-[11px]" : "text-xs"}`}>{value}</dd>
    </div>
  );
}
