"use client";

import { useMemo, useState } from "react";
import { BookOpen, Check, Pencil, Plus, Users, X } from "lucide-react";
import type {
  AllocationView,
  FacultyRosterRow,
  RoomOption,
  SectionOption,
  TemplateView,
} from "./types";
import {
  buildSectionMap,
  categoryChipClass,
  subjectAccent,
} from "./timetable-model";
import { FacultyMultiSelect } from "./FacultyMultiSelect";
import { timetableRequest } from "./timetable-api";

const fieldClass =
  "min-h-9 w-full rounded-lg border border-border bg-bg-elevated px-2.5 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-action-primary disabled:opacity-50";
const labelClass = "mb-1 block text-[11px] font-semibold text-text-secondary";

export function AllocatePanel({
  template,
  allocations,
  sections,
  rooms,
  roster,
  facultyNames,
  busy,
  run,
}: {
  template: TemplateView | null;
  allocations: AllocationView[];
  sections: SectionOption[];
  rooms: RoomOption[];
  roster: FacultyRosterRow[];
  facultyNames: Map<string, string>;
  busy: boolean;
  run: (fn: () => Promise<unknown>, okText: string) => Promise<boolean>;
}) {
  const sectionById = useMemo(() => buildSectionMap(sections), [sections]);
  const [editingId, setEditingId] = useState<string | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const a of allocations) if (a.category) set.add(a.category);
    return [...set];
  }, [allocations]);

  const sortedAllocations = useMemo(
    () =>
      [...allocations].sort((a, b) => {
        const sa = sectionById.get(a.sectionId)?.code ?? a.sectionId;
        const sb = sectionById.get(b.sectionId)?.code ?? b.sectionId;
        return sa.localeCompare(sb) || a.sNo - b.sNo;
      }),
    [allocations, sectionById],
  );

  return (
    <div className="space-y-4">
      <section
        aria-label="Existing subject allocations"
        className="rounded-xl border border-border bg-bg-surface p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-text-primary">
            <BookOpen className="size-4 text-action-primary" aria-hidden />
            Subject allocations
            <span className="font-normal text-text-muted">
              · {allocations.length} subject{allocations.length === 1 ? "" : "s"}
            </span>
          </h3>
          <span className="text-[11px] text-text-muted">
            Edit lead / co-instructors, workload target, default room or category inline.
          </span>
        </div>

        {sortedAllocations.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-text-muted">
            No subjects allocated yet. Add the first subject allocation below — it will
            appear in the slot scheduler and workload KPIs immediately.
          </div>
        ) : (
          <div className="space-y-2">
            {sortedAllocations.map((allocation) => {
              const sectionCode =
                sectionById.get(allocation.sectionId)?.code ??
                allocation.sectionId.slice(0, 8);
              const accent = subjectAccent(allocation.courseCode || allocation.shortForm);
              const isEditing = editingId === allocation.id;
              return (
                <div
                  key={allocation.id}
                  className="rounded-lg border border-border bg-bg-elevated/40 p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <span
                        className={`mt-0.5 h-8 w-1 shrink-0 rounded-full ${accent.bar}`}
                        aria-hidden
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-text-secondary">
                            {sectionCode}
                          </span>
                          <span className="text-xs font-bold text-text-primary">
                            {allocation.subjectName || allocation.shortForm || "Untitled subject"}
                          </span>
                          <span className="text-[11px] text-text-muted">
                            {allocation.courseCode}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-px text-[10px] font-semibold uppercase ${categoryChipClass(
                              allocation.category,
                            )}`}
                          >
                            {allocation.category}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
                          <span>
                            Target{" "}
                            <span className="font-semibold text-text-primary">
                              {allocation.targetPeriods}
                            </span>{" "}
                            periods/week
                          </span>
                          <span>· default span {allocation.defaultSpan}</span>
                          <span>
                            · room{" "}
                            <span className="font-semibold text-text-primary">
                              {allocation.defaultRoomCode || "—"}
                            </span>
                          </span>
                          {allocation.workloadLabel && (
                            <span>· {allocation.workloadLabel}</span>
                          )}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          <Users className="size-3 text-text-muted" aria-hidden />
                          {allocation.facultyIds.length === 0 ? (
                            <span className="text-[11px] text-amber-700 dark:text-amber-300">
                              No faculty assigned
                            </span>
                          ) : (
                            allocation.facultyIds.map((id, index) => (
                              <span
                                key={id}
                                className="inline-flex items-center gap-1 rounded-full border border-border bg-bg-surface px-2 py-0.5 text-[11px] text-text-primary"
                              >
                                <span className="font-semibold">
                                  {facultyNames.get(id) ?? id.slice(0, 8)}
                                </span>
                                <span className="text-[9px] uppercase text-text-muted">
                                  {index === 0 ? "lead" : "co"}
                                </span>
                              </span>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingId((prev) => (prev === allocation.id ? null : allocation.id))
                      }
                      disabled={busy}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-text-primary hover:bg-bg-elevated disabled:opacity-50"
                    >
                      {isEditing ? (
                        <>
                          <X className="size-3.5" aria-hidden /> Close
                        </>
                      ) : (
                        <>
                          <Pencil className="size-3.5" aria-hidden /> Edit
                        </>
                      )}
                    </button>
                  </div>

                  {isEditing && (
                    <AllocationEditor
                      allocation={allocation}
                      roster={roster}
                      rooms={rooms}
                      categories={categories}
                      busy={busy}
                      run={run}
                      onDone={() => setEditingId(null)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <NewAllocationForm
        template={template}
        sections={sections}
        rooms={rooms}
        roster={roster}
        categories={categories}
        nextSNo={allocations.length + 1}
        busy={busy}
        run={run}
      />
    </div>
  );
}

/* ── Inline editor for one allocation ───────────────────────────────── */

function AllocationEditor({
  allocation,
  roster,
  rooms,
  categories,
  busy,
  run,
  onDone,
}: {
  allocation: AllocationView;
  roster: FacultyRosterRow[];
  rooms: RoomOption[];
  categories: string[];
  busy: boolean;
  run: (fn: () => Promise<unknown>, okText: string) => Promise<boolean>;
  onDone: () => void;
}) {
  const [facultyIds, setFacultyIds] = useState<string[]>(allocation.facultyIds);
  const [targetPeriods, setTargetPeriods] = useState(String(allocation.targetPeriods));
  const [category, setCategory] = useState(allocation.category);
  const [workloadLabel, setWorkloadLabel] = useState(allocation.workloadLabel);
  const [defaultRoomCode, setDefaultRoomCode] = useState(allocation.defaultRoomCode);
  const [localError, setLocalError] = useState<string | null>(null);

  const roomDatalistId = `tt-alloc-rooms-${allocation.id}`;
  const categoryDatalistId = `tt-alloc-cats-${allocation.id}`;

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setLocalError(null);
    const periods = Number(targetPeriods);
    if (!Number.isFinite(periods) || periods < 1) {
      setLocalError("Target periods must be a positive number.");
      return;
    }
    const body: Record<string, unknown> = {
      facultyIds,
      targetPeriods: periods,
      defaultRoomCode: defaultRoomCode.trim(),
      workloadLabel: workloadLabel.trim(),
    };
    if (category.trim()) body.category = category.trim();
    const ok = await run(
      () =>
        timetableRequest(
          `/api/admin/timetable/allocate/${encodeURIComponent(allocation.id)}`,
          "PATCH",
          body,
        ),
      "Allocation updated",
    );
    if (ok) onDone();
  }

  return (
    <form
      onSubmit={handleSave}
      className="mt-3 space-y-3 rounded-lg border border-action-primary/30 bg-bg-surface p-3"
      aria-label={`Edit allocation ${allocation.shortForm || allocation.subjectName}`}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className={labelClass}>Target periods / week</span>
          <input
            type="number"
            min={1}
            required
            value={targetPeriods}
            onChange={(e) => setTargetPeriods(e.target.value)}
            disabled={busy}
            className={fieldClass}
          />
        </label>
        <label className="block">
          <span className={labelClass}>Category</span>
          <input
            list={categoryDatalistId}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            disabled={busy}
            placeholder="e.g. THEORY / LAB"
            className={fieldClass}
          />
          <datalist id={categoryDatalistId}>
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className="block">
          <span className={labelClass}>Workload label</span>
          <input
            value={workloadLabel}
            onChange={(e) => setWorkloadLabel(e.target.value)}
            disabled={busy}
            placeholder="Optional label"
            className={fieldClass}
          />
        </label>
        <label className="block">
          <span className={labelClass}>Default room / lab</span>
          <input
            list={roomDatalistId}
            value={defaultRoomCode}
            onChange={(e) => setDefaultRoomCode(e.target.value)}
            disabled={busy}
            placeholder="Room code"
            className={fieldClass}
          />
          <datalist id={roomDatalistId}>
            {rooms.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name} · {r.category}
              </option>
            ))}
          </datalist>
        </label>
      </div>

      <div>
        <span className={labelClass}>Faculty — lead + co-instructors</span>
        <FacultyMultiSelect
          selected={facultyIds}
          roster={roster}
          onChange={setFacultyIds}
          disabled={busy}
        />
      </div>

      {localError && (
        <div
          role="alert"
          className="rounded-lg border border-action-danger/30 bg-action-danger/10 px-2.5 py-1.5 text-[11px] text-action-danger"
        >
          {localError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={onDone}
          disabled={busy}
          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-bg-elevated px-3 py-1.5 text-[11px] font-semibold text-text-secondary hover:text-text-primary disabled:opacity-50"
        >
          <X className="size-3.5" aria-hidden /> Cancel
        </button>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-action-primary px-3.5 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
        >
          <Check className="size-3.5" aria-hidden /> {busy ? "Saving…" : "Save allocation"}
        </button>
      </div>
    </form>
  );
}

/* ── Create a new subject allocation ────────────────────────────────── */

function NewAllocationForm({
  template,
  sections,
  rooms,
  roster,
  categories,
  nextSNo,
  busy,
  run,
}: {
  template: TemplateView | null;
  sections: SectionOption[];
  rooms: RoomOption[];
  roster: FacultyRosterRow[];
  categories: string[];
  nextSNo: number;
  busy: boolean;
  run: (fn: () => Promise<unknown>, okText: string) => Promise<boolean>;
}) {
  const [sectionId, setSectionId] = useState("");
  const [sNo, setSNo] = useState(String(nextSNo));
  const [courseCode, setCourseCode] = useState("");
  const [shortForm, setShortForm] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [category, setCategory] = useState("");
  const [workloadLabel, setWorkloadLabel] = useState("");
  const [targetPeriods, setTargetPeriods] = useState("");
  const [defaultSpan, setDefaultSpan] = useState("1");
  const [defaultRoomCode, setDefaultRoomCode] = useState("");
  const [facultyIds, setFacultyIds] = useState<string[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLocalError(null);
    if (!template) {
      setLocalError("Create a timetable template before allocating subjects.");
      return;
    }
    if (!sectionId) {
      setLocalError("Pick or enter a section id.");
      return;
    }
    if (!courseCode.trim() || !shortForm.trim() || !subjectName.trim()) {
      setLocalError("Course code, short form and subject name are required.");
      return;
    }
    const periods = Number(targetPeriods);
    if (!Number.isFinite(periods) || periods < 1) {
      setLocalError("Target periods / week must be a positive number.");
      return;
    }
    const span = Number(defaultSpan);
    const safeSpan = Number.isFinite(span) && span >= 1 ? Math.floor(span) : 1;
    const sNoNum = Number(sNo);
    const payload: Record<string, unknown> = {
      sectionId,
      sNo: Number.isFinite(sNoNum) && sNoNum > 0 ? Math.floor(sNoNum) : nextSNo,
      courseCode: courseCode.trim(),
      shortForm: shortForm.trim(),
      subjectName: subjectName.trim(),
      workloadLabel: workloadLabel.trim(),
      targetPeriods: periods,
      defaultSpan: safeSpan,
      defaultRoomCode: defaultRoomCode.trim(),
      facultyIds,
    };
    if (category.trim()) payload.category = category.trim();

    const ok = await run(
      () =>
        timetableRequest("/api/admin/timetable/allocate", "POST", {
          templateId: template.id,
          allocations: [payload],
        }),
      "Subject allocation created",
    );
    if (ok) {
      setCourseCode("");
      setShortForm("");
      setSubjectName("");
      setCategory("");
      setWorkloadLabel("");
      setTargetPeriods("");
      setDefaultSpan("1");
      setDefaultRoomCode("");
      setFacultyIds([]);
      setSNo(String(nextSNo + 1));
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-xl border border-border bg-bg-surface p-4"
      aria-label="Create subject allocation"
    >
      <div>
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-text-primary">
          <Plus className="size-4 text-action-primary" aria-hidden />
          Add a subject allocation
        </h3>
        <p className="mt-0.5 text-[11px] text-text-muted">
          Assign a subject to a section with its weekly workload target, default span, room
          and faculty (lead + co-instructors).
        </p>
      </div>

      {!template && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-700 dark:text-amber-300">
          No timetable template is loaded. Create a DRAFT template first, then come back
          to allocate subjects.
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className={labelClass}>Section</span>
          {sections.length > 0 ? (
            <select
              required
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              disabled={busy}
              className={fieldClass}
            >
              <option value="">Pick a section…</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code}
                </option>
              ))}
            </select>
          ) : (
            <>
              <input
                required
                value={sectionId}
                onChange={(e) => setSectionId(e.target.value)}
                disabled={busy}
                placeholder="Section UUID (no sections loaded)"
                className={fieldClass}
              />
              <span className="mt-0.5 block text-[10px] text-amber-700 dark:text-amber-300">
                institution.sections returned no rows for this scope.
              </span>
            </>
          )}
        </label>

        <label className="block">
          <span className={labelClass}>S.No</span>
          <input
            type="number"
            min={1}
            value={sNo}
            onChange={(e) => setSNo(e.target.value)}
            disabled={busy}
            className={fieldClass}
          />
        </label>

        <label className="block">
          <span className={labelClass}>Course code</span>
          <input
            required
            value={courseCode}
            onChange={(e) => setCourseCode(e.target.value)}
            disabled={busy}
            placeholder="e.g. CS301"
            className={fieldClass}
          />
        </label>

        <label className="block">
          <span className={labelClass}>Short form</span>
          <input
            required
            value={shortForm}
            onChange={(e) => setShortForm(e.target.value)}
            disabled={busy}
            placeholder="e.g. DBMS"
            className={fieldClass}
          />
        </label>

        <label className="block sm:col-span-2">
          <span className={labelClass}>Subject name</span>
          <input
            required
            value={subjectName}
            onChange={(e) => setSubjectName(e.target.value)}
            disabled={busy}
            placeholder="Full subject title"
            className={fieldClass}
          />
        </label>

        <label className="block">
          <span className={labelClass}>Category</span>
          <input
            list="tt-new-alloc-categories"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            disabled={busy}
            placeholder="e.g. THEORY / LAB"
            className={fieldClass}
          />
          <datalist id="tt-new-alloc-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>

        <label className="block">
          <span className={labelClass}>Workload label</span>
          <input
            value={workloadLabel}
            onChange={(e) => setWorkloadLabel(e.target.value)}
            disabled={busy}
            placeholder="Optional label"
            className={fieldClass}
          />
        </label>

        <label className="block">
          <span className={labelClass}>Target periods / week</span>
          <input
            type="number"
            min={1}
            required
            value={targetPeriods}
            onChange={(e) => setTargetPeriods(e.target.value)}
            disabled={busy}
            placeholder="e.g. 4"
            className={fieldClass}
          />
        </label>

        <label className="block">
          <span className={labelClass}>Default span</span>
          <input
            type="number"
            min={1}
            value={defaultSpan}
            onChange={(e) => setDefaultSpan(e.target.value)}
            disabled={busy}
            className={fieldClass}
          />
        </label>

        <label className="block">
          <span className={labelClass}>Default room / lab</span>
          <input
            list="tt-new-alloc-rooms"
            value={defaultRoomCode}
            onChange={(e) => setDefaultRoomCode(e.target.value)}
            disabled={busy}
            placeholder="Room code"
            className={fieldClass}
          />
          <datalist id="tt-new-alloc-rooms">
            {rooms.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name} · {r.category}
              </option>
            ))}
          </datalist>
        </label>
      </div>

      <div>
        <span className={labelClass}>Faculty — lead first, then co-instructors</span>
        <FacultyMultiSelect
          selected={facultyIds}
          roster={roster}
          onChange={setFacultyIds}
          disabled={busy}
        />
      </div>

      {localError && (
        <div
          role="alert"
          className="rounded-lg border border-action-danger/30 bg-action-danger/10 px-3 py-2 text-[11px] text-action-danger"
        >
          {localError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="submit"
          disabled={busy || !template}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-action-primary px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          <Plus className="size-3.5" aria-hidden />
          {busy ? "Saving…" : "Add allocation"}
        </button>
      </div>
    </form>
  );
}
