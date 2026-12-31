"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Loader2,
  Search,
  XCircle,
} from "lucide-react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { useAuthStore } from "@/stores/authStore";
import { useApiResource } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { getAuthHeaders } from "@/lib/utils";
import { VoiceAssistantModal } from "@/components/operator/VoiceAssistantModal";
import type { VoiceCommand } from "@/lib/voice";
import { FrontlineSubjectSheet } from "@/components/nav/level1/FrontlinePivot";
import type { FrontlineSubject } from "@/components/nav/level1/FrontlinePivot";
import { SmartTextRef } from "@/components/nav/SmartTextRef";
import { PostIncidentBanner } from "@/components/operator/PostIncidentBanner";

interface LookupPerson {
  id: string;
  name: string;
  uniqueId: string;
  personType: string;
  status: string;
  department: string | null;
  year: number | null;
  roomNumber: string | null;
  designation?: string | null;
  onCampus: boolean;
}

interface LastScan {
  id: string;
  direction: string;
  timestamp: string;
  location_name: string | null;
  reason: string | null;
}

interface LastScanResponse {
  success: boolean;
  data: LastScan | null;
}

type LookupState = "idle" | "loading" | "found" | "notfound" | "error";

const INPUT_CLASS =
  "min-h-11 w-full rounded-lg border border-border bg-bg-base px-3 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring";

function StatusBadge({ status }: { status: string }) {
  const s = (status ?? "").toUpperCase();
  if (s === "ACTIVE") {
    return (
      <span className="inline-flex items-center rounded-full border border-action-success/25 bg-action-success/10 px-2 py-0.5 text-[11px] font-semibold uppercase text-action-success">
        Active
      </span>
    );
  }
  if (s === "SUSPENDED" || s === "LOCKED") {
    return (
      <span className="inline-flex items-center rounded-full border border-action-danger/25 bg-action-danger/10 px-2 py-0.5 text-[11px] font-semibold uppercase text-action-danger">
        {s}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-action-warning/25 bg-action-warning/10 px-2 py-0.5 text-[11px] font-semibold uppercase text-action-warning">
      {s}
    </span>
  );
}

function OperatorLookupInner() {
  const user = useAuthStore((s) => s.user);
  const [name, setName] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [lastQuery, setLastQuery] = useState("");

  const searchParams = useSearchParams();
  useEffect(() => {
    const qid = searchParams.get("id");
    if (qid) setIdNumber(qid);
  }, [searchParams]);

  const [lookupState, setLookupState] = useState<LookupState>("idle");
  const [result, setResult] = useState<LookupPerson | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [quickEntryType, setQuickEntryType] = useState<"REGULAR" | "LATE" | "RETURN">("REGULAR");
  const [quickReason, setQuickReason] = useState("");
  const [quickBusy, setQuickBusy] = useState<"IN" | "OUT" | null>(null);
  const [quickFeedback, setQuickFeedback] = useState<string | null>(null);

  const gateId = user?.gateId;
  const handleQuickRecord = useCallback(
    async (direction: "IN" | "OUT") => {
      if (!result) return;
      setQuickBusy(direction);
      setQuickFeedback(null);
      try {
        const res = await fetch("/api/operator/manual-entry", {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({
            roll: result.uniqueId,
            direction,
            reason: quickReason.trim() || `Operator lookup ${direction}`,
            gateId,
            ...(result.personType === "student" && direction === "IN"
              ? { entryType: quickEntryType }
              : {}),
          }),
          cache: "no-store",
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          setQuickFeedback(json?.error?.message || `Failed to record ${direction}.`);
          return;
        }
        setResult((prev) => (prev ? { ...prev, onCampus: direction === "IN" } : prev));
        setQuickReason("");
        setQuickFeedback(`Recorded ${direction} for ${result.name} (${result.uniqueId}).`);
      } catch {
        setQuickFeedback(`Network error while recording ${direction}.`);
      } finally {
        setQuickBusy(null);
      }
    },
    [result, quickReason, quickEntryType, gateId],
  );

  // L1 FrontlinePivot: open the duty-scoped subject sheet from a lookup result.
  const [frontlineSubject, setFrontlineSubject] = useState<FrontlineSubject | null>(null);
  const handleVoiceCommand = useCallback((cmd: VoiceCommand) => {
    if (cmd.roll_number) {
      setIdNumber(cmd.roll_number);
    }
  }, []);

  const {
    data: lastScanData,
    loading: lastScanLoading,
    error: lastScanError,
  } = useApiResource<LastScanResponse>(
    result?.id ? `/api/operator/last-scan?userId=${encodeURIComponent(result.id)}` : null,
    { ttlMs: 15_000 },
  );

  const refreshAll = useCallback(async () => {
    // last-scan refreshes on result change
  }, []);

  usePolling(refreshAll, { intervalMs: 15_000, enabled: !!user });

  const runLookup = useCallback(async () => {
    const id = idNumber.trim().toUpperCase();
    if (!id) return;
    setLastQuery(id);
    setLookupState("loading");
    setResult(null);
    setLookupError(null);

    try {
      const res = await fetch(`/api/operator/lookup?id=${encodeURIComponent(id)}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setLookupState("error");
        setLookupError(json.error?.message || `HTTP ${res.status}`);
        return;
      }
      if (json.data?.found && json.data?.person) {
        setResult(json.data.person as LookupPerson);
        setLookupState("found");
      } else {
        setLookupState("notfound");
      }
    } catch (err) {
      setLookupState("error");
      setLookupError(err instanceof Error ? err.message : "Lookup failed");
    }
  }, [idNumber]);

  const resetLookup = useCallback(() => {
    setLookupState("idle");
    setResult(null);
    setLookupError(null);
    setLastQuery("");
    setQuickFeedback(null);
  }, []);

  useEffect(() => {
    if (!idNumber.trim() && lookupState !== "idle") {
      resetLookup();
    }
  }, [idNumber, lookupState, resetLookup]);

  const fmtTime = (iso: string | null | undefined) =>
    iso
      ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      : "—";

  const isLoading = lookupState === "loading";

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Lookup"
        subtitle="Verify a person's campus status, then record entry or exit without leaving this page"
        breadcrumb={[{ label: "Operator", href: "/operator" }]}
        actions={
          lookupState !== "idle" ? (
            <button
              type="button"
              onClick={resetLookup}
              className={operatorButtonClass("ghost", "sm")}
            >
              Clear result
            </button>
          ) : undefined
        }
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Lookup student records, current hosteller or day-scholar campus state, and approved passes"
        contextLabel="Student & Pass Lookup"
        statusSummary="Search any student by roll number or name to verify campus status, active passes, and hostel blocks."
        why="Use lookup when students do not have their ID cards ready, need curfew status checked, or report missing permission records."
        primaryAction={{ label: "Manual Entry", href: "/operator/manual-entry" }}
        secondaryAction={{ label: "Pass Verification", href: "/operator/pass-verification" }}
      />

      <PostIncidentBanner incidents={[]} onAcknowledge={() => {}} onResolve={() => {}} />

      <OperatorCard title="Person lookup" description="Search by ID number — the name is optional context">
        <div className="space-y-4">
          <VoiceAssistantModal onExecuteCommand={handleVoiceCommand} />

          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor="lookup-id"
                className="block text-xs font-semibold uppercase tracking-wide text-text-primary"
              >
                Roll / Employee / ID Number{" "}
                <span className="text-action-danger" aria-label="required">
                  *
                </span>
              </label>
              <input
                id="lookup-id"
                type="text"
                value={idNumber}
                onChange={(e) => setIdNumber(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void runLookup();
                }}
                placeholder="e.g. 24JJ1A0501"
                aria-label="Roll, employee, or ID number to look up (required)"
                required
                className={`${INPUT_CLASS} font-mono uppercase`}
              />
              <p className="text-xs text-text-muted">
                Required — this is what the search looks up.
              </p>
            </div>
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor="lookup-name"
                className="block text-xs font-semibold uppercase tracking-wide text-text-muted"
              >
                Name on ID{" "}
                <span className="font-normal normal-case text-text-muted">(optional)</span>
              </label>
              <input
                id="lookup-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Aditi Sharma"
                aria-label="Name on the ID, optional"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => void runLookup()}
              disabled={isLoading || !idNumber.trim()}
              className={operatorButtonClass("primary", "md", "w-full sm:w-auto")}
            >
              {isLoading ? (
                <Loader2
                  className="size-4 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : (
                <Search className="size-4" aria-hidden="true" />
              )}
              Look Up Person
            </button>
            <p className="text-xs text-text-muted" role="note">
              Look up by the ID number. The name is optional context — you don&apos;t need it to
              search.
            </p>
          </div>
        </div>
      </OperatorCard>

      {isLoading && (
        <OperatorCard>
          <div
            className="flex items-center gap-3 text-sm text-text-muted"
            role="status"
            aria-busy="true"
          >
            <Loader2
              className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            Looking up {lastQuery}…
          </div>
        </OperatorCard>
      )}

      {lookupState === "error" && (
        <OperatorAlert
          tone="danger"
          action={
            <button
              type="button"
              onClick={() => void runLookup()}
              className={operatorButtonClass("secondary", "sm")}
            >
              Retry
            </button>
          }
        >
          <span className="block font-semibold">Lookup failed</span>
          <span className="block text-xs">{lookupError}</span>
        </OperatorAlert>
      )}

      {lookupState === "notfound" && (
        <OperatorAlert tone="warning">
          <span className="block font-semibold">
            No match for <span className="font-mono">{lastQuery}</span>
          </span>
          <span className="block text-xs text-text-muted">
            Double-check the number, or deny entry and log the incident.
          </span>
        </OperatorAlert>
      )}

      {lookupState === "found"  && !!result && (
        <>
          <OperatorCard>
            <div className="min-w-0 space-y-4">
              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={`mt-0.5 shrink-0 ${
                      result.status === "ACTIVE" ? "text-action-success" : "text-action-danger"
                    }`}
                  >
                    {result.status === "ACTIVE" ? (
                      <CheckCircle2 className="size-5" aria-hidden="true" />
                    ) : (
                      <XCircle className="size-5" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-words text-base font-bold text-text-primary">
                        {result.name}
                      </p>
                      <StatusBadge status={result.status} />
                    </div>
                    <p className="mt-1 break-words text-xs text-text-muted">
                      {result.personType} · {result.uniqueId}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  <Link
                    href={`/operator/manual-entry?id=${encodeURIComponent(result.uniqueId)}`}
                    className={operatorButtonClass("secondary", "md")}
                  >
                    Manual Entry
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      setFrontlineSubject({
                        id: result.id,
                        name: result.name,
                        code: result.uniqueId,
                        statusTag: result.status,
                        locationOrScope: result.department ?? undefined,
                      })
                    }
                    className={operatorButtonClass("primary", "md")}
                  >
                    Verify
                  </button>
                </div>
              </div>

              <dl className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-2 border-t border-border pt-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-text-muted">Type</dt>
                  <dd className="font-medium capitalize text-text-primary">{result.personType}</dd>
                </div>
                <div>
                  <dt className="text-text-muted">ID / Roll</dt>
                  <dd className="font-mono text-text-primary">{result.uniqueId}</dd>
                </div>
                {result.department && (
                  <div>
                    <dt className="text-text-muted">Department</dt>
                    <dd className="text-text-primary">{result.department}</dd>
                  </div>
                )}
                {result.year != null && (
                  <div>
                    <dt className="text-text-muted">Year</dt>
                    <dd className="text-text-primary">{result.year}</dd>
                  </div>
                )}
                {result.roomNumber && (
                  <div>
                    <dt className="text-text-muted">Room</dt>
                    <dd className="text-text-primary">{result.roomNumber}</dd>
                  </div>
                )}
                {result.designation && (
                  <div>
                    <dt className="text-text-muted">Designation</dt>
                    <dd className="text-text-primary">{result.designation}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-text-muted">Campus</dt>
                  <dd
                    className={
                      result.onCampus
                        ? "font-semibold text-action-success"
                        : "text-text-primary"
                    }
                  >
                    {result.onCampus ? "On campus" : "Off campus"}
                  </dd>
                </div>
              </dl>
            </div>
          </OperatorCard>

          {/* Inline record IN / OUT without leaving lookup */}
          <OperatorCard
            title="Record movement"
            description="Writes directly to the gate log for this person"
          >
            <div className="space-y-3">
              {!user?.gateId && (
                <OperatorAlert
                  tone="warning"
                  action={
                    <Link href="/operator/claim" className={operatorButtonClass("secondary", "sm")}>
                      Claim Gate
                    </Link>
                  }
                >
                  No gate claimed for this session.
                </OperatorAlert>
              )}
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                {result.personType === "student" && (
                  <select
                    aria-label="Entry type"
                    value={quickEntryType}
                    onChange={(e) =>
                      setQuickEntryType(e.target.value as "REGULAR" | "LATE" | "RETURN")
                    }
                    className="min-h-11 w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring sm:w-auto"
                  >
                    <option value="REGULAR">Regular Entry</option>
                    <option value="RETURN">Pass Return</option>
                    <option value="LATE">Late Entry</option>
                  </select>
                )}
                <input
                  type="text"
                  value={quickReason}
                  onChange={(e) => setQuickReason(e.target.value)}
                  placeholder="Reason (optional)…"
                  aria-label="Scan reason"
                  className={`${INPUT_CLASS} flex-1`}
                />
                <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                  <button
                    type="button"
                    disabled={Boolean(quickBusy)}
                    onClick={() => void handleQuickRecord("IN")}
                    className={operatorButtonClass("success", "md")}
                  >
                    {quickBusy === "IN" ? "Recording…" : "Record IN"}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(quickBusy)}
                    onClick={() => void handleQuickRecord("OUT")}
                    className={operatorButtonClass("danger", "md")}
                  >
                    {quickBusy === "OUT" ? "Recording…" : "Record OUT"}
                  </button>
                </div>
              </div>
              {quickFeedback && (
                <p
                  role="status"
                  className="break-words text-xs font-medium text-action-primary"
                >
                  {quickFeedback}
                </p>
              )}
            </div>
          </OperatorCard>

          {/* Last scan + gate status */}
          <OperatorCard title="Last scan &amp; gate status" icon={Clock}>
            {lastScanLoading ? (
              <div
                className="flex items-center gap-2 text-sm text-text-muted"
                role="status"
                aria-busy="true"
              >
                <Loader2
                  className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
                Loading scan history…
              </div>
            ) : lastScanError ? (
              <p className="text-sm text-action-danger" role="alert">
                Could not load scan history.
              </p>
            ) : lastScanData?.data ? (
              <div className="min-w-0 space-y-2">
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {lastScanData.data.direction === "IN" ? (
                        <ArrowDownLeft
                          className="size-4 shrink-0 text-action-success"
                          aria-hidden="true"
                        />
                      ) : (
                        <ArrowUpRight
                          className="size-4 shrink-0 text-action-danger"
                          aria-hidden="true"
                        />
                      )}
                      <p className="text-sm font-semibold text-text-primary">
                        {lastScanData.data.direction === "IN" ? "Entry" : "Exit"} ·{" "}
                        {fmtTime(lastScanData.data.timestamp)}
                      </p>
                    </div>
                    <p className="mt-0.5 text-xs text-text-muted">
                      {lastScanData.data.location_name || "—"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Clock className="size-3.5 text-text-muted" aria-hidden="true" />
                    <span className="text-xs text-text-muted">
                      {new Date(lastScanData.data.timestamp).toLocaleDateString([], {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                </div>
                {lastScanData.data.reason && (
                  <p className="text-xs text-text-muted">
                    Reason:{" "}
                    <SmartTextRef text={lastScanData.data.reason} currentPath="/operator/lookup" />
                  </p>
                )}
              </div>
            ) : (
              <div className="py-4 text-center">
                <Clock
                  className="mx-auto mb-2 size-5 text-text-muted"
                  aria-hidden="true"
                />
                <p className="text-sm text-text-muted">No scan history for this person.</p>
              </div>
            )}
          </OperatorCard>
        </>
      )}

      <FrontlineSubjectSheet
        subject={frontlineSubject}
        onClose={() => setFrontlineSubject(null)}
      />

      <DrillDownNav
        links={[
          { href: "/operator", label: "Home" },
          { href: "/gate", label: "Gate" },
          { href: "/operator/pass-verification", label: "Pass Verification" },
          { href: "/operator/lookup", label: "Lookup" },
          { href: "/operator/transactions", label: "Transactions" },
        ]}
      />
    </div>
  );
}

export default function OperatorLookupPage() {
  return (
    <Suspense fallback={<OperatorPageLoading />}>
      <OperatorLookupInner />
    </Suspense>
  );
}
