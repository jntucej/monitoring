"use client";
//
// Intelligence Center — BFF data-access layer.
//
// Every call goes through the sysadmin-gated /api/sysadmin/intelligence BFF,
// which proxies to the UniversityOS Document Intelligence Engine. No mock
// records, no fabricated progress: a panel that has no live data shows an
// explicit "unavailable / nothing yet" state instead of invented values.
//
// Document content is treated as untrusted input (spec §18): nothing here
// executes or interprets extracted text as policy; it only renders data
// returned by the engine.

import { useCallback, useEffect, useState } from "react";

// ── Types (mirrored from universityos/services/document_intelligence/contracts.py) ──
export type DocumentStatus =
  | "uploaded" | "quarantined" | "accepted" | "queued" | "processing"
  | "needs_review" | "blocked" | "failed" | "preview_ready" | "awaiting_approval"
  | "approved" | "execution_queued" | "executing" | "partial_failure"
  | "execution_failed" | "verifying" | "reconciliation_required"
  | "completed" | "rejected" | "changes_requested";

export type StageKey =
  | "security_check" | "text_extraction" | "llm_understanding"
  | "schema_mapping" | "validation" | "preview_generation";

export interface ProcessingRun {
  id: string;
  document_id: string;
  run_number: number;
  status: string;
  stages: Record<string, { status: string; detail?: string; [k: string]: unknown }>;
  error_code?: string | null;
  started_at: string;
  completed_at?: string | null;
  correlation_id?: string;
}

export interface ValidationFinding {
  id: string;
  rule_id: string;
  severity: "info" | "warning" | "error" | "critical";
  field_path: string;
  result: "pass" | "fail" | "warn";
  message: string;
  evidence_ref?: string | null;
  resolved?: boolean;
  actual_value?: unknown;
  expected_value?: unknown;
}

export interface ProposedOperation {
  id: string;
  target_module: string;
  target_entity: string;
  operation_type: "create" | "update" | "delete";
  target_id?: string | null;
  before_json?: Record<string, unknown> | null;
  after_json: Record<string, unknown>;
  evidence_refs: string[];
  validation_status: string;
  conflict_status: string;
  execution_eligibility: string;
  risk_level: "low" | "medium" | "high";
  status: string;
  source_intent?: string | null;
}

export interface ChangeSet {
  id: string;
  document_id?: string;
  status: string;
  operations: ProposedOperation[];
  [k: string]: unknown;
}

export interface Envelope<T = unknown> {
  success?: boolean;
  data?: T;
  error?: { code: string; message: string };
  message?: string;
}

export type IntelligenceResource =
  | "documents" | "document" | "status" | "pages" | "history"
  | "events" | "evidence" | "validation" | "evidenceViewer"
  | "changeSets" | "changeSet" | "diff"
  | "approvals" | "execution" | "executionResults" | "modules"
  | "policies" | "providers" | "audit" | "metrics";

async function jfetch<T>(url: string, init?: RequestInit): Promise<Envelope<T>> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const text = await res.text();
  let parsed: Envelope<T> | null = null;
  try { parsed = text ? (JSON.parse(text) as Envelope<T>) : null; } catch { parsed = null; }
  if (!res.ok || !parsed || parsed.success === false) {
    const msg = parsed?.error?.message || parsed?.message || `HTTP ${res.status}`;
    return { success: false, data: undefined, error: { code: "DI_ERROR", message: msg } };
  }
  return parsed;
}

/** Read a real DI resource through the sysadmin BFF. */
export function useIntelligenceResource(
  resource: IntelligenceResource,
  id?: string,
  enabled = true,
) {
  const [data, setData] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);

  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    const q = new URLSearchParams({ resource });
    if (id) q.set("id", id);
    const env = await jfetch(`/api/sysadmin/intelligence?${q.toString()}`);
    if (env.success) {
      setData((env.data as { data?: unknown } | undefined)?.data ?? env.data ?? null);
    } else {
      setError(env.error?.message ?? "request failed");
    }
    setLoading(false);
  }, [resource, id, enabled]);

  useEffect(() => { void load(); }, [load]);
  return { data, error, loading, reload: load };
}

/** Fire a real write-side DI action through the sysadmin BFF. */
export async function intelligenceAction(
  action: string,
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; code?: string; message?: string; data?: unknown }> {
  const env = await jfetch("/api/sysadmin/intelligence/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...payload }),
  });
  if (env.success) return { ok: true, data: env.data };
  return { ok: false, code: env.error?.code, message: env.error?.message };
}
/** Upload a document (multipart) and get the engine's real receipt. */
export async function intelligenceUpload(
  file: File,
  context?: string,
): Promise<{ ok: boolean; code?: string; message?: string; data?: unknown }> {
  const form = new FormData();
  form.append("file", file);
  form.append("action", "upload");
  if (context) form.append("context", context);
  const env = await jfetch("/api/sysadmin/intelligence/actions", {
    method: "POST",
    body: form,
  });
  if (env.success) return { ok: true, data: env.data };
  return { ok: false, code: env.error?.code, message: env.error?.message };
}
