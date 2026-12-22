"use client";

import { Suspense, useCallback, useRef, useState } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";

type ImportRow = {
  row: number;
  emp_code: string;
  name: string;
  role: string;
  status: "VALID" | "WARNING" | "ERROR";
  errors: string[];
  warnings: string[];
};
type CommitResult = {
  batchCode: string;
  committed: number;
  skippedDuplicates: number;
  quarantined: number;
  generatedCredentials: Array<{ empCode: string; password: string; pin: string }>;
  note: string;
};

export default function StaffImportWorkbenchPage() {

  // Upload state
  const [batchCode, setBatchCode] = useState<string | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [counts, setCounts] = useState({ total: 0, valid: 0, warning: 0, error: 0 });
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState("");
  const [commitResult, setCommitResult] = useState<CommitResult | null>(null);
  const [showCreds, setShowCreds] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function validate(payload: { csv?: string; json?: unknown[]; sourceFilename?: string }) {
    setBusy(true);
    setErrMsg("");
    setCommitResult(null);
    setRows([]);
    try {
      const res = await fetch("/api/admin/imports/staff/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!body.success) {
        setErrMsg(body.error?.message ?? "Validation failed");
        return;
      }
      setBatchCode(body.data.batchCode);
      setRows(body.data.rows ?? []);
      setCounts({
        total: body.data.total,
        valid: body.data.valid,
        warning: body.data.warning,
        error: body.data.error,
      });
    } catch (e: any) {
      setErrMsg(e.message ?? "Network error");
    } finally {
      setBusy(false);
    }
  }

  function handleFile(file: File) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result ?? "");
      if (file.name.toLowerCase().endsWith(".json")) {
        try {
          const arr = JSON.parse(text);
          void validate({ json: Array.isArray(arr) ? arr : [arr], sourceFilename: file.name });
        } catch {
          setErrMsg("Invalid JSON file");
        }
      } else {
        void validate({ csv: text, sourceFilename: file.name });
      }
    };
    reader.readAsText(file);
  }

  const commit = useCallback(async () => {
    if (!batchCode) return;
    setBusy(true);
    setErrMsg("");
    try {
      const res = await fetch("/api/admin/imports/staff/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchCode }),
      });
      const body = await res.json();
      if (!body.success) {
        setErrMsg(body.error?.message ?? "Commit failed");
        return;
      }
      setCommitResult(body.data);
    } catch (e: any) {
      setErrMsg(e.message ?? "Network error");
    } finally {
      setBusy(false);
    }
  }, [batchCode]);

  const errorRows = rows.filter((r) => r.status === "ERROR");
  const warnRows = rows.filter((r) => r.status === "WARNING");
  const validRows = rows.filter((r) => r.status === "VALID");

  return (
    <AuthGuard allowedRoles={["sysadmin"]}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Staff Bulk Import</h1>
          <p className="text-sm text-zinc-400">
            Upload CSV or JSON. emp_code is auto-generated when missing (visible EMP ID, not
            internal UUID). OUTSOURCED rows require vendor_contract_ref + expiry. Duplicates are
            skipped, never double-entered.
          </p>
        </div>

        <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
                if (fileRef.current) fileRef.current.value = "";
              }}
            />
            <button
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="rounded bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 disabled:opacity-50"
            >
              Upload CSV / JSON
            </button>
            <a href="/staff_import_sample.csv" className="text-sm text-zinc-500 underline">
              Sample CSV
            </a>
            <a href="/staff_import_sample.json" className="text-sm text-zinc-500 underline">
              Sample JSON
            </a>
            {batchCode && (
              <button
                onClick={() => void commit()}
                disabled={busy}
                className="rounded bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                Commit {counts.valid + counts.warning} valid/warning rows
              </button>
            )}
          </div>
          {errMsg && <p className="mt-2 text-sm text-red-400">{errMsg}</p>}
        </div>

        {batchCode && !commitResult && (
          <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
            <h2 className="text-lg font-semibold">
              Batch {batchCode} — {counts.total} rows (
              {counts.valid} valid · {counts.warning} warn · {counts.error} error)
            </h2>
            <div className="mt-3 space-y-1 max-h-64 overflow-auto">
              {validRows.map((r) => (
                <div key={r.row} className="flex justify-between text-sm text-zinc-300">
                  <span>{r.emp_code || "(auto)"} · {r.name} · {r.role}</span>
                  <span className="text-emerald-400">VALID</span>
                </div>
              ))}
              {warnRows.map((r) => (
                <div key={r.row} className="flex justify-between text-sm text-zinc-300">
                  <span>{r.emp_code || "(auto)"} · {r.name} · {r.role}</span>
                  <span className="text-amber-400">
                    WARNING {r.warnings[0] ?? ""}
                  </span>
                </div>
              ))}
              {errorRows.map((r) => (
                <div key={r.row} className="flex justify-between text-sm text-zinc-300">
                  <span>{r.emp_code || "(auto)"} · {r.name} · {r.role}</span>
                  <span className="text-red-400">ERROR {r.errors[0] ?? ""}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {commitResult && (
          <div className="rounded-lg border border-emerald-800 bg-zinc-900 p-4">
            <h2 className="text-lg font-semibold text-emerald-400">Committed</h2>
            <p className="text-sm text-zinc-300">
              {commitResult.committed} committed · {commitResult.skippedDuplicates} duplicates
              skipped · {commitResult.quarantined} quarantined
            </p>
            {commitResult.generatedCredentials.length > 0 && (
              <>
                <button
                  onClick={() => setShowCreds((s) => !s)}
                  className="mt-2 text-sm text-zinc-400 underline"
                >
                  {showCreds ? "Hide" : "Show"} auto-generated credentials (one-time)
                </button>
                {showCreds && (
                  <div className="mt-2 space-y-1">
                    {commitResult.generatedCredentials.map((c) => (
                      <div key={c.empCode} className="text-sm text-zinc-300">
                        <span className="font-mono">{c.empCode}</span>: password{" "}
                        <span className="font-mono text-emerald-400">{c.password}</span> · PIN{" "}
                        <span className="font-mono text-emerald-400">{c.pin}</span>
                      </div>
                    ))}
                    <p className="text-xs text-zinc-500">
                      Hand these to the employee. They must change their password on first login.
                      Credentials are not re-served by any other endpoint.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
