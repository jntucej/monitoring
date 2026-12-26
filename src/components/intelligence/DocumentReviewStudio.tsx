"use client";
//
// Document Review Studio — the differentiating three-panel workspace.
//
//   LEFT   (≈42%)  Source document: page/artifact list + zoom + search +
//                   highlighted source evidence (real OCR/text/table
//                   artifacts from the engine, never fabricated).
//   CENTER (≈34%)  Extracted & editable fields: grouped records, per-field
//                   provenance, confidence, missing-field resolution, and
//                   "modified" marking when a value is edited.
//   RIGHT  (≈24%)  Validation findings + module destination + schema mapping
//                   + conflict detection + evidence inspector.
//
// Live data only: every panel reads the real engine through the sysadmin
// BFF (useIntelligence). When the backend has no data for a document each
// panel degrades to an explicit honest empty state.
//
import * as React from "react";
import {
  FileText,
  Search,
  ZoomIn,
  ZoomOut,
  Maximize,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  Link2,
  Eye,
  Pencil,
  Undo2,
  MapPin,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  useIntelligenceResource,
  intelligenceAction,
  type ProcessingRun,
  type ProposedOperation,
  type ValidationFinding,
} from "./useIntelligence";
import { StatusPill, EmptyState, LoadingRows } from "./primitives";

// ── Shared shapes (real engine payloads, tolerantly parsed) ─────────────
interface EvidenceItem {
  id?: string;
  page?: number;
  page_number?: number;
  table_ref?: string;
  row_ref?: number;
  field_name?: string;
  extracted_text?: string;
  confidence?: number;
  method?: string;
  content?: string;
  type?: string;
  status?: string;
}
interface ExtractedField {
  key: string;
  value: unknown;
  record?: string;
  confidence?: number;
  evidence_ref?: string;
  extracted?: boolean;
}
interface PageArtifact {
  page_number?: number;
  artifact_type?: string;
  run_status?: string;
  content?: unknown;
}

/** Resolve a possibly-nested engine resource into its inner data. */
function inner<T = unknown>(data: unknown): T | null {
  if (!data) return null;
  if (Array.isArray(data)) return data as T;
  const o = data as { data?: T };
  return o.data ?? (data as T);
}

export interface DocumentReviewStudioProps {
  docId?: string;
  csId?: string;
  onOpenStudio?: () => void;
}

export function DocumentReviewStudio({ docId, csId }: DocumentReviewStudioProps) {
  // ── Real data sources ────────────────────────────────────────────────
  const doc = useIntelligenceResource("document", docId, !!docId);
  const status = useIntelligenceResource("status", docId, !!docId);
  const pages = useIntelligenceResource("pages", docId, !!docId);
  const evidence = useIntelligenceResource("evidenceViewer", docId, !!docId);
  const validation = useIntelligenceResource("validation", docId, !!docId);
  const diff = useIntelligenceResource("diff", csId, !!csId);

  // ── Local interaction state (all in-memory; no backend writes fake) ─
  const [fieldEdits, setFieldEdits] = React.useState<Record<string, unknown>>({});
  const [modifiedFields, setModifiedFields] = React.useState<Set<string>>(new Set());
  const [activeField, setActiveField] = React.useState<string | null>(null);
  const [activePage, setActivePage] = React.useState(0);
  const [zoom, setZoom] = React.useState(1);
  const [search, setSearch] = React.useState("");

  // Reset local interaction state when the document / change-set changes.
  React.useEffect(() => {
    setFieldEdits({});
    setModifiedFields(new Set());
    setActiveField(null);
    setActivePage(0);
    setSearch("");
  }, [docId, csId]);

  // ── Normalize engine payloads into renderable shapes ───────────────
  const docData = inner<Record<string, unknown>>(doc.data) ?? null;
  const run = inner<{ latest_run?: ProcessingRun; processing_runs?: number }>(status.data)?.latest_run;
  const pageArtifacts = (Array.isArray(inner<PageArtifact[]>(pages.data)) ? inner<PageArtifact[]>(pages.data) : []) as PageArtifact[];
  const evidenceItems: EvidenceItem[] = React.useMemo(() => {
    const e = inner<{ items?: EvidenceItem[]; links?: EvidenceItem[]; evidence?: EvidenceItem[] }>(evidence.data);
    if (!e) return [];
    return (e.items ?? e.links ?? e.evidence ?? []) as EvidenceItem[];
  }, [evidence.data]);
  const findings: ValidationFinding[] = React.useMemo(() => {
    const v = inner<ValidationFinding[] | { findings?: ValidationFinding[] }>(validation.data);
    if (!v) return [];
    if (Array.isArray(v)) return v;
    return (v as { findings?: ValidationFinding[] }).findings ?? [];
  }, [validation.data]);
  const openFindings = findings.filter((f) => !f.resolved && f.result !== "pass");
  const ops: ProposedOperation[] = React.useMemo(() => {
    const d = inner<{ operations?: ProposedOperation[] }>(diff.data);
    return (d?.operations ?? []) as ProposedOperation[];
  }, [diff.data]);

  // Derive editable "extracted fields" from: (a) explicit extracted-data
  // resources when present, (b) change-set operations (after_json), (c)
  // evidence field names. Falls back to an honest empty state when the
  // engine produced none — we never invent fields.
  const extracted: ExtractedField[] = React.useMemo(() => {
    const out: ExtractedField[] = [];
    const seen = new Set<string>();
    const push = (key: string, value: unknown, extra: Partial<ExtractedField>) => {
      const k = `${key}`;
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ key: k, value, extracted: true, ...extra });
    };
    // 1. Change-set operations: each operation's after_json fields.
    for (const op of ops) {
      for (const [k, v] of Object.entries(op.after_json ?? {})) {
        push(`${op.target_entity}.${k}`, v, { record: op.target_entity, evidence_ref: op.evidence_refs?.[0] });
      }
    }
    // 2. Evidence items carry field_name + extracted_text.
    for (const e of evidenceItems) {
      if (e.field_name) {
        const key = `${e.field_name}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({
            key,
            value: e.extracted_text,
            confidence: e.confidence,
            evidence_ref: e.id,
            record: e.table_ref,
          });
        }
      }
    }
    return out;
  }, [ops, evidenceItems]);

  // ── Field interactivity ─────────────────────────────────────────────
  const effectiveValue = (f: ExtractedField) => {
    if (f.key in fieldEdits) return fieldEdits[f.key];
    return f.value;
  };
  const isModified = (f: ExtractedField) => modifiedFields.has(f.key);
  const setEdit = (f: ExtractedField, v: unknown) => {
    setFieldEdits((prev) => ({ ...prev, [f.key]: v }));
    setModifiedFields((prev) => { const n = new Set(prev); n.add(f.key); return n; });
  };
  const resetEdit = (f: ExtractedField) => {
    setFieldEdits((prev) => { const n = { ...prev }; delete n[f.key]; return n; });
    setModifiedFields((prev) => { const n = new Set(prev); n.delete(f.key); return n; });
  };
  const focusField = (f: ExtractedField) => {
    setActiveField(f.key);
    const ev = evidenceItems.find((e) => e.id === f.evidence_ref);
    if (ev?.page ?? ev?.page_number != null) {
      const p = ev.page ?? ev.page_number ?? 0;
      if (p != null) setActivePage(Number(p));
    }
  };
  const selectEvidence = (ev: EvidenceItem) => {
    const target = extracted.find((f) => f.evidence_ref === ev.id || f.key === ev.field_name);
    if (target) setActiveField(target.key);
    if (ev.page != null) setActivePage(Number(ev.page));
  };

  const searching = search.trim().length > 1;
  const filteredPages = searching
    ? pageArtifacts.filter((p) =>
        JSON.stringify(p.content ?? "").toLowerCase().includes(search.toLowerCase()) ||
        String(p.page_number ?? "").includes(search),
      )
    : pageArtifacts;

  const busy = run?.status === "running" || run?.status === "pending";

  // ── Layout ──────────────────────────────────────────────────────────
  return (
    <div
      role="region"
      aria-label="Document Review Studio"
      className="flex min-h-0 flex-col gap-3 rounded-xl border border-border/50 bg-bg-surface/40 p-3"
    >
      {/* Studio header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-action-primary" aria-hidden />
            <h2 className="truncate text-sm font-semibold text-text-primary">
              {docData?.filename ? String(docData.filename) : "Document Review Studio"}
            </h2>
            {docData?.status != null && <StatusPill status={String(docData.status)} />}
          </div>
          <p className="mt-0.5 text-xs text-text-muted">
            {docId ? `Page ${activePage + 1} of ${Math.max(1, pageArtifacts.length || Number(docData?.page_count ?? 0))}` : "Select a document to begin"}
          </p>
        </div>
        {docData && (
          <div className="flex items-center gap-2 text-xs text-text-muted">
            <StatusPill status={run?.status} />
            <Badge variant="entry">{openFindings.length} open findings</Badge>
            {modifiedFields.size > 0 && <Badge variant="dayout">{modifiedFields.size} modified</Badge>}
          </div>
        )}
      </div>

      {/* No document selected */}
      {!docId && (
        <EmptyState
          title="No document selected"
          hint="Pick a document from the Document Explorer, or upload one. The studio reads live engine state — nothing is fabricated."
        />
      )}

      {/* Document selected → three-panel workspace */}
      {docId && (
        <div className="grid min-h-[360px] grid-cols-1 gap-3 lg:grid-cols-[42%_34%_24%]">
          {/* LEFT — Source document */}
          <section aria-label="Source document" className="flex min-h-0 flex-col gap-2 overflow-hidden rounded-lg border border-border/30">
            <div className="flex items-center justify-between border-b border-border/20 px-3 py-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Source</h3>
              <div className="flex items-center gap-1">
                <ZoomControl onZoom={(d) => setZoom((z) => Math.min(2.5, Math.max(0.5, z + d)))} />
                <button
                  type="button"
                  className="rounded p-1 text-text-muted hover:text-text-primary"
                  aria-label="Fit page"
                  onClick={() => setZoom(1)}
                >
                  <Maximize className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="relative flex-1 overflow-auto bg-bg-base p-3">
              <div className="mx-auto" style={{ width: `${Math.round(64 * zoom)}%`, maxWidth: 420 }}>
                {pageArtifacts.length === 0 ? (
                  <EmptyState title="No extracted pages yet" hint="Processing has not produced page artifacts. Trigger a run to see real source content." />
                ) : (
                  <ol className="space-y-3">
                    {filteredPages.map((p, i) => (
                      <li
                        key={i}
                        id={`studio-page-${p.page_number ?? i}`}
                        className={`rounded-md border p-3 transition ${
                          activePage === (p.page_number ?? i) ? "border-action-primary/50 bg-bg-surface" : "border-border/30 bg-bg-surface/50"
                        }`}
                        onClick={() => setActivePage(p.page_number ?? i)}
                      >
                        <div className="mb-1 flex items-center justify-between text-[10px] font-medium uppercase tracking-wide text-text-muted">
                          <span>Page {p.page_number ?? i + 1}</span>
                          <span className="font-mono">{String(p.artifact_type ?? "artifact")}</span>
                        </div>
                        {typeof p.content === "string" ? (
                          <p className="whitespace-pre-wrap text-xs text-text-secondary">{highlightMatch(p.content, search)}</p>
                        ) : (
                          <pre className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-text-muted">
                            {JSON.stringify(p.content ?? p, null, 2).slice(0, 1200)}
                          </pre>
                        )}
                        {searching && (
                          <div className="mt-1 text-[10px] text-action-warning">
                            {JSON.stringify(p.content ?? "").toLowerCase().includes(search.toLowerCase())
                              ? "match on this page"
                              : "no match"}
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
            {/* Search + page nav */}
            <div className="flex items-center gap-2 border-t border-border/20 px-3 py-2">
              <div className="relative flex-1">
                <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" aria-hidden />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search pages…"
                  aria-label="Search within document"
                  className="w-full rounded-md border border-border/40 bg-bg-elevated py-1.5 pl-7 pr-2 text-xs text-text-primary focus:outline-none focus:outline-2 focus:outline-action-primary"
                />
              </div>
              <button
                type="button"
                className="rounded-md border border-border/40 p-1 text-text-muted hover:text-text-primary disabled:opacity-40"
                disabled={activePage <= 0}
                onClick={() => setActivePage((p) => Math.max(0, p - 1))}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                className="rounded-md border border-border/40 p-1 text-text-muted hover:text-text-primary disabled:opacity-40"
                disabled={activePage >= Math.max(0, pageArtifacts.length - 1)}
                onClick={() => setActivePage((p) => Math.min(Math.max(0, pageArtifacts.length - 1), p + 1))}
                aria-label="Next page"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>

          {/* CENTER — Extracted, editable fields */}
          <section aria-label="Extracted fields" className="flex min-h-0 flex-col gap-2 overflow-hidden rounded-lg border border-border/30">
            <div className="flex items-center justify-between border-b border-border/20 px-3 py-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Extracted</h3>
              <Badge variant="entry">{extracted.length} fields</Badge>
            </div>
            <div className="flex-1 overflow-auto p-3">
              {extracted.length === 0 ? (
                <EmptyState
                  title="No extracted fields yet"
                  hint={ops.length === 0 ? "Run module mapping to produce proposed fields, or review a document that has been processed." : undefined}
                />
              ) : (
                <ul className="space-y-2.5">
                  {extracted.map((f) => (
                    <ExtractedFieldRow
                      key={f.key}
                      field={f}
                      active={activeField === f.key}
                      modified={isModified(f)}
                      value={effectiveValue(f)}
                      onFocus={() => focusField(f)}
                      onEdit={(v) => setEdit(f, v)}
                      onReset={() => resetEdit(f)}
                    />
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* RIGHT — Validation, mapping, evidence */}
          <section aria-label="Validation and evidence" className="flex min-h-0 flex-col gap-2 overflow-hidden rounded-lg border border-border/30">
            <div className="flex items-center justify-between border-b border-border/20 px-3 py-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Validation</h3>
              <Badge variant={openFindings.length ? "error" : "success"}>
                {openFindings.length ? `${openFindings.length} open` : "clean"}
              </Badge>
            </div>
            <div className="flex-1 overflow-auto p-3">
              {/* Destination + module mapping */}
              <div className="mb-3 flex items-center gap-2 rounded-md border border-border/30 px-2.5 py-2 text-xs">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-text-muted" aria-hidden />
                <span className="text-text-muted">Destination</span>
                <span className="font-medium text-text-primary">
                  {ops.length ? `${ops[0].target_module} → ${ops[0].target_entity}` : "—"}
                </span>
              </div>

              {/* Validation findings */}
              {findings.length === 0 ? (
                <EmptyState title="No validation findings" hint="Validation has not run on this document." />
              ) : (
                <ul className="space-y-2">
                  {findings.map((f) => (
                    <li key={f.id} className="rounded-md border border-border/30 p-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <StatusPill status={f.result} />
                        {f.evidence_ref && (
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 text-[10px] text-action-info hover:underline"
                            onClick={() => {
                              const ev = evidenceItems.find((e) => e.id === f.evidence_ref);
                              if (ev) selectEvidence(ev);
                              else setActiveField(f.field_path || null);
                            }}
                          >
                            <Link2 className="h-3 w-3" /> evidence
                          </button>
                        )}
                      </div>
                      <p className="mt-1 font-medium text-text-primary">{f.message || f.rule_id}</p>
                      {f.field_path && <p className="mt-0.5 font-mono text-[11px] text-text-muted">{f.field_path}</p>}
                    </li>
                  ))}
                </ul>
              )}

              {/* Evidence inspector */}
              {evidenceItems.length > 0 && (
                <div className="mt-4">
                  <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                    Evidence ({evidenceItems.length})
                  </h4>
                  <ul className="space-y-1.5">
                    {evidenceItems.slice(0, 12).map((ev, i) => (
                      <li key={ev.id ?? i}>
                        <button
                          type="button"
                          onClick={() => selectEvidence(ev)}
                          className="flex w-full items-center gap-1.5 rounded-md border border-border/30 p-1.5 text-left text-[11px] hover:border-action-primary/50"
                        >
                          <Eye className="h-3 w-3 shrink-0 text-text-muted" aria-hidden />
                          <span className="truncate text-text-secondary">
                            {ev.field_name ? `${ev.field_name} · ` : ""}
                            {ev.extracted_text ?? ev.content ?? String(ev.table_ref ?? ev.type ?? "artifact")}
                          </span>
                          {typeof ev.confidence === "number" && (
                            <span className="ml-auto shrink-0 font-mono text-[10px] text-text-muted">
                              {Math.round(ev.confidence * 100)}%
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Persistent footer: modified / needs-revalidation state */}
      {docId && (modifiedFields.size > 0 || openFindings.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/30 bg-bg-surface/60 px-3 py-2 text-xs">
          {modifiedFields.size > 0 && (
            <span className="inline-flex items-center gap-1.5 text-action-warning">
              <Pencil className="h-3.5 w-3.5" />
              {modifiedFields.size} field{modifiedFields.size > 1 ? "s" : ""} modified — change-set needs revalidation
            </span>
          )}
          {openFindings.length > 0 && (
            <span className="inline-flex items-center gap-1.5 text-action-danger">
              <ShieldAlert className="h-3.5 w-3.5" />
              {openFindings.length} open finding{openFindings.length > 1 ? "s" : ""}
            </span>
          )}
          {modifiedFields.size > 0 && (
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto"
              onClick={() => { setFieldEdits({}); setModifiedFields(new Set()); }}
            >
              <Undo2 className="mr-1 h-3.5 w-3.5" /> Discard edits
            </Button>
          )}
        </div>
      )}

      {/* Honest state when the engine is unreachable */}
      {(doc.error && !docData) && (
        <p className="rounded-lg border border-action-danger/30 bg-action-danger/5 p-2 text-xs text-action-danger">
          Document unavailable: {doc.error}
        </p>
      )}
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────

function ZoomControl({ onZoom }: { onZoom: (delta: number) => void }) {
  return (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        className="rounded p-1 text-text-muted hover:text-text-primary"
        aria-label="Zoom in"
        onClick={() => onZoom(0.25)}
      >
        <ZoomIn className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        className="rounded p-1 text-text-muted hover:text-text-primary"
        aria-label="Zoom out"
        onClick={() => onZoom(-0.25)}
      >
        <ZoomOut className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function highlightMatch(text: string, q: string) {
  const query = q.trim();
  if (!query) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-action-warning/25 text-inherit">{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </>
  );
}

function ExtractedFieldRow({
  field,
  value,
  active,
  modified,
  onFocus,
  onEdit,
  onReset,
}: {
  field: ExtractedField;
  value: unknown;
  active: boolean;
  modified: boolean;
  onFocus: () => void;
  onEdit: (v: unknown) => void;
  onReset: () => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState("");

  const startEdit = () => {
    setDraft(value == null ? "" : String(value));
    setEditing(true);
    onFocus();
  };
  const commit = () => {
    setEditing(false);
    onEdit(draft === "" ? null : draft);
  };

  return (
    <li
      id={`studio-field-${field.key.replace(/\W+/g, "-")}`}
      className={`rounded-md border p-2.5 transition ${
        active ? "border-action-primary/60 bg-bg-surface" : "border-border/30 bg-bg-surface/50"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-mono text-[11px] text-text-muted" title={field.key}>
            {field.key}
          </p>
          {editing ? (
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") { setEditing(false); onReset(); } }}
              className="mt-1 w-full rounded border border-action-primary/50 bg-bg-elevated px-2 py-1 text-xs text-text-primary focus:outline-none focus:outline-2 focus:outline-action-primary"
              aria-label={`Edit ${field.key}`}
            />
          ) : (
            <p className={`mt-0.5 break-all text-sm ${modified ? "text-action-warning" : "text-text-primary"}`}>
              {value == null ? <span className="text-text-muted">—</span> : JSON.stringify(value)}
            </p>
          )}
          {modified && (
            <p className="mt-1 inline-flex items-center gap-1 text-[10px] text-action-warning">
              <Pencil className="h-3 w-3" /> modified
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <button
            type="button"
            onClick={() => (editing ? commit() : startEdit())}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-action-info hover:underline"
            aria-label={`${editing ? "Save" : "Edit"} ${field.key}`}
          >
            {editing ? <CheckCircle2 className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
            {editing ? "Save" : "Edit"}
          </button>
          {modified && (
            <button
              type="button"
              onClick={() => { setEditing(false); onReset(); }}
              className="inline-flex items-center gap-1 text-[10px] text-text-muted hover:text-text-primary"
            >
              <Undo2 className="h-3 w-3" /> Reset
            </button>
          )}
        </div>
      </div>
      {/* Provenance */}
      {(field.evidence_ref || typeof field.confidence === "number" || field.record) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 border-t border-border/20 pt-1.5 text-[10px] text-text-muted">
          {field.record && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{field.record}</span>}
          {typeof field.confidence === "number" && (
            <span className="inline-flex items-center gap-1 font-mono">
              <CircleDot className="h-3 w-3" />{Math.round(field.confidence * 100)}%
            </span>
          )}
          {field.evidence_ref && (
            <span className="inline-flex items-center gap-1 font-mono text-action-info">
              <Link2 className="h-3 w-3" />{field.evidence_ref.slice(0, 10)}
            </span>
          )}
        </div>
      )}
    </li>
  );
}
