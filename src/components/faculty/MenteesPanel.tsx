// src/components/faculty/MenteesPanel.tsx
//
// Mentees & Course Registration.
//   - Filterable cohort view (All / At-Risk <threshold / Pending Reg) with
//     live attendance + SGPA badges — thresholds read from catalog.
//   - Inspect & Advise opens a slide-over Drawer to Approve / Return CBCS
//     elective registrations and append longitudinal counseling notes.

"use client";

import React, { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Drawer } from "@/components/ui/drawer";
import { useFacultyGatekeeper } from "@/hooks/useFacultyGatekeeper";
import { getAuthHeaders, cn } from "@/lib/utils";
import { invalidateApiCache } from "@/hooks/useApiResource";
import {
  Users,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Search,
} from "lucide-react";
import type { FacultyGKMentee } from "@/lib/faculty-gatekeeper-types";
import {
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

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
      rows = rows.filter(
        (m) =>
          m.roll.toLowerCase().includes(q) || m.name.toLowerCase().includes(q),
      );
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
      body: JSON.stringify({
        menteeId: activeMentee.studentId,
        action: "NOTE",
        note: note.trim(),
      }),
    }).catch(() => undefined);
    setNote("");
  };

  if (loading && !state) {
    return (
      <FacultyCard title="Mentee Cohort" icon={Users}>
        <FacultyInlineLoading label="Loading mentees…" />
      </FacultyCard>
    );
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* Filters + search */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div
          className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label="Filter mentees"
        >
          {(
            [
              { k: "all", label: "All" },
              { k: "at-risk", label: `At-Risk <${minCiePct ?? "—"}%` },
              { k: "pending-reg", label: "Pending Reg" },
            ] as Array<{ k: Filter; label: string }>
          ).map((f) => {
            const active = filter === f.k;
            return (
              <button
                key={f.k}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f.k)}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                  active
                    ? "border-action-primary bg-action-primary text-white"
                    : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
                )}
              >
                {f.label}
              </button>
            );
          })}
        </div>
        <div className="relative sm:ml-auto">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search roll / name"
            aria-label="Search mentees"
            className="min-h-11 w-full rounded-lg border border-border bg-bg-surface pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring sm:w-60"
          />
        </div>
      </div>

      <FacultyCard
        title={`Mentee Cohort · ${mentees.length} student${mentees.length !== 1 ? "s" : ""}`}
        icon={Users}
      >
        <ul className="space-y-2">
          {mentees.map((m) => (
            <li
              key={m.studentId}
              className="flex flex-col gap-2 rounded-xl border border-border bg-bg-surface p-3 sm:flex-row sm:items-center sm:gap-3"
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-bg-elevated text-text-muted">
                  <Users className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-text-primary">
                    {m.roll} · {m.name}
                  </div>
                  <div className="text-xs text-text-muted">SGPA {m.sgpa ?? "—"}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0 sm:justify-end">
                {m.attendancePct != null && (
                  <Badge
                    variant={m.atRisk ? "error" : "success"}
                    className="text-[10px] tabular-nums"
                  >
                    {m.attendancePct}%
                  </Badge>
                )}
                {m.atRisk && (
                  <AlertTriangle
                    className="size-4 text-action-danger"
                    aria-label="At risk"
                  />
                )}
                <Badge
                  variant={m.regStatus === "ACTIVE" ? "success" : "dayout"}
                  className="text-[10px]"
                >
                  {m.regStatus === "ACTIVE" ? "REG OK" : m.regStatus}
                </Badge>
                <button
                  type="button"
                  className={facultyButtonClass("secondary", "sm", "min-h-11 sm:min-h-9")}
                  onClick={() => setActiveMentee(m)}
                >
                  Inspect &amp; Advise
                </button>
              </div>
            </li>
          ))}
          {mentees.length === 0 && (
            <li className="py-8 text-center text-sm text-text-muted">
              No mentees match the current filter.
            </li>
          )}
        </ul>
      </FacultyCard>

      {/* Slide-over drawer: Approve / Return + counseling note */}
      <Drawer
        isOpen={activeMentee != null}
        onClose={() => setActiveMentee(null)}
        title={
          activeMentee ? `${activeMentee.roll} · ${activeMentee.name}` : "Inspect"
        }
        placement="right"
        className="max-w-sm"
      >
        {activeMentee && (
          <div className="space-y-4 p-1">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-border bg-bg-elevated p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Attendance
                </div>
                <div
                  className={cn(
                    "mt-1 text-lg font-bold tabular-nums",
                    activeMentee.atRisk ? "text-action-danger" : "text-action-success",
                  )}
                >
                  {activeMentee.attendancePct ?? "—"}%
                </div>
              </div>
              <div className="rounded-xl border border-border bg-bg-elevated p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Reg Status
                </div>
                <div className="mt-1 text-sm font-bold text-text-primary">
                  {activeMentee.regStatus}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                className={facultyButtonClass("primary", "md", "flex-1")}
                onClick={() => approve(activeMentee.studentId)}
              >
                <CheckCircle2 className="size-4" aria-hidden="true" /> Approve
              </button>
              <button
                type="button"
                className={facultyButtonClass("secondary", "md", "flex-1")}
                onClick={() => ret(activeMentee.studentId)}
              >
                <XCircle className="size-4" aria-hidden="true" /> Return
              </button>
            </div>

            <div>
              <label
                htmlFor="mentee-counseling-note"
                className="mb-1 block text-sm font-medium text-text-secondary"
              >
                Longitudinal Counseling Note
              </label>
              <textarea
                id="mentee-counseling-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                placeholder="Advise, flag, or log the session…"
                className="w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring"
              />
              {noteSent && (
                <FacultyAlert tone="success" className="mt-2">
                  Note appended.
                </FacultyAlert>
              )}
              <button
                type="button"
                className={facultyButtonClass("secondary", "md", "mt-2 w-full")}
                onClick={appendNote}
                disabled={!note.trim()}
              >
                Append Note
              </button>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
