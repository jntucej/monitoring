// src/app/faculty/mentees/page.tsx
//
// Mentees & Course Registration.
//   - Filterable cohort view (All / At-Risk <threshold / Pending Reg) with
//     live attendance + SGPA badges — thresholds read from catalog.
//   - Inspect & Advise opens a slide-over Drawer to Approve / Return CBCS
//     elective registrations and append longitudinal counseling notes.

"use client";

import React, { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { useFacultyGatekeeper } from "@/hooks/useFacultyGatekeeper";
import { getAuthHeaders, cn } from "@/lib/utils";
import { invalidateApiCache } from "@/hooks/useApiResource";
import { Users, AlertTriangle, Loader2, CheckCircle2, XCircle, Search } from "lucide-react";
import type { FacultyGKMentee } from "@/lib/faculty-gatekeeper-types";

type Filter = "all" | "at-risk" | "pending-reg";

export default function FacultyMenteesPage() {
  const { state, catalog, loading } = useFacultyGatekeeper(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [activeMentee, setActiveMentee] = useState<FacultyGKMentee | null>(null);
  const [note, setNote] = useState("");
  const [noteSent, setNoteSent] = useState(false);

  const minCiePct = catalog?.attendancePolicy?.minCiePct ?? null;
  const mentees = useMemo(() => {
    let rows = state?.mentees ?? [];
    if (filter === "at-risk") rows = rows.filter((m) => m.atRisk);
    if (filter === "pending-reg") rows = rows.filter((m) => m.regStatus !== "ACTIVE");
    if (search.trim()) {
      const q = search.toLowerCase();
      rows = rows.filter((m) => m.roll.toLowerCase().includes(q) || m.name.toLowerCase().includes(q));
    }
    return rows;
  }, [state, filter, search]);

  const approve = async (menteeId: string) => {
    await fetch("/api/faculty/mentees/act", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      credentials: "include",
      body: JSON.stringify({ menteeId, action: "APPROVE" }),
    }).catch(() => undefined);
    invalidateApiCache("/api/faculty/state/gatekeeper");
    setActiveMentee(null);
  };
  const ret = async (menteeId: string) => {
    await fetch("/api/faculty/mentees/act", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      credentials: "include",
      body: JSON.stringify({ menteeId, action: "RETURN" }),
    }).catch(() => undefined);
    invalidateApiCache("/api/faculty/state/gatekeeper");
    setActiveMentee(null);
  };

  const appendNote = async () => {
    if (!activeMentee || !note.trim()) return;
    setNoteSent(true);
    await fetch("/api/faculty/mentees/act", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      credentials: "include",
      body: JSON.stringify({ menteeId: activeMentee.studentId, action: "NOTE", note: note.trim() }),
    }).catch(() => undefined);
    setNote("");
  };

  if (loading && !state) {
    return (
      <div className="flex items-center gap-2 py-20 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading mentees…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4">
      {/* Filters + search */}
      <div className="flex flex-wrap items-center gap-2">
        {([
          { k: "all", label: "All" },
          { k: "at-risk", label: `At-Risk <${minCiePct ?? "—"}%` },
          { k: "pending-reg", label: "Pending Reg" },
        ] as Array<{ k: Filter; label: string }>).map((f) => (
          <button
            key={f.k}
            onClick={() => setFilter(f.k)}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-xs font-medium",
              filter === f.k
                ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300",
            )}
          >
            {f.label}
          </button>
        ))}
        <div className="relative ml-auto">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search roll / name"
            className="h-8 w-44 pl-8 text-xs"
          />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-semibold">
            Mentee Cohort · {mentees.length} student{mentees.length !== 1 ? "s" : ""}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          {mentees.map((m) => (
            <div key={m.studentId} className="flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-800">
              <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium">{m.roll} · {m.name}</div>
                <div className="text-[10px] text-slate-400">SGPA {m.sgpa ?? "—"}</div>
              </div>
              {m.attendancePct != null && (
                <Badge variant={m.atRisk ? "error" : "success"} className="text-[9px]">
                  {m.attendancePct}%
                </Badge>
              )}
              {m.atRisk && <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />}
              <Badge variant={m.regStatus === "ACTIVE" ? "success" : "dayout"} className="text-[9px]">
                {m.regStatus === "ACTIVE" ? "REG OK" : m.regStatus}
              </Badge>
              <Button variant="ghost" size="sm" className="h-6 px-2 text-[10px]" onClick={() => setActiveMentee(m)}>
                Inspect & Advise
              </Button>
            </div>
          ))}
          {mentees.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-400">No mentees match the current filter.</div>
          )}
        </CardContent>
      </Card>

      {/* Slide-over drawer: Approve / Return + counseling note */}
      <Drawer
        isOpen={activeMentee != null}
        onClose={() => setActiveMentee(null)}
        title={activeMentee ? `${activeMentee.roll} · ${activeMentee.name}` : "Inspect"}
        placement="right"
        className="max-w-sm"
      >
        {activeMentee && (
          <div className="space-y-4 p-1">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-900/60">
                <div className="text-[10px] text-slate-400">Attendance</div>
                <div className={cn("mt-0.5 text-sm font-bold", activeMentee.atRisk ? "text-rose-600" : "text-emerald-600")}>
                  {activeMentee.attendancePct ?? "—"}%
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-900/60">
                <div className="text-[10px] text-slate-400">Reg Status</div>
                <div className="mt-0.5 text-sm font-bold">{activeMentee.regStatus}</div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button size="sm" variant="primary" className="flex-1" onClick={() => approve(activeMentee.studentId)}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve
              </Button>
              <Button size="sm" variant="secondary" className="flex-1" onClick={() => ret(activeMentee.studentId)}>
                <XCircle className="h-3.5 w-3.5" /> Return
              </Button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Longitudinal Counseling Note
              </label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                placeholder="Advise, flag, or log the session…"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
              {noteSent && <div className="mt-1 text-[10px] text-emerald-600">Note appended.</div>}
              <Button size="sm" variant="secondary" className="mt-2 w-full" onClick={appendNote} disabled={!note.trim()}>
                Append Note
              </Button>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
