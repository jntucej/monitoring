"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Loader2,
  Search,
  User,
  XCircle,
} from "lucide-react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_CARD_CLASS,
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { VoiceAssistantModal } from "@/components/operator/VoiceAssistantModal";
import type { VoiceCommand } from "@/lib/voice";
import { useAuthStore } from "@/stores/authStore";
import { useToast } from "@/components/ui/toast";
import { getAuthHeaders } from "@/lib/utils";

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

type LookupState = "idle" | "loading" | "found" | "notfound" | "error";

const REASON_OPTIONS = [
  { value: "daily_outing", label: "Daily Outing" },
  { value: "home_out", label: "Home Out (pass required)" },
  { value: "day_pass", label: "Day Pass (pass required)" },
  { value: "home_in", label: "Home In" },
  { value: "regular", label: "Regular/Other" },
] as const;

type RecordState = "idle" | "submitting" | "success" | "error";

interface RecordError {
  code: string;
  status: number;
  message: string;
}

type EntryType = "hosteller" | "day_scholar";

const INPUT_CLASS =
  "w-full min-h-11 rounded-lg border border-border bg-bg-base px-3 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring";

const FIELD_LABEL_CLASS =
  "block text-xs font-semibold uppercase tracking-wide text-text-muted";

function statusBadgeClass(status: string | undefined): string {
  const s = (status ?? "").toUpperCase();
  if (s === "ACTIVE") return "border-action-success/25 bg-action-success/10 text-action-success";
  if (s === "SUSPENDED" || s === "LOCKED")
    return "border-action-danger/25 bg-action-danger/10 text-action-danger";
  return "border-action-warning/25 bg-action-warning/10 text-action-warning";
}

function personStatusLabel(status: string | undefined): string {
  const s = (status ?? "").toUpperCase();
  if (s === "ACTIVE") return "Account Active";
  if (s === "SUSPENDED") return "Account Suspended — deny entry";
  if (s === "LOCKED") return "Account Locked — deny entry";
  return status || "Unknown status";
}

function ManualEntryInner() {
  const user = useAuthStore((s) => s.user);
  const searchParams = useSearchParams();

  const [name, setName] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [lastQuery, setLastQuery] = useState("");
  const [lookupState, setLookupState] = useState<LookupState>("idle");
  const [result, setResult] = useState<LookupPerson | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Prefill the lookup id from ?id= (command palette / lookup deep-link).
  useEffect(() => {
    const qid = searchParams.get("id");
    if (qid) setIdNumber(qid.toUpperCase());
  }, [searchParams]);

  // Voice-assisted entry — prefill the id field on high-confidence recognition.
  const handleVoiceCommand = useCallback((cmd: VoiceCommand) => {
    if (cmd.roll_number) setIdNumber(cmd.roll_number.toUpperCase());
  }, []);

  const { addToast } = useToast();

  const [recordState, setRecordState] = useState<RecordState>("idle");
  const [recordDirection, setRecordDirection] = useState<"IN" | "OUT">("IN");
  const [recordReason, setRecordReason] = useState("");
  const [recordReasonText, setRecordReasonText] = useState("");
  const [recordEntryType, setRecordEntryType] = useState<EntryType>("hosteller");
  const [recordError, setRecordError] = useState<RecordError | null>(null);

  const resetRecordForm = useCallback(() => {
    setRecordState("idle");
    setRecordReason("");
    setRecordReasonText("");
    setRecordEntryType("hosteller");
    setRecordError(null);
  }, []);

  const onFound = useCallback((person: LookupPerson) => {
    // Default direction: on campus → OUT, else IN.
    setRecordDirection(person.onCampus ? "OUT" : "IN");
  }, []);

  const submitRecord = async () => {
    if (!result || !result.uniqueId) return;
    const reason = recordReasonText.trim() || recordReason;
    if (!reason) {
      setRecordState("error");
      setRecordError({
        code: "BAD_REQUEST",
        status: 400,
        message: "Reason is required for manual entry.",
      });
      return;
    }

    setRecordState("submitting");
    setRecordError(null);

    try {
      const res = await fetch("/api/operator/manual-entry", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          roll: result.uniqueId,
          direction: recordDirection,
          reason,
          gateId: user?.gateId,
          ...(result.personType === "student" && recordDirection === "IN"
            ? { entryType: recordEntryType }
            : {}),
        }),
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);

      if (res.ok) {
        setRecordState("success");
        addToast({
          variant: "success",
          title: "Manual Entry Recorded",
          message: `${result.name} (${result.uniqueId}) recorded ${
            recordDirection === "IN" ? "in" : "out"
          } at the gate.`,
        });
        setLookupState("idle");
        setResult(null);
        setName("");
        setIdNumber("");
        setLastQuery("");
        resetRecordForm();
        return;
      }

      const code = json?.error?.code ?? "ERROR";
      const message = json?.error?.message ?? `HTTP ${res.status}`;
      setRecordState("error");
      setRecordError({ code, status: res.status, message });
    } catch (err) {
      setRecordState("error");
      setRecordError({
        code: "NETWORK_ERROR",
        status: 0,
        message: err instanceof Error ? err.message : "Failed to record scan",
      });
    }
  };

  const runLookup = useCallback(async () => {
    const id = idNumber.trim().toUpperCase();
    if (!id) return;

    setLastQuery(id);
    setLookupState("loading");
    setResult(null);
    setLookupError(null);
    resetRecordForm();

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
        const person = json.data.person as LookupPerson;
        setResult(person);
        setLookupState("found");
        onFound(person);
      } else {
        setLookupState("notfound");
      }
    } catch (err) {
      setLookupState("error");
      setLookupError(err instanceof Error ? err.message : "Lookup failed");
    }
  }, [idNumber, resetRecordForm, onFound]);

  const active = recordState === "submitting";

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Manual Entry"
        subtitle="Register student or staff movements when scanners or ID codes fail"
        breadcrumb={[{ label: "Operator", href: "/operator" }]}
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Manual movement registration for damaged codes or scanner failures"
        contextLabel="Manual Entry Desk"
        statusSummary="Record entry or exit movements manually when optical or NFC scanners fail to read a physical badge."
        why="Direct roll submission records transit timestamps even during network degradation or when a student ID barcode is scratched."
        primaryAction={{ label: "Student Lookup", href: "/operator/lookup" }}
        secondaryAction={{ label: "Exceptions Log", href: "/operator/exceptions" }}
      />

      <OperatorCard title="Person lookup" description="Find a person by roll / employee / ID number" icon={Search}>
        <div className="space-y-3">
          <VoiceAssistantModal onExecuteCommand={handleVoiceCommand} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="manual-name" className={FIELD_LABEL_CLASS}>
                Name on ID
              </label>
              <input
                id="manual-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Aditi Sharma"
                className={INPUT_CLASS}
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="manual-id" className={FIELD_LABEL_CLASS}>
                Roll / Employee / ID Number
              </label>
              <input
                id="manual-id"
                type="text"
                value={idNumber}
                onChange={(e) => setIdNumber(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void runLookup();
                }}
                placeholder="e.g. 24JJ1A0501"
                className={`${INPUT_CLASS} font-mono uppercase`}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => void runLookup()}
            disabled={lookupState === "loading" || !idNumber.trim()}
            className={operatorButtonClass("primary", "md", "w-full sm:w-auto")}
          >
            {lookupState === "loading" ? (
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <Search className="size-4" aria-hidden="true" />
            )}
            Look up person
          </button>
        </div>
      </OperatorCard>

      {lookupState === "loading" && (
        <div className={`${OPERATOR_CARD_CLASS} flex items-center gap-3 text-sm text-text-muted`} role="status">
          <Loader2 className="size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          Looking up {lastQuery}…
        </div>
      )}

      {lookupState === "error" && (
        <OperatorAlert tone="danger">
          Lookup failed{lookupError ? `: ${lookupError}` : "."}
        </OperatorAlert>
      )}

      {lookupState === "notfound" && (
        <OperatorAlert tone="warning">
          No match for <span className="font-mono">{lastQuery}</span>. Double-check the
          number, or deny entry and log the incident. New persons must be registered by
          admin before first gate access.
        </OperatorAlert>
      )}

      {lookupState === "found"  && !!result && (
        <OperatorCard
          title={result.name}
          description={result.uniqueId}
          icon={User}
          action={
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold uppercase ${statusBadgeClass(
                result.status
              )}`}
            >
              {personStatusLabel(result.status)}
            </span>
          }
        >
          <div className="flex items-start gap-3">
            <span
              className={`shrink-0 ${
                result.status === "ACTIVE" ? "text-action-success" : "text-action-danger"
              }`}
            >
              {result.status === "ACTIVE" ? (
                <CheckCircle2 className="size-5" aria-hidden="true" />
              ) : (
                <XCircle className="size-5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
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
                      result.onCampus ? "font-semibold text-action-success" : "text-text-primary"
                    }
                  >
                    {result.onCampus ? "On campus" : "Off campus"}
                  </dd>
                </div>
              </dl>
              {name.trim() && (
                <p className="mt-2 flex min-w-0 items-center gap-1.5 text-xs text-text-muted">
                  <User className="size-3.5 shrink-0" aria-hidden="true" />
                  Name on ID:{" "}
                  <span className="font-medium text-text-primary">
                    {name.trim().toLowerCase() === result.name.trim().toLowerCase()
                      ? "matches"
                      : "review carefully"}
                  </span>
                </p>
              )}
            </div>
          </div>
        </OperatorCard>
      )}

      {lookupState === "found"  && !!result && (
        <OperatorCard
          title="Record scan"
          description={`${result.name} · ${result.uniqueId}`}
          icon={ArrowRightLeft}
        >
          <div className="space-y-4">
            {/* Direction toggle */}
            <div className="space-y-1.5">
              <span className={FIELD_LABEL_CLASS}>Direction</span>
              <div className="grid grid-cols-2 gap-2">
                {(["IN", "OUT"] as const).map((d) => {
                  const selected = recordDirection === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setRecordDirection(d)}
                      aria-pressed={selected}
                      disabled={active}
                      className={operatorButtonClass(
                        selected ? (d === "IN" ? "success" : "danger") : "secondary",
                        "md",
                        "w-full"
                      )}
                    >
                      {d === "IN" ? "Entry (IN)" : "Exit (OUT)"}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Reason select */}
            <div className="space-y-1.5">
              <label htmlFor="manual-reason" className={FIELD_LABEL_CLASS}>
                Reason
              </label>
              <select
                id="manual-reason"
                value={recordReason}
                onChange={(e) => setRecordReason(e.target.value)}
                disabled={active}
                className={INPUT_CLASS}
              >
                <option value="" disabled>
                  Select a reason…
                </option>
                {REASON_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Entry type for student IN scans (server requires entryType) */}
            {result.personType === "student" && recordDirection === "IN" && (
              <div className="space-y-1.5">
                <span className={FIELD_LABEL_CLASS}>Entry type</span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: "hosteller", label: "Hosteller" },
                      { value: "day_scholar", label: "Day Scholar" },
                    ] as const
                  ).map((opt) => {
                    const selected = recordEntryType === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setRecordEntryType(opt.value)}
                        aria-pressed={selected}
                        disabled={active}
                        className={operatorButtonClass(selected ? "primary" : "secondary", "md", "w-full")}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-text-muted">
                  Defaults to the student&apos;s stored entry type; change only if they are
                  explicitly arriving as the other type today.
                </p>
              </div>
            )}

            {/* Free-text reason */}
            <div className="space-y-1.5">
              <label htmlFor="manual-reason-text" className={FIELD_LABEL_CLASS}>
                Additional details (optional)
              </label>
              <input
                id="manual-reason-text"
                type="text"
                value={recordReasonText}
                onChange={(e) => setRecordReasonText(e.target.value)}
                placeholder="e.g. returning from doctor visit"
                disabled={active}
                className={INPUT_CLASS}
              />
            </div>

            {recordState === "error" && !!recordError && (
              <OperatorAlert tone={recordError.code === "CONFLICT" ? "warning" : "danger"}>
                <span className="block space-y-1">
                  {recordError.code === "NO_GATE_PASS" && (
                    <strong className="block">
                      No approved gate pass — reject or escalate to principal/admin
                    </strong>
                  )}
                  {recordError.code === "CONFLICT" && (
                    <strong className="block">Duplicate or direction conflict</strong>
                  )}
                  {recordError.status === 423 && (
                    <strong className="block">Lockdown active — scans blocked</strong>
                  )}
                  <span className="block">{recordError.message}</span>
                </span>
              </OperatorAlert>
            )}

            {recordState === "success" && (
              <OperatorAlert tone="success">Scan recorded successfully.</OperatorAlert>
            )}

            <button
              type="button"
              onClick={() => void submitRecord()}
              disabled={active}
              className={operatorButtonClass("primary", "md", "w-full")}
            >
              {active ? (
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <ArrowRightLeft className="size-4" aria-hidden="true" />
              )}
              {active ? "Recording…" : "Record scan"}
            </button>
          </div>
        </OperatorCard>
      )}

      {!user?.gateId && lookupState === "found" && (
        <OperatorAlert tone="warning">
          No gate is claimed for this session. Claim a gate before recording scans.
        </OperatorAlert>
      )}

      <DrillDownNav links={[{ href: "/operator", label: "Home" }]} />
    </div>
  );
}

export default function OperatorManualEntryPage() {
  return (
    <Suspense fallback={<OperatorPageLoading />}>
      <ManualEntryInner />
    </Suspense>
  );
}
