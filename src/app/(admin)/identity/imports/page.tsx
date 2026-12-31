"use client";

import { useEffect, useMemo, useState } from "react";
import { useIdentityApi } from "@/hooks/useIdentityApi";
import {
  IdentityPageHeader,
  IdentityStatusBadge,
  IdentityEmptyState,
  IdentityConfirmDialog,
} from "@/components/identity/identity-primitives";
import { IdentityDataTable, type Column } from "@/components/identity/IdentityDataTable";
import { bindIdentityEvents } from "@/stores/identityStore";
import type { ImportBatch } from "@/lib/identity/types";
import { Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, RefreshCw } from "lucide-react";

// Step-based import wizard. In mock mode the "upload" is a pasted/typed CSV;
// validate/preview/commit call the real API. Invalid rows are rejected server-side.
const SAMPLE_CSV = `institutional_id,email,full_name,department,designation,user_type,status,academic_year
STU-2026-1001,new1@jntucej.ac.in,New Student One,CSE,,student,provisioned,2026-30
STU-2026-1002,new2@jntucej.ac.in,New Student Two,ECE,,student,provisioned,2026-30
FAC-2026-0001,dr.x@jntucej.ac.in,Dr X,CSE,Assistant Professor,faculty,active,
INVALID@@bad.com,Missing Dept,,admin,active,`;

type Validation = {
  total: number;
  valid: number;
  invalid: number;
  errors: Array<{ row: number; field: string; reason: string }>;
};

export default function IdentityImportsPage() {
  useEffect(() => bindIdentityEvents(), []);

  const [tab, setTab] = useState<"import" | "sync">("import");
  const [step, setStep] = useState(1);
  const [csv, setCsv] = useState(SAMPLE_CSV);
  const [fileName, setFileName] = useState("sample.csv");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [validation, setValidation] = useState<Validation | null>(null);
  const [done, setDone] = useState<ImportBatch | null>(null);
  const [error, setError] = useState<string | null>(null);

  const history = useIdentityApi<ImportBatch[]>("/api/v1/identity/provisioning/imports");

  const rows = useMemo(() => {
    const lines = csv.trim().split("\n").filter(Boolean);
    if (lines.length < 2) return [];
    const headers = lines[0].split(",").map((h) => h.trim());
    return lines.slice(1).map((line) => {
      const vals = line.split(",");
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => (obj[h] = vals[i]?.trim() ?? ""));
      return obj;
    });
  }, [csv]);

  const runValidate = async () => {
    setError(null);
    setValidation(null);
    setStep(2);
    try {
      const response = await fetch("/api/v1/identity/provisioning/imports/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });
      const body = (await response.json().catch(() => null)) as
        | { success?: boolean; data?: Validation; error?: { message: string } }
        | null;
      if (!response.ok || !body?.success || !body.data) throw new Error(body?.error?.message ?? "validation failed");
      setValidation(body.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "validation failed");
    }
  };

  const commit = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/identity/provisioning/imports/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName, rows }),
      });
      const body = (await response.json().catch(() => null)) as
        | { success?: boolean; data?: ImportBatch; error?: { message: string } }
        | null;
      if (!response.ok || !body?.success || !body.data) throw new Error(body?.error?.message ?? "commit failed");
      setDone(body.data);
      setConfirm(false);
      history.reload();
      setStep(4);
    } catch (e) {
      setError(e instanceof Error ? e.message : "commit failed");
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setStep(1);
    setDone(null);
    setValidation(null);
    setError(null);
  };

  const steps = ["Upload", "Validate", "Preview", "Result"];

  return (
    <div>
      <IdentityPageHeader
        title="Import & Synchronization"
        subtitle="CSV import with validation and commit, plus directory sync state"
        actions={
          <div className="flex items-center gap-1 text-xs">
            <button
              onClick={() => setTab("import")}
              className={`rounded-full px-2.5 py-1 ${tab === "import" ? "bg-action-primary/15 text-action-primary font-medium" : "text-text-muted hover:bg-bg-elevated"}`}
            >
              CSV import
            </button>
            <button
              onClick={() => setTab("sync")}
              className={`rounded-full px-2.5 py-1 ${tab === "sync" ? "bg-action-primary/15 text-action-primary font-medium" : "text-text-muted hover:bg-bg-elevated"}`}
            >
              Directory sync
            </button>
          </div>
        }
      />

      {error && (
        <p className="mb-4 flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
          <AlertTriangle className="w-3.5 h-3.5" /> {error}
        </p>
      )}

      {tab === "import" && (
        <>
          {/* Wizard stepper */}
          <ol className="flex items-center gap-2 mb-5 text-xs flex-wrap">
            {steps.map((label, i) => (
              <li key={label} className="flex items-center gap-2">
                <span
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 ${
                    step === i + 1
                      ? "bg-action-primary/15 text-action-primary font-medium"
                      : step > i + 1
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-bg-elevated text-text-muted"
                  }`}
                >
                  {step > i + 1 ? "✓" : i + 1}. {label}
                </span>
                {i < steps.length - 1 && <span className="w-6 h-px bg-border" />}
              </li>
            ))}
          </ol>

          {step === 1 && (
            <div className="rounded-xl border border-border bg-bg-elevated p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm">
                <Upload className="w-4 h-4" /> Upload CSV
              </div>
              <label className="block text-xs text-text-muted">
                File name
                <input
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs text-text-muted">
                CSV content (paste or upload — mock accepts inline)
                <textarea
                  value={csv}
                  onChange={(e) => setCsv(e.target.value)}
                  rows={8}
                  className="mt-1 w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-xs font-mono"
                />
              </label>
              <button
                onClick={() => void runValidate()}
                disabled={rows.length === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-action-primary px-4 py-2 text-sm font-medium text-white hover:brightness-110 disabled:opacity-40"
              >
                <CheckCircle2 className="w-4 h-4" /> Map columns & validate ({rows.length} rows)
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="rounded-xl border border-border bg-bg-elevated p-5 space-y-3">
              <h2 className="text-sm font-semibold">Validation report</h2>
              {validation ? (
                <>
                  <div className="flex gap-4 text-sm">
                    <span className="text-emerald-400 tabular-nums">{validation.valid} valid</span>
                    <span className="text-rose-400 tabular-nums">{validation.invalid} invalid</span>
                    <span className="text-text-muted tabular-nums">{validation.total} total</span>
                  </div>
                  {validation.errors.length > 0 && (
                    <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-3">
                      <div className="flex items-center gap-2 text-xs font-medium text-rose-400 mb-2">
                        <AlertTriangle className="w-3.5 h-3.5" /> {validation.errors.length} issue(s)
                      </div>
                      <ul className="space-y-1 text-xs text-rose-300">
                        {validation.errors.slice(0, 10).map((e, i) => (
                          <li key={i}>
                            Row {e.row}: <code>{e.field}</code> — {e.reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-text-muted">Validating…</p>
              )}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setStep(3)}
                  disabled={!validation}
                  className="rounded-lg bg-action-primary px-4 py-2 text-sm font-medium text-white hover:brightness-110 disabled:opacity-40"
                >
                  Preview changes →
                </button>
                <button onClick={() => setStep(1)} className="rounded-lg border border-border px-3 py-2 text-xs hover:bg-bg-surface">
                  Back
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="rounded-xl border border-border bg-bg-elevated p-5 space-y-3">
              <h2 className="text-sm font-semibold">Preview</h2>
              <p className="text-xs text-text-muted">
                {rows.length} rows will be committed. Rows failing validation are rejected server-side.
              </p>
              <div className="max-h-64 overflow-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-bg-surface sticky top-0">
                    <tr>
                      {rows[0] &&
                        Object.keys(rows[0]).map((k) => (
                          <th key={k} className="px-3 py-2 text-left font-semibold text-text-muted">
                            {k}
                          </th>
                        ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.map((r, i) => (
                      <tr key={i}>
                        {Object.values(r).map((v, j) => (
                          <td key={j} className="px-3 py-2">
                            {v || "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setConfirm(true)}
                  className="rounded-lg bg-action-primary px-4 py-2 text-sm font-medium text-white hover:brightness-110"
                >
                  Review & confirm
                </button>
                <button onClick={() => setStep(2)} className="rounded-lg border border-border px-3 py-2 text-xs hover:bg-bg-surface">
                  Back
                </button>
              </div>
            </div>
          )}

          {step === 4 && !!done && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5">
              <h2 className="text-sm font-semibold text-emerald-400 mb-3 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> Import {done.status}
              </h2>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <Result value={done.created} label="Created" tone="text-emerald-400" />
                <Result value={done.rejected} label="Rejected" tone="text-rose-400" />
                <Result value={done.duplicates} label="Duplicates" tone="text-amber-400" />
              </div>
              <p className="mt-3 text-[11px] text-text-muted">
                {done.fileName} · {done.totalRows} rows · executed {new Date(done.executedAt).toLocaleString()}
              </p>
              <button onClick={reset} className="mt-3 text-xs text-action-primary hover:underline">
                New import
              </button>
            </div>
          )}
        </>
      )}

      {tab === "sync" && <SyncPanel />}

      {/* Import history */}
      <section className="mt-6">
        <h2 className="text-sm font-semibold mb-3">Import history</h2>
        {history.data && history.data.length ? (
          <IdentityDataTable<ImportBatch>
            columns={[
              {
                key: "fileName",
                header: "File",
                render: (b) => (
                  <span className="flex items-center gap-1.5">
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    {b.fileName}
                  </span>
                ),
              },
              { key: "rows", header: "Rows", render: (b) => <span className="tabular-nums">{b.totalRows}</span> },
              { key: "created", header: "Created", render: (b) => <span className="text-emerald-400 tabular-nums">{b.created}</span> },
              { key: "rejected", header: "Rejected", render: (b) => <span className="text-rose-400 tabular-nums">{b.rejected}</span> },
              { key: "status", header: "Status", render: (b) => <IdentityStatusBadge status={b.status} /> },
              {
                key: "executedAt",
                header: "When",
                render: (b) => <span className="tabular-nums">{new Date(b.executedAt).toLocaleString()}</span>,
              },
            ]}
            rows={history.data}
            rowKey={(b) => b.id}
          />
        ) : (
          <IdentityEmptyState title="No imports yet" />
        )}
      </section>

      <IdentityConfirmDialog
        open={confirm}
        title="Commit import"
        body={`Commits ${rows.length} rows from ${fileName}. Invalid rows are rejected. This is explicit and irreversible in mock mode.`}
        confirmLabel={busy ? "Committing…" : "Commit"}
        onConfirm={() => void commit()}
        onCancel={() => setConfirm(false)}
      />
    </div>
  );
}

function SyncPanel() {
  const [preview, setPreview] = useState<{ wouldSync: number; mode: string; note: string } | null>(null);
  const [result, setResult] = useState<{ synced: number; mode: string; note: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const call = async (path: "preview" | "commit") => {
    setBusy(true);
    try {
      const response = await fetch(`/api/v1/identity/provisioning/sync/${path}`, { method: "POST" });
      const body = (await response.json().catch(() => null)) as { success?: boolean; data?: never } | null;
      if (body?.success && body.data) {
        if (path === "preview") setPreview(body.data as never);
        else setResult(body.data as never);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl rounded-xl border border-border bg-bg-elevated p-5 space-y-3">
      <h2 className="text-sm font-semibold flex items-center gap-2">
        <RefreshCw className="w-4 h-4" /> Directory sync
      </h2>
      <p className="text-xs text-text-muted">
        Sync reconciles institutional accounts with the external directory. No external IdP is connected in mock mode, so the
        preview and commit are honest no-ops.
      </p>
      <div className="flex items-center gap-2">
        <button
          onClick={() => void call("preview")}
          disabled={busy}
          className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-bg-surface disabled:opacity-40"
        >
          Preview diff
        </button>
        <button
          onClick={() => void call("commit")}
          disabled={busy}
          className="rounded-lg bg-action-primary px-3 py-1.5 text-xs font-medium text-white hover:brightness-110 disabled:opacity-40"
        >
          Commit sync
        </button>
      </div>
      {preview && (
        <p className="text-xs text-text-secondary">
          Would sync <span className="tabular-nums font-semibold">{preview.wouldSync}</span> account(s) · mode{" "}
          <code>{preview.mode}</code> — {preview.note}
        </p>
      )}
      {result && (
        <p className="text-xs text-text-secondary">
          Synced <span className="tabular-nums font-semibold">{result.synced}</span> account(s) · mode{" "}
          <code>{result.mode}</code> — {result.note}
        </p>
      )}
    </div>
  );
}

function Result({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className="rounded-lg border border-border bg-bg-surface p-3">
      <div className={`text-xl font-bold tabular-nums ${tone}`}>{value}</div>
      <div className="text-xs text-text-muted">{label}</div>
    </div>
  );
}
