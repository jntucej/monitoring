"use client";

/**
 * Operator gate-records console.
 *
 * Renders the blueprint-driven GateEventForm for the selected event type and
 * a live IN/OUT feed pulled from the existing /api/gate/stream SSE bus.
 */

import { Suspense, useCallback, useEffect, useState } from "react";
import { Download, Loader2, Radio } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { GateEventForm } from "@/components/gate/GateEventForm";
import { BiometricHistoryPanel } from "@/components/biometric/BiometricHistoryPanel";
import { BiometricLivePanel } from "@/components/biometric/BiometricLivePanel";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { getAuthHeaders } from "@/lib/utils";

type EventType =
  | "movement"
  | "visitor"
  | "pass"
  | "exception"
  | "vehicle"
  | "device"
  | "shift";

const EVENT_TYPES: { id: EventType; label: string; gateType: string }[] = [
  { id: "movement", label: "Movement", gateType: "main" },
  { id: "visitor", label: "Visitor", gateType: "main" },
  { id: "pass", label: "Pass", gateType: "main" },
  { id: "exception", label: "Exception", gateType: "main" },
  { id: "vehicle", label: "Vehicle", gateType: "vehicle" },
  { id: "device", label: "Device", gateType: "main" },
  { id: "shift", label: "Shift", gateType: "main" },
];

interface LiveEvent {
  id: string;
  eventType: string;
  outcome: string;
  occurredAt: string;
  gateId?: string;
  derived?: Record<string, unknown>;
}

function GateRecordsConsole() {
  const user = useAuthStore((s) => s.user);
  const role = user?.role ?? "operator";
  const gateId = user?.gateId ?? "";
  const [selectedType, setSelectedType] = useState<EventType>("movement");
  const [lastRecorded, setLastRecorded] = useState<LiveEvent | null>(null);
  const [liveFeed, setLiveFeed] = useState<LiveEvent[]>([]);
  const [error, setError] = useState<string | null>(null);

  const activeEvent = EVENT_TYPES.find((t) => t.id === selectedType) ?? EVENT_TYPES[0];

  // Subscribe to the live gate stream (existing SSE bus) for the feed.
  useEffect(() => {
    if (!gateId) return;
    const es = new EventSource(`/api/gate/stream?gateId=${encodeURIComponent(gateId)}`);
    const onGateEvent = (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        if (data.event === "gate_event" && data.gateId === gateId) {
          const evt: LiveEvent = {
            id: data.eventId,
            eventType: data.eventType,
            outcome: data.outcome,
            occurredAt: data.occurredAt,
            gateId: data.gateId,
            derived: data.derived,
          };
          setLiveFeed((prev) => [evt, ...prev].slice(0, 20));
        }
      } catch {
        /* ignore malformed frames */
      }
    };
    es.addEventListener("gate_event", onGateEvent);
    return () => es.close();
  }, [gateId]);

  const handleRecord = useCallback(
    async (payload: Record<string, unknown>) => {
      setError(null);
      const body = {
        gateId,
        gateType: activeEvent.gateType,
        eventType: activeEvent.id,
        context: "default",
        direction: payload.direction ?? (activeEvent.id === "vehicle" ? "IN" : "NA"),
        subjectType: activeEvent.id === "visitor" ? "visitor" : undefined,
        subjectRef:
          (payload.subject_scan as string | undefined) ??
          (payload.plate as string | undefined) ??
          (payload.candidate_id as string | undefined) ??
          (payload.resident_id as string | undefined) ??
          (payload.subject_ref as string | undefined),
        payload,
      };
      const res = await fetch("/api/gate/events", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error?.message || err.error || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setLastRecorded({
        id: data.data?.event?.id ?? data.event?.id ?? data.id,
        eventType: activeEvent.id,
        outcome: data.data?.outcome ?? data.outcome ?? "recorded",
        occurredAt: new Date().toISOString(),
        derived: data.data?.derived ?? data.derived,
      });
    },
    [activeEvent, gateId]
  );

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Gate Records"
        subtitle="Record gate events with the role-scoped field blueprint; derived fields are read-only"
        actions={
          <button
            type="button"
            onClick={() => {
              const currentGateId = useAuthStore.getState().user?.gateId;
              if (currentGateId) {
                window.open(`/api/movements/csv?gateId=${encodeURIComponent(currentGateId)}`, "_blank");
              }
            }}
            disabled={!gateId}
            className={operatorButtonClass("secondary", "md")}
          >
            <Download className="size-4" aria-hidden="true" />
            Export CSV
          </button>
        }
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Log movement, visitors, passes, exceptions, vehicles, devices, and shifts"
        contextLabel="Gate Records Console"
        statusPill={lastRecorded ? "Recorded" : "Ready"}
        statusTone={error ? "critical" : "ok"}
        statusSummary={
          lastRecorded
            ? `Last recorded: ${lastRecorded.eventType} (${lastRecorded.outcome})`
            : "Choose an event type and complete the form below."
        }
      />

      {/* Event type selector (responsive buttons, no tab widgets) */}
      <OperatorCard title="Event type" description="Select the gate record you want to log">
        <div
          role="group"
          aria-label="Gate event type"
          className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7"
        >
          {EVENT_TYPES.map((t) => {
            const selected = selectedType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setSelectedType(t.id);
                  setError(null);
                  setLastRecorded(null);
                }}
                className={operatorButtonClass(selected ? "primary" : "secondary", "md", "w-full")}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </OperatorCard>

      <OperatorCard
        title={`Log ${activeEvent.label.toLowerCase()} event`}
        description={`Gate type: ${activeEvent.gateType}`}
      >
        <div className="space-y-3">
          <GateEventForm
            key={activeEvent.id}
            role={role}
            gateType={activeEvent.gateType}
            eventType={activeEvent.id}
            context="default"
            autoLoad
            onSubmit={handleRecord}
          />
          {error && <OperatorAlert tone="danger">{error}</OperatorAlert>}
          {lastRecorded && !error && (
            <OperatorAlert tone="success">
              Recorded {lastRecorded.eventType} — outcome {lastRecorded.outcome}
            </OperatorAlert>
          )}
        </div>
      </OperatorCard>

      {/* Live IN/OUT feed */}
      <OperatorCard
        title="Live feed"
        description={gateId ? "Events on your assigned gate" : "No gate assigned to this session"}
        icon={Radio}
      >
        {liveFeed.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-muted">
            No recent events on this gate yet.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {liveFeed.map((e) => (
              <li
                key={e.id}
                className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2 text-sm"
              >
                <span className="font-mono text-xs text-text-muted">
                  {new Date(e.occurredAt).toLocaleTimeString("en-IN")}
                </span>
                <span className="font-medium text-text-primary">{e.eventType}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    e.outcome === "held"
                      ? "bg-action-warning/15 text-action-warning"
                      : e.outcome === "escalated"
                        ? "bg-action-danger/15 text-action-danger"
                        : "bg-action-primary/15 text-action-primary"
                  }`}
                >
                  {e.outcome}
                </span>
              </li>
            ))}
          </ul>
        )}
      </OperatorCard>

      <div className="space-y-4">
        <OperatorCard title="Biometric live feed" description="Sanitized, real-time biometric events (independent of the RFID feed above)">
          <BiometricLivePanel />
        </OperatorCard>
        <OperatorCard title="Biometric decision history" description="Server-side authorization decisions — MATCH alone never grants access without policy + enrollment checks">
          <BiometricHistoryPanel />
        </OperatorCard>
      </div>

      <DrillDownNav
        links={[
          { href: "/operator", label: "Home" },
          { href: "/operator/transactions", label: "Transactions" },
          { href: "/operator/exceptions", label: "Exceptions" },
        ]}
      />
    </div>
  );
}

function GateRecordsSkeleton() {
  return <OperatorPageLoading />;
}

export default function GateRecordsPage() {
  return (
    <Suspense fallback={<GateRecordsSkeleton />}>
      <GateRecordsConsole />
    </Suspense>
  );
}
