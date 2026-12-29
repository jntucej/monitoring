// src/app/faculty/schedule/page.tsx
//
// Schedule, Swaps, Delegation & Static Map.
//   - 1-click launchers into SchemaFormDrawer: Class Reschedule / Makeup
//     Slot (1-Click Telegram Eligible), Laboratory Mutual Slot Swap
//     (1-Click Telegram Eligible), Nominate Leave Delegate (HOD /
//     Principal Activation).
//   - Searchable strictly static campus block/classroom/lab wayfinding
//     directory (campus topology from catalog facilities — no GPS).

"use client";

import React, { Suspense, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { useCatalog } from "@/hooks/useCatalog";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useFacultyState } from "@/hooks/useFacultyState";
import { MyTimetableCard } from "@/components/faculty/MyTimetableCard";
import { useUrlState } from "@/hooks/useUrlState";
import { useFacultyGatekeeper } from "@/hooks/useFacultyGatekeeper";
import { RosterSpatialToggle } from "@/components/shared/RosterSpatialToggle";
import { useRosterFocus } from "@/hooks/useRosterFocus";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import {
  ArrowRight,
  CalendarDays,
  Check,
  FlaskConical,
  Loader2,
  MapPin,
  Search,
  UserCog,
  X,
} from "lucide-react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { SchemaFormDrawer } from "@/components/faculty/SchemaFormDrawer";
import {
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  FACULTY_PAGE_CLASS,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

function SpatialFocusBanner() {
  const { focusUserId, focusDate } = useRosterFocus();
  if (!focusUserId) return null;
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-action-success/25 bg-action-success/10 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      <span className="text-action-success">
        <b>From Spatial Map:</b> focused on{" "}
        <code className="font-mono">{focusUserId}</code> · {focusDate}
      </span>
      <span className="text-[11px] text-action-success/80">
        Timeline Grid ↔ Spatial Map loop active
      </span>
    </div>
  );
}

const LAUNCHERS: Array<{
  key: "class_reschedule" | "lab_swap" | "leave_delegation";
  label: string;
  hint: string;
  icon: "calendar" | "lab" | "delegate";
}> = [
  {
    key: "class_reschedule",
    label: "Class Reschedule / Makeup Slot",
    hint: "1-Click Telegram Eligible",
    icon: "calendar",
  },
  {
    key: "lab_swap",
    label: "Laboratory Mutual Slot Swap",
    hint: "1-Click Telegram Eligible",
    icon: "lab",
  },
  {
    key: "leave_delegation",
    label: "Nominate Leave Delegate",
    hint: "HOD / Principal Activation",
    icon: "delegate",
  },
];

interface TodaySession {
  sessionId: string;
  classId: string;
  className: string;
  periodNo: number;
  startTime: string;
  confirmationState: string;
  hall?: string;
}
interface TodayResp {
  success: boolean;
  data: { sessions: TodaySession[]; pendingToday: number };
}

export default function FacultySchedulePage() {
  return (
    <React.Suspense
      fallback={
        <div className={FACULTY_PAGE_CLASS}>
          <FacultyInlineLoading label="Loading schedule…" />
        </div>
      }
    >
      <ScheduleInner />
    </React.Suspense>
  );
}

function ScheduleInner() {
  const { state, loading } = useFacultyGatekeeper(true);
  const { catalog } = useCatalog(true);
  const { focusOptions } = useMyClassesFocus();
  const { state: fstate } = useFacultyState(true);
  const [focusClassId] = useUrlState("class");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmOk, setConfirmOk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Today's sessions with confirmation state (the "next class" quick-action
  // source), driven by the confirmations/today endpoint — the same one the
  // dashboard's ClassConfirmCard uses.
  const { data: todayRes } = useApiResource<TodayResp>(
    "/api/class-sessions/confirmations/today",
    { ttlMs: 30_000 },
  );
  const todaySessions = useMemo(() => todayRes?.data?.sessions ?? [], [todayRes]);

  const confirmSession = async (sessionId: string) => {
    setConfirmBusy(true);
    setConfirmOk(false);
    const res = await fetch(`/api/class-sessions/${sessionId}/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      credentials: "include",
      body: JSON.stringify({}),
    });
    setConfirmBusy(false);
    if (res.ok) {
      setConfirmOk(true);
      invalidateApiCache("/api/class-sessions/confirmations/today");
      setTimeout(() => setConfirmOk(false), 2000);
    }
  };

  // Cancel a class (/api/faculty/class/[id] POST { cancel: true }) — notifies
  // the class's students. Scoped server-side to the caller's assigned classes.
  const [cancelBusyId, setCancelBusyId] = useState<string | null>(null);
  const cancelClass = async (classId: string) => {
    if (!window.confirm("Cancel this class? Students in the class are notified.")) return;
    setCancelBusyId(classId);
    setError(null);
    try {
      const res = await fetch(`/api/faculty/class/${encodeURIComponent(classId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({ cancel: true }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? json?.error ?? `HTTP ${res.status}`);
      }
      setMessage("Class cancelled — students notified.");
      invalidateApiCache("/api/class-sessions/confirmations/today");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not cancel the class");
    } finally {
      setCancelBusyId(null);
    }
  };

  const facilities = useMemo(
    () =>
      (catalog?.facilities ?? []).filter(
        (f) =>
          f.category === "block" ||
          f.category === "classroom" ||
          f.category === "lab",
      ),
    [catalog],
  );

  const dirs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return facilities;
    return facilities.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.code ?? "").toLowerCase().includes(q),
    );
  }, [facilities, search]);

  const launcherIcon = (icon: string) => {
    if (icon === "lab") return <FlaskConical className="size-4" aria-hidden="true" />;
    if (icon === "delegate") return <UserCog className="size-4" aria-hidden="true" />;
    return <CalendarDays className="size-4" aria-hidden="true" />;
  };

  return (
    <div className={FACULTY_PAGE_CLASS}>
      {/* Bidirectional roster <-> spatial toggle (Area 2: department) */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <h1 className="text-xl font-bold tracking-tight text-text-primary sm:text-2xl">
          Faculty Schedule · Swaps · Delegation
        </h1>
        <RosterSpatialToggle
          area="department"
          preserveParams={{ role: "faculty" }}
          focusLabel="My Dept"
        />
      </div>
      <Suspense fallback={null}>
        <SpatialFocusBanner />
      </Suspense>

      {/* Next class I'm teaching today — confirm or reschedule, scoped to my sessions */}
      <FacultyCard title="Next up today" icon={CalendarDays}>
        {message && (
          <FacultyAlert tone="success" className="mb-2">{message}</FacultyAlert>
        )}
        {error && (
          <FacultyAlert tone="danger" className="mb-2">{error}</FacultyAlert>
        )}
        {todaySessions.length === 0 ? (
          <p className="text-sm text-text-muted">No sessions scheduled today.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {todaySessions.slice(0, 4).map((s) => {
              const isPending =
                s.confirmationState === "PENDING" ||
                s.confirmationState === "NOT_SCHEDULED";
              return (
                <li
                  key={s.sessionId}
                  className="flex flex-col gap-2 rounded-xl border border-border bg-bg-elevated p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-text-primary">
                      {s.className} · Period {s.periodNo}
                    </div>
                    <div className="text-xs text-text-muted">
                      {s.startTime}
                      {s.hall ? ` · ${s.hall}` : ""}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={isPending ? "dayout" : "success"}
                      dot={false}
                      className="text-[10px]"
                    >
                      {s.confirmationState === "CONFIRMED"
                        ? "CONFIRMED"
                        : isPending
                          ? "PENDING"
                          : s.confirmationState}
                    </Badge>
                    {isPending && (
                      <button
                        type="button"
                        className={facultyButtonClass("secondary", "sm", "min-h-11 sm:min-h-9")}
                        disabled={confirmBusy}
                        onClick={() => confirmSession(s.sessionId)}
                      >
                        {confirmOk ? (
                          <Check className="size-3.5" aria-hidden="true" />
                        ) : (
                          <ArrowRight className="size-3.5" aria-hidden="true" />
                        )}
                        Confirm
                      </button>
                    )}
                    <button
                      type="button"
                      className={facultyButtonClass("ghost", "sm", "min-h-11 sm:min-h-9")}
                      onClick={() => setOpenKey("class_reschedule")}
                    >
                      Reschedule
                    </button>
                    <button
                      type="button"
                      className={facultyButtonClass("danger", "sm", "min-h-11 sm:min-h-9")}
                      disabled={cancelBusyId !== null}
                      onClick={() => void cancelClass(s.classId)}
                      title="Cancel this class and notify its students"
                    >
                      {cancelBusyId === s.classId ? (
                        <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                      ) : (
                        <X className="size-3.5" aria-hidden="true" />
                      )}
                      Cancel
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </FacultyCard>

      {/* My classes' weekly timetable (real schedule data, scoped to my classes) */}
      <MyTimetableCard
        focusOptions={focusOptions}
        schedule={fstate?.schedule}
        focusClassId={focusClassId}
      />

      {/* 1-click form launchers */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {LAUNCHERS.map((l) => (
          <FacultyCard key={l.key}>
            <div className="flex items-start gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-bg-elevated text-text-secondary">
                {launcherIcon(l.icon)}
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-text-primary">{l.label}</div>
                <div className="text-xs text-text-muted">{l.hint}</div>
              </div>
            </div>
            <button
              type="button"
              className={facultyButtonClass("secondary", "md", "mt-3 w-full justify-between")}
              onClick={() => setOpenKey(l.key)}
            >
              Launch Form <Loader2 className="size-3.5 opacity-0" aria-hidden="true" />
            </button>
          </FacultyCard>
        ))}
      </div>

      {/* Live outbox / today's slots (from state) */}
      <FacultyCard title="Today's Slots & Delegation State" icon={UserCog}>
        <div className="space-y-2">
          {state?.leaveDelegate.active ? (
            <div className="flex flex-col gap-2 rounded-xl border border-action-warning/25 bg-action-warning/10 px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
              <span className="font-medium text-action-warning">
                <UserCog className="mr-1.5 inline size-3.5" aria-hidden="true" />
                Leave Delegate active: {state.leaveDelegate.delegateLabel} ·{" "}
                {state.leaveDelegate.window}
              </span>
              <Badge variant="dayout" className="shrink-0 text-[10px]">
                DELEGATED
              </Badge>
            </div>
          ) : (
            <div className="text-sm text-text-muted">No active leave delegation.</div>
          )}
          {loading && !state && (
            <div className="flex items-center gap-2 py-4 text-xs text-text-muted">
              <Loader2
                className="size-3.5 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />{" "}
              Loading schedule state…
            </div>
          )}
        </div>
      </FacultyCard>

      {/* Strictly static campus wayfinding directory */}
      <FacultyCard
        title="Campus Wayfinding · Static Directory"
        description="strictly static — no GPS, no live geofence"
        icon={MapPin}
      >
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search block / classroom / lab"
              aria-label="Search campus directory"
              className="min-h-11 w-full rounded-lg border border-border bg-bg-surface pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring sm:w-72"
            />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {dirs.map((f) => (
              <div
                key={f.code}
                className="flex items-center gap-2.5 rounded-xl border border-border bg-bg-elevated px-3 py-2.5"
              >
                <MapPin
                  className="size-4 shrink-0 text-text-muted"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-text-primary">
                    {f.name}
                  </div>
                  <div className="text-xs text-text-muted">
                    {f.category} · {f.code}
                  </div>
                </div>
                {f.config && (
                  <Badge variant="leave" className="shrink-0 text-[10px]">
                    {String(f.config.zone ?? f.config.floor ?? "")}
                  </Badge>
                )}
              </div>
            ))}
            {dirs.length === 0 && (
              <div className="col-span-full py-8 text-center text-sm text-text-muted">
                {search
                  ? "No static wayfinding entries match."
                  : "Campus topology not yet loaded."}
              </div>
            )}
          </div>
        </div>
      </FacultyCard>

      {/* SchemaFormDrawer (single renderer for all 5 faculty forms) */}
      <SchemaFormDrawer
        isOpen={openKey != null}
        onClose={() => setOpenKey(null)}
        formKey={openKey ?? ""}
      />

      <DrillDownNav
        links={[
          { href: "/faculty", label: "Home" },
          { href: "/faculty/schedule", label: "Schedule" },
          { href: "/faculty/academics", label: "Academics" },
        ]}
      />
    </div>
  );
}
