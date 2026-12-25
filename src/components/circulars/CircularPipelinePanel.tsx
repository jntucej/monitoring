"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface PreviewData {
  fields: {
    title: string;
    circular_no: string | null;
    issued_by: string | null;
    effective_date: string | null;
    deadline: string | null;
    summary: string;
    action_required: boolean;
  };
  targets: {
    roles: string[];
    personas: string[];
    departments: string[];
    hostel_blocks: string[];
    confidence: number;
    rationale: string[];
    estimated_headcount: number;
  };
}

interface CircularRow {
  id: string;
  title: string;
  circular_no: string | null;
  deadline: string | null;
  status: string;
  requested_by_role: string;
  requester_name: string | null;
  share_token: string | null;
  classified_targets: { estimated_headcount?: number; roles?: string[]; departments?: string[] };
}

interface ComplianceData {
  circular_id: string;
  title: string;
  delivered: number;
  viewed: number;
  noted: number;
}

export function CircularPipelinePanel({ canApprove = false }: { canApprove?: boolean }) {
  const [rawText, setRawText] = useState("");
  const [fileBase64, setFileBase64] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileTooLarge, setFileTooLarge] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [title, setTitle] = useState("");
  const [deadline, setDeadline] = useState("");
  const [roles, setRoles] = useState<string[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [branchOptions, setBranchOptions] = useState<string[]>([]);
  const [branchOptionsLoaded, setBranchOptionsLoaded] = useState(false);
  const [circulars, setCirculars] = useState<CircularRow[]>([]);
  const [compliance, setCompliance] = useState<Record<string, ComplianceData>>({});

  const load = useCallback(() => {
    fetch("/api/circulars")
      .then((r) => r.json())
      .then((j) => {
        const list: CircularRow[] = j?.data?.circulars ?? [];
        setCirculars(list);
        for (const c of list.filter((x) => x.status === "published").slice(0, 5)) {
          fetch(`/api/circulars/${c.id}/compliance`)
            .then((res) => res.json())
            .then((cj) => {
              if (cj?.data) setCompliance((prev) => ({ ...prev, [c.id]: cj.data }));
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    // Live branch list — primary: academic catalogs. Fallback: DB departments
    // (new branches appear automatically). Never hardcode the list.
    fetch("/api/academic/catalogs")
      .then((r) => r.json())
      .then((j) => {
        const list = (j?.data?.branches ?? []).map((b: { short_name: string }) => b.short_name);
        if (list.length > 0) {
          setBranchOptions(list);
          setBranchOptionsLoaded(true);
        } else {
          // Fall back to the live department codes.
          fetch("/api/admin/categories")
            .then((cr) => cr.json())
            .then((cj) => {
              const depts = (cj?.data?.departments ?? []).map((d: { code: string }) => d.code);
              setBranchOptions(depts);
              setBranchOptionsLoaded(true);
            })
            .catch(() => setBranchOptionsLoaded(true));
        }
      })
      .catch(() => setBranchOptionsLoaded(true));
  }, [load]);

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setOcrError(null);
    // 12 MB cap: base64 payload goes through a JSON body; keep it bounded.
    if (file.size > 12 * 1024 * 1024) {
      setFileBase64(null);
      setFileTooLarge(true);
      setOcrError("File is over 12 MB — please reduce the size (e.g. fewer pages) and re-scan.");
      e.target.value = "";
      return;
    }
    setFileTooLarge(false);
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result ?? "");
      const b64 = res.includes(",") ? res.split(",")[1] : res;
      setFileBase64(b64);
    };
    reader.readAsDataURL(file);
  }

  async function runOcrClassify(e: React.FormEvent) {
    e.preventDefault();
    if ((!rawText.trim() && !fileBase64) || ocrBusy) return;
    setOcrBusy(true);
    setOcrError(null);
    try {
      const r = await fetch("/api/circulars/ocr-classify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          raw_text: rawText,
          base64: fileBase64,
          attachment_url: attachmentUrl || null,
        }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.data) {
        setOcrError(j?.error?.message ?? "OCR/classify request failed — check the file and try again.");
        return;
      }
      setPreview(j.data);
      setTitle(j.data.fields.title);
      setDeadline(j.data.fields.deadline ?? "");
      setRoles(j.data.targets.roles ?? []);
      setDepartments(j.data.targets.departments ?? []);
    } catch {
      setOcrError("Could not reach the OCR service — try again in a moment.");
    } finally {
      setOcrBusy(false);
    }
  }

  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  async function submitForApproval() {
    if (!preview || submitBusy) return;
    setSubmitBusy(true);
    setSubmitError(null);
    try {
      const r = await fetch("/api/circulars", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title || preview.fields.title,
          circular_no: preview.fields.circular_no,
          issued_by: preview.fields.issued_by,
          effective_date: preview.fields.effective_date,
          deadline: deadline || null,
          summary: preview.fields.summary,
          raw_ocr_text: rawText,
          attachment_url: attachmentUrl || null,
          action_required: preview.fields.action_required,
          classified_targets: { ...preview.targets, roles, departments },
        }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) {
        setSubmitError(j?.error?.message ?? "Submit failed — the circular was not sent for approval.");
        return;
      }
      setPreview(null);
      setRawText("");
      setFileBase64(null);
      setFileName(null);
      load();
    } catch {
      setSubmitError("Could not reach the server — try again.");
    } finally {
      setSubmitBusy(false);
    }
  }

  async function decide(id: string, action: "approve" | "reject" | "request_revision" | "withdraw") {
    await fetch(`/api/circulars/${id}/decide`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    load();
  }

  async function sendReminder(id: string) {
    await fetch(`/api/circulars/${id}/remind`, { method: "POST" });
  }

  function toggleItem(list: string[], setList: (v: string[]) => void, val: string) {
    setList(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  }

  return (
    <div className="space-y-6">
      <form onSubmit={runOcrClassify} className="space-y-3">
        <h2 className="text-sm font-semibold text-text-primary">
          1. Scan / Paste Circular Text (OCR & Target Classification)
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="file"
            accept=".pdf,image/*"
            onChange={onFileChange}
            disabled={ocrBusy}
            className="text-xs text-text-primary"
          />
          {fileName && <span className="text-xs text-text-muted">{fileName}</span>}
          {fileTooLarge && (
            <button
              type="button"
              onClick={() => {
                setFileBase64(null);
                setFileName(null);
                setFileTooLarge(false);
                setOcrError(null);
              }}
              className="text-xs text-action-warning underline min-h-[44px] inline-flex items-center"
            >
              Clear file
            </button>
          )}
        </div>
        {ocrError && (
          <p className="rounded-md border border-action-warning/30 bg-action-warning/10 px-2 py-1 text-xs text-action-warning">
            {ocrError}
          </p>
        )}
        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Or paste OCR text from circular scan/PDF (e.g. Circular No: JNTUH/2026/14 — Mandatory for 3rd Year CSE & IT hostellers. Deadline: 2026-11-28)"
          className="w-full border-b border-border py-2 text-sm text-text-primary"
          rows={4}
        />
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={attachmentUrl}
            onChange={(e) => setAttachmentUrl(e.target.value)}
            placeholder="Optional PDF / scan URL"
            className="flex-1 border-b border-border py-1.5 text-xs text-text-primary"
          />
          <button type="submit" disabled={ocrBusy} className="bg-action-primary px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
            {ocrBusy ? "Scanning…" : "Run OCR & Classify"}
          </button>
        </div>
      </form>

      {preview && (
        <div className="space-y-3 pt-4">
          <h2 className="text-sm font-semibold text-text-primary">
            2. Review Extracted Values & Classified Audience (~{preview.targets.estimated_headcount} recipients,{" "}
            {Math.round(preview.targets.confidence * 100)}% confidence)
          </h2>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="border-b border-border py-1 text-sm text-text-primary"
            />
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="border-b border-border py-1 text-sm text-text-primary"
            />
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {["student", "faculty", "hod", "guardian", "staff", "worker"].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => toggleItem(roles, setRoles, r)}
                className={`px-2 py-1 ${
                  roles.includes(r) ? "bg-action-primary text-white" : "bg-bg-surface text-text-primary"
                }`}
              >
                {r}
              </button>
            ))}
            {branchOptions.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => toggleItem(departments, setDepartments, d)}
                className={`px-2 py-1 ${
                  departments.includes(d) ? "bg-action-primary text-white" : "bg-bg-surface text-text-primary"
                }`}
              >
                {d}
              </button>
            ))}
            {branchOptionsLoaded && branchOptions.length === 0 && (
              <span className="text-xs text-text-muted">
                No branches configured yet.
              </span>
            )}
          </div>
          <div className="text-xs text-text-muted">
            Rationale: {preview.targets.rationale.join(" • ")}
          </div>
          <button
            type="button"
            onClick={submitForApproval}
            disabled={submitBusy}
            className="bg-action-primary px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50 min-h-[44px] inline-flex items-center justify-center"
          >
            {submitBusy ? "Submitting…" : "Submit for Principal Approval"}
          </button>
          {submitError && (
            <p className="rounded-md border border-action-warning/30 bg-action-warning/10 px-2 py-1 text-xs text-action-warning">
              {submitError}
            </p>
          )}
        </div>
      )}

      <div className="space-y-2 pt-4">
        <h2 className="text-sm font-semibold text-text-primary">
          3. Approval Queue & Noted Compliance ({circulars.length})
        </h2>
        <div className="divide-y divide-border">
          {circulars.map((c) => {
            const comp = compliance[c.id];
            return (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm text-text-primary">
                <div>
                  <div className="flex items-center gap-2">
                    <strong>{c.title}</strong> ({c.status})
                    <Link
                      href={`/admin/circulars/${c.id}`}
                      className="text-[11px] font-medium text-action-primary hover:underline"
                    >
                      View details
                    </Link>
                  </div>
                  <div className="text-xs text-text-muted">
                    By {c.requester_name ?? c.requested_by_role} • Est. {c.classified_targets?.estimated_headcount ?? 0}
                    {comp ? ` • Delivered: ${comp.delivered}, Viewed: ${comp.viewed}, Noted: ${comp.noted}` : ""}
                  </div>
                </div>
                {canApprove && (c.status === "pending_principal" || c.status === "pending_vp") && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => decide(c.id, "approve")}
                      className="bg-action-primary px-3 py-1 text-xs font-semibold text-white"
                    >
                      Approve & Publish
                    </button>
                    <button
                      type="button"
                      onClick={() => decide(c.id, "request_revision")}
                      className="px-2 py-1 text-xs text-text-primary underline"
                    >
                      Return for Revision
                    </button>
                    <button
                      type="button"
                      onClick={() => decide(c.id, "reject")}
                      className="px-2 py-1 text-xs text-destructive underline"
                    >
                      Reject
                    </button>
                  </div>
                )}
                {c.status === "published" && (
                  <div className="flex flex-wrap gap-2">
                    {c.share_token && (
                      <a
                        href={`/circulars/share/${c.share_token}`}
                        className="px-2 py-1 text-xs text-text-primary underline"
                      >
                        Share Card
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => sendReminder(c.id)}
                      className="px-2 py-1 text-xs text-primary underline"
                    >
                      Remind Un-noted
                    </button>
                    {canApprove && (
                      <button
                        type="button"
                        onClick={() => decide(c.id, "withdraw")}
                        className="px-2 py-1 text-xs text-destructive underline"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
