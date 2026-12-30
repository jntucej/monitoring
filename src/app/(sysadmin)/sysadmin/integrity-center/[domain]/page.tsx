"use client";

// /sysadmin/integrity-center/[domain] — one domain workbench, registry-driven.
// Records · Issues · Owners · History + record drill-down with relationship
// statuses, verify, and the link to the EXISTING correction page.
// No data mutation happens here — corrections go to the domain's own
// configuration page via its existing APIs (spec §9).

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getAuthHeaders } from "@/lib/utils";
import { DOMAINS, type DomainId } from "@/lib/integrity/domains";

type Tab = "issues" | "records" | "tables" | "owners" | "history";

interface IssueRow {
  id: string;
  rule: string;
  entity_type: string;
  entity_id: string;
  severity: string;
  status: string;
  owner_role: string | null;
  owner_scope: string | null;
  detected_source: string;
  last_detected_at: string;
  evidence: string;
}

async function get<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: getAuthHeaders(),
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.data as T) ?? null;
  } catch {
    return null;
  }
}

export default function DomainWorkbenchPage() {
  const params = useParams<{ domain: string }>();
  const domain = DOMAINS[params.domain as DomainId];
  const [tab, setTab] = useState<Tab>("issues");
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [issues, setIssues] = useState<IssueRow[]>([]);
  const [issueTotal, setIssueTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<Record<string, unknown>[]>([]);
  const [tables, setTables] = useState<Record<string, unknown>[]>([]);
  const [owners, setOwners] = useState<Record<string, unknown> | null>(null);
  const [history, setHistory] = useState<Record<string, unknown>[]>([]);
  const [record, setRecord] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [verifyResult, setVerifyResult] = useState<Record<string, unknown> | null>(null);
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    if (!domain) return;
    get<Record<string, unknown>>(`/api/integrity/${domain.id}/summary`).then(setSummary);
    get<Record<string, unknown>>(`/api/integrity/${domain.id}/owners`).then(setOwners);
  }, [domain?.id]);

  useEffect(() => {
    if (!domain) return;
    get<{ issues: IssueRow[]; total: number }>(
      `/api/integrity/${domain.id}/issues?page=${page}&limit=50`,
    ).then((r) => {
      if (r) {
        setIssues(r.issues);
        setIssueTotal(r.total);
      }
    });
  }, [domain?.id, page]);

  useEffect(() => {
    if (!domain || tab !== "records") return;
    get<{ records: Record<string, unknown>[] }>(`/api/integrity/${domain.id}/records?limit=100`)
      .then((r) => r && setRecords(r.records));
  }, [domain?.id, tab]);

  useEffect(() => {
    if (!domain || tab !== "tables") return;
    get<{ tables: Record<string, unknown>[] }>(`/api/integrity/${domain.id}/tables`)
      .then((r) => r && setTables(r.tables));
  }, [domain?.id, tab]);

  useEffect(() => {
    if (!domain || tab !== "history" || !record) return;
    get<{ events: Record<string, unknown>[] }>(
      `/api/integrity/${domain.id}/history?record=${record}&limit=50`,
    ).then((r) => r && setHistory(r.events));
  }, [domain?.id, tab, record]);

  const openRecord = useCallback(
    async (entityId: string) => {
      if (!domain) return;
      setRecord(entityId);
      setVerifyResult(null);
      const d = await get<Record<string, unknown>>(
        `/api/integrity/${domain.id}/details?record=${entityId}&include=relationships,issues,history`,
      );
      setDetail(d);
    },
    [domain?.id],
  );

  const runVerify = useCallback(async () => {
    if (!domain || !record) return;
    setScanning(true);
    try {
      const res = await fetch(`/api/integrity/${domain.id}/verify?record=${record}`, {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
      });
      const json = await res.json().catch(() => null);
      setVerifyResult((json?.data as Record<string, unknown>) ?? null);
      // Refresh the drill-down after the re-run.
      await openRecord(record);
    } finally {
      setScanning(false);
    }
  }, [domain?.id, record, openRecord]);

  const runScan = useCallback(async () => {
    if (!domain) return;
    setScanning(true);
    const res = await fetch(`/api/integrity/${domain.id}/scan`, {
      method: "POST",
      headers: getAuthHeaders(),
      credentials: "include",
    });
    await res.json().catch(() => null);
    setScanning(false);
    // refresh data
    get<Record<string, unknown>>(`/api/integrity/${domain.id}/summary`).then(setSummary);
    get<{ issues: IssueRow[]; total: number }>(`/api/integrity/${domain.id}/issues?page=${page}&limit=50`).then(
      (r) => {
        if (r) {
          setIssues(r.issues);
          setIssueTotal(r.total);
        }
      },
    );
  }, [domain?.id, page]);

  const notFound = useMemo(() => !domain, [domain]);
  if (notFound) {
    return (
      <div className="p-6 text-sm text-text-muted">
        Unknown integrity domain. <Link className="text-action-primary" href="/sysadmin/integrity-center">Back to center</Link>
      </div>
    );
  }

  const correctionHref = (entityId: string, rule?: string) => domain.correctionHref(entityId, rule);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs text-text-muted">
            <Link href="/sysadmin/integrity-center" className="text-action-primary">
              Integrity Center
            </Link>{" "}
            / {domain.label}
          </div>
          <h1 className="text-xl font-bold text-text-primary">{domain.label} workbench</h1>
          <p className="text-sm text-text-muted">{domain.description}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={scanning}
            onClick={runScan}
            className="rounded border border-border bg-bg-surface px-3 py-1.5 text-sm disabled:opacity-50"
          >
            {scanning ? "Scanning…" : "Run scan"}
          </button>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-border bg-bg-surface p-3">
            <div className="text-xs text-text-muted">Open issues</div>
            <div className="text-xl font-bold text-text-primary">
              {(summary.openIssues as number) ?? 0}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-bg-surface p-3">
            <div className="text-xs text-text-muted">Default owner</div>
            <div className="text-sm font-semibold text-text-primary">{domain.defaultOwnerRole}</div>
          </div>
          <div className="rounded-lg border border-border bg-bg-surface p-3">
            <div className="text-xs text-text-muted">Last scan</div>
            <div className="text-sm text-text-primary">
              {summary.lastScannedAt ? new Date(summary.lastScannedAt as string).toLocaleString() : "—"}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-bg-surface p-3">
            <div className="text-xs text-text-muted">Detectors</div>
            <div className="text-sm text-text-primary">{domain.ruleIds.length} rule(s)</div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border">
        {(["issues", "records", "tables", "owners", "history"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={
              "px-3 py-2 text-sm " +
              (tab === t
                ? "border-b-2 border-action-primary font-semibold text-text-primary"
                : "text-text-muted hover:text-text-primary")
            }
          >
            {t === "issues" ? `Issues (${issueTotal})` : t}
          </button>
        ))}
      </div>

      {/* Issues tab */}
      {tab === "issues" && (
        <div className="overflow-x-auto rounded-lg border border-border bg-bg-surface">
          {issues.length === 0 ? (
            <div className="p-4 text-sm text-text-muted">
              No open issues in this domain{domain.ruleIds.length === 0 ? " (no detectors registered yet)" : ""}.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-text-muted">
                  <th className="px-3 py-2">Severity</th>
                  <th className="px-3 py-2">Rule</th>
                  <th className="px-3 py-2">Record</th>
                  <th className="px-3 py-2">Owner</th>
                  <th className="px-3 py-2">Source</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {issues.map((i) => (
                  <tr key={i.id} className="border-b border-border/40">
                    <td className="px-3 py-2">
                      <span
                        className={
                          "rounded px-1.5 py-0.5 text-xs font-semibold " +
                          (i.severity === "critical"
                            ? "bg-action-danger/20 text-action-danger"
                            : i.severity === "high"
                              ? "bg-action-warning/20 text-action-warning"
                              : "bg-bg-elevated text-text-secondary")
                        }
                      >
                        {i.severity}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">{i.rule}</td>
                    <td className="px-3 py-2 font-mono text-xs">{i.entity_id}</td>
                    <td className="px-3 py-2">
                      {i.owner_role ?? "unowned"}
                      {i.owner_scope ? <span className="text-text-muted"> · {i.owner_scope}</span> : null}
                    </td>
                    <td className="px-3 py-2">
                      <span className="rounded bg-bg-elevated px-1.5 py-0.5 text-xs">
                        {i.detected_source}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => openRecord(i.entity_id)}
                          className="text-xs text-action-primary hover:underline"
                        >
                          Inspect
                        </button>
                        <a
                          href={correctionHref(i.entity_id, i.rule)}
                          className="text-xs text-text-secondary hover:underline"
                        >
                          Correct →
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {issueTotal > 50 && (
            <div className="flex justify-center gap-2 p-2 text-xs">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded border border-border px-2 py-1 disabled:opacity-40"
              >
                Prev
              </button>
              <span>{page}/{Math.ceil(issueTotal / 50)}</span>
              <button
                type="button"
                disabled={page >= Math.ceil(issueTotal / 50)}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-border px-2 py-1 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      {/* Records tab */}
      {tab === "records" && (
        <div className="overflow-x-auto rounded-lg border border-border bg-bg-surface">
          {records.length === 0 ? (
            <div className="p-4 text-sm text-text-muted">No affected records.</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-text-muted">
                  <th className="px-3 py-2">Entity</th>
                  <th className="px-3 py-2">Open issues</th>
                  <th className="px-3 py-2">Rules</th>
                  <th className="px-3 py-2">First seen</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={String(r.entity_id)} className="border-b border-border/40">
                    <td className="px-3 py-2 font-mono text-xs">{String(r.entity_id)}</td>
                    <td className="px-3 py-2">{String(r.open_count)}</td>
                    <td className="px-3 py-2 font-mono text-xs">{String(r.rules ?? "")}</td>
                    <td className="px-3 py-2 text-xs">{String(r.first_seen)}</td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => openRecord(String(r.entity_id))}
                        className="text-xs text-action-primary hover:underline"
                      >
                        Inspect →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tables tab */}
      {tab === "tables" && (
        <div className="space-y-3">
          {tables.length === 0 ? (
            <div className="rounded-lg border border-border bg-bg-surface p-4 text-sm text-text-muted">
              No tables registered for this domain, or the tables capability is unavailable.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-bg-surface">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-text-muted">
                    <th className="px-3 py-2">Table</th>
                    <th className="px-3 py-2">Rows</th>
                    <th className="px-3 py-2">PK</th>
                    <th className="px-3 py-2">Detectors</th>
                    <th className="px-3 py-2">Capture</th>
                    <th className="px-3 py-2">Open</th>
                    <th className="px-3 py-2">Coverage</th>
                    <th className="px-3 py-2">Gaps</th>
                  </tr>
                </thead>
                <tbody>
                  {tables.map((t) => (
                    <tr key={String(t.table_name)} className="border-b border-border/40 align-top">
                      <td className="px-3 py-2 font-mono text-xs">{String(t.table_name)}</td>
                      <td className="px-3 py-2 tabular-nums">
                        {t.row_count_available === false ? "n/a" : String(t.row_count ?? 0)}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs">{(t.primary_key as string[]).join(",")}</td>
                      <td className="px-3 py-2 font-mono text-xs">
                        {((t.detectors as string[]) ?? []).length
                          ? ((t.detectors as string[]).map((d) => d.replace("I-", "")).join(", "))
                          : "—"}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={
                            "rounded px-1.5 py-0.5 text-xs " +
                            (t.trigger_captured
                              ? "bg-action-success/20 text-action-success"
                              : "bg-bg-elevated text-text-muted")
                          }
                        >
                          {String(t.capture_mode)}
                        </span>
                        {!t.trigger_capture_verified && (
                          <span className="ml-1 text-[10px] text-text-muted">unverified</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {t.open_issue_count_available === false ? "n/a" : String(t.open_issue_count ?? 0)}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={
                            "rounded px-1.5 py-0.5 text-xs font-semibold " +
                            (t.coverage_status === "COVERED"
                              ? "bg-action-success/20 text-action-success"
                              : t.coverage_status === "UNCOVERED"
                                ? "bg-action-danger/20 text-action-danger"
                                : "bg-action-warning/20 text-action-warning")
                          }
                        >
                          {String(t.coverage_status)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-xs text-text-muted">
                        {((t.coverage_gaps as string[]) ?? []).join(" · ") || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-text-muted">
            Row counts are institution-wide schema statistics; open-issue counts are scoped to your
            role. Trigger capture is verified against the live database, not migration files.
          </p>
        </div>
      )}

      {/* Owners tab */}
      {tab === "owners" && (
        <div className="rounded-lg border border-border bg-bg-surface p-4">
          {!owners ? (
            <div className="text-sm text-text-muted">Loading owners…</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-text-muted">
                  <th className="px-3 py-2">Owner role</th>
                  <th className="px-3 py-2">Scope</th>
                  <th className="px-3 py-2">Open</th>
                </tr>
              </thead>
              <tbody>
                {((owners.owners as Record<string, unknown>[]) ?? []).map((o, i) => (
                  <tr key={i} className="border-b border-border/40">
                    <td className="px-3 py-2">{String(o.owner_role ?? "unowned")}</td>
                    <td className="px-3 py-2 text-text-muted">{String(o.owner_scope ?? "system-wide")}</td>
                    <td className="px-3 py-2">{String(o.open_count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-3 text-xs text-text-muted">
            Workbench roles: {domain.workbenchRoles.join(", ")} · default owner: {domain.defaultOwnerRole}
          </p>
        </div>
      )}

      {/* History tab */}
      {tab === "history" && (
        <div className="rounded-lg border border-border bg-bg-surface p-4">
          <label className="flex items-center gap-2 text-xs text-text-muted">
            Record (optional)
            <input
              value={record ?? ""}
              onChange={(e) => setRecord(e.target.value || null)}
              placeholder="entity id"
              className="min-h-9 rounded border border-border bg-bg-elevated px-2 text-xs"
            />
          </label>
          {history.length === 0 ? (
            <div className="mt-2 text-sm text-text-muted">No ledger events in this domain yet.</div>
          ) : (
            <ul className="mt-3 space-y-1 text-xs">
              {history.map((e, i) => (
                <li key={i} className="flex gap-2">
                  <span className="text-text-muted">{String(e.created_at)}</span>
                  <span className="font-mono">{String(e.event_type)}</span>
                  <span>{String(e.rule)}</span>
                  <span className="text-text-muted">{String(e.actor_role ?? "")}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Record drill-down */}
      {record && (
        <div className="rounded-lg border border-action-primary/40 bg-bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-text-primary">
              Record {record} —{" "}
              {((detail?.integrity as { status?: string })?.status) ?? "…"}
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={scanning}
                onClick={runVerify}
                className="rounded border border-border bg-bg-elevated px-2 py-1 text-xs disabled:opacity-50"
              >
                {scanning ? "Verifying…" : "Re-verify"}
              </button>
              <a
                href={correctionHref(record)}
                className="rounded border border-border bg-bg-elevated px-2 py-1 text-xs"
              >
                Open correction page →
              </a>
            </div>
          </div>

          {verifyResult && (
            <div
              className={
                "mt-2 rounded px-2 py-1 text-xs " +
                (verifyResult.status === "CLEAN"
                  ? "bg-action-success/20 text-action-success"
                  : verifyResult.status === "STILL_OPEN"
                    ? "bg-action-danger/20 text-action-danger"
                    : "bg-bg-elevated text-text-muted")
              }
            >
              {`Verify: ${String(verifyResult.status)}${
                (verifyResult.open_rules as string[] | undefined)?.length
                  ? ` (still open: ${(verifyResult.open_rules as string[]).join(", ")})`
                  : ""
              }`}
            </div>
          )}

          {detail && (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="text-xs">
                <div className="mb-1 font-semibold text-text-muted">Relationships</div>
                <ul className="space-y-1">
                  {Object.entries(
                    (detail.relationships as Record<string, { status: string; count?: number }>) ?? {},
                  ).map(([k, v]) => (
                    <li key={k} className="flex items-center gap-2">
                      <span
                        className={
                          "rounded px-1.5 text-[10px] font-bold " +
                          (v.status === "VALID"
                            ? "bg-action-success/20 text-action-success"
                            : v.status === "MISSING"
                              ? "bg-action-danger/20 text-action-danger"
                              : "bg-bg-elevated text-text-muted")
                        }
                      >
                        {v.status}
                      </span>
                      {k}
                      {typeof v.count === "number" ? ` (${v.count})` : ""}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="text-xs">
                <div className="mb-1 font-semibold text-text-muted">History</div>
                <div>
                  Last changed:{" "}
                  <span className="font-mono">
                    {String((detail.history as { lastChanged?: string })?.lastChanged ?? "—")}
                  </span>
                </div>
                <div>
                  Last scanned:{" "}
                  <span className="font-mono">
                    {String((detail.history as { lastScanned?: string })?.lastScanned ?? "—")}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
