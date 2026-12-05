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
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import React, { useMemo, useState, Suspense } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
import { Check, ArrowRight } from "lucide-react";

function SpatialFocusBanner() {
  const { focusUserId, focusDate } = useRosterFocus();
  if (!focusUserId) return null;
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs dark:border-emerald-800 dark:bg-emerald-900/30">
      <span className="text-emerald-800 dark:text-emerald-200">
        <b>From Spatial Map:</b> focused on <code className="font-mono">{focusUserId}</code> · {focusDate}
      </span>
      <span className="text-[10px] text-emerald-600 dark:text-emerald-400">Timeline Grid ↔ Spatial Map loop active</span>
    </div>
  );
}
import { SchemaFormDrawer } from "@/components/faculty/SchemaFormDrawer";
import {
  CalendarDays,
  FlaskConical,
  UserCog,
  Search,
  MapPin,
  Loader2,
} from "lucide-react";

const LAUNCHERS: Array<{
  key: "class_reschedule" | "lab_swap" | "leave_delegation";
  label: string;
  hint: string;
  icon: "calendar" | "lab" | "delegate";
}> = [
  { key: "class_reschedule", label: "Class Reschedule / Makeup Slot", hint: "1-Click Telegram Eligible", icon: "calendar" },
  { key: "lab_swap", label: "Laboratory Mutual Slot Swap", hint: "1-Click Telegram Eligible", icon: "lab" },
  { key: "leave_delegation", label: "Nominate Leave Delegate", hint: "HOD / Principal Activation", icon: "delegate" },
];

interface TodaySession {
  sessionId: string;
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
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-400">
          Loading schedule…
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

  const facilities = useMemo(
    () => (catalog?.facilities ?? []).filter((f) => f.category === "block" || f.category === "classroom" || f.category === "lab"),
    [catalog],
  );

  const dirs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return facilities;
    return facilities.filter(
      (f) => f.name.toLowerCase().includes(q) || (f.code ?? "").toLowerCase().includes(q),
    );
  }, [facilities, search]);

  const launcherIcon = (icon: string) => {
    if (icon === "lab") return <FlaskConical className="h-4 w-4" />;
    if (icon === "delegate") return <UserCog className="h-4 w-4" />;
    return <CalendarDays className="h-4 w-4" />;
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4">
      {/* Bidirectional roster <-> spatial toggle (Area 2: department) */}
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-semibold">Faculty Schedule · Swaps · Delegation</div>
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
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <CalendarDays className="h-4 w-4 text-slate-400" />
            Next up today
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {todaySessions.length === 0 ? (
            <p className="text-xs text-slate-400">No sessions scheduled today.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {todaySessions.slice(0, 4).map((s) => {
                const isPending = s.confirmationState === "PENDING" || s.confirmationState === "NOT_SCHEDULED";
                return (
                  <li
                    key={s.sessionId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/40"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {s.className} · Period {s.periodNo}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {s.startTime}
                        {s.hall ? ` · ${s.hall}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={isPending ? "dayout" : "success"} dot={false} className="text-[10px]">
                        {s.confirmationState === "CONFIRMED" ? "CONFIRMED" : isPending ? "PENDING" : s.confirmationState}
                      </Badge>
                      {isPending && (
                        <Button size="sm" variant="secondary" disabled={confirmBusy} onClick={() => confirmSession(s.sessionId)}>
                          {confirmOk ? <Check className="h-3 w-3" /> : <ArrowRight className="h-3 w-3" />}
                          Confirm
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => setOpenKey("class_reschedule")}>
                        Reschedule
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* My classes' weekly timetable (real schedule data, scoped to my classes) */}
      <MyTimetableCard
        focusOptions={focusOptions}
        schedule={fstate?.schedule}
        focusClassId={focusClassId}
      />

      {/* 1-click form launchers */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {LAUNCHERS.map((l) => (
          <Card key={l.key} className="cursor-pointer hover:border-slate-400 dark:hover:border-slate-600">
            <CardContent className="p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {launcherIcon(l.icon)}
                </span>
                <div>
                  <div className="text-xs font-semibold">{l.label}</div>
                  <div className="text-[10px] text-slate-400">{l.hint}</div>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3 w-full justify-between"
                onClick={() => setOpenKey(l.key)}
              >
                Launch Form <Loader2 className="h-3 w-3 opacity-0" />
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Live outbox / today's slots (from state) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-semibold">Today's Slots & Delegation State</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {state?.leaveDelegate.active ? (
            <div className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-xs dark:bg-amber-900/40">
              <span className="font-medium text-amber-800 dark:text-amber-200">
                <UserCog className="mr-1.5 inline h-3.5 w-3.5" />
                Leave Delegate active: {state.leaveDelegate.delegateLabel} · {state.leaveDelegate.window}
              </span>
              <Badge variant="dayout" className="text-[9px]">DELEGATED</Badge>
            </div>
          ) : (
            <div className="text-xs text-slate-400">No active leave delegation.</div>
          )}
          {loading && !state && (
            <div className="flex items-center gap-2 py-4 text-xs text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading schedule state…
            </div>
          )}
        </CardContent>
      </Card>

      {/* Strictly static campus wayfinding directory */}
      <Card>
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold">
            Campus Wayfinding · Static Directory
            <span className="ml-2 text-[10px] font-normal text-slate-400">strictly static — no GPS, no live geofence</span>
          </CardTitle>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search block / classroom / lab" className="h-8 w-48 pl-8 text-xs" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {dirs.map((f) => (
              <div key={f.code} className="flex items-center gap-2.5 rounded-lg border border-slate-100 px-3 py-2.5 dark:border-slate-800">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium">{f.name}</div>
                  <div className="text-[10px] text-slate-400">{f.category} · {f.code}</div>
                </div>
                {f.config && (
                  <Badge variant="leave" className="shrink-0 text-[9px]">
                    {String(f.config.zone ?? f.config.floor ?? "")}
                  </Badge>
                )}
              </div>
            ))}
            {dirs.length === 0 && (
              <div className="col-span-full py-8 text-center text-xs text-slate-400">
                {search ? "No static wayfinding entries match." : "Campus topology not yet loaded."}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* SchemaFormDrawer (single renderer for all 5 faculty forms) */}
      <SchemaFormDrawer
        isOpen={openKey != null}
        onClose={() => setOpenKey(null)}
        formKey={openKey ?? ""}
      />      <DrillDownNav links={ [
  { href: "/faculty", label: "Home" },
] } />

    </div>
  );
}
