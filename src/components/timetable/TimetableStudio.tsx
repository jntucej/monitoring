"use client";

import { useCallback, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  Send,
  ShieldCheck,
} from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useCatalog } from "@/hooks/useCatalog";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { CardDiv } from "@/components/dashboard/dashboard-shared";
import {
  canManageTimetable,
  canViewTimetable,
} from "@/lib/timetable-roles";
import type {
  ActiveTemplateOption,
  AllocationView,
  ChangeRequestResult,
  EntryView,
  FacultyRosterRow,
  LintDiagnostic,
  RoomOption,
  SectionOption,
  TemplateView,
  TimetableCatalogResponse,
} from "./types";
import {
  buildWorkload,
  formatDue,
  nonBreakSlots,
  normalizeAllocation,
  normalizeEntry,
  normalizeGovernanceTiers,
  normalizeSections,
  normalizeTemplate,
  workingDayOptions,
} from "./timetable-model";
import {
  errorDiagnostics,
  errorMessage,
  timetableRequest,
} from "./timetable-api";
import { KpiCards } from "./KpiCards";
import { WeeklyGrid } from "./WeeklyGrid";
import { SlotScheduleForm, type EntryMutationPayload, type SlotDraftInitial } from "./SlotScheduleForm";
import { AllocatePanel } from "./AllocatePanel";
import { TemplateForm, type TemplateFormPayload } from "./TemplateForm";
import { GovernanceTiers } from "./GovernanceTiers";

type Tab = "grid" | "allocate" | "template" | "lint" | "publish";

interface Notice {
  kind: "ok" | "err";
  text: string;
  diagnostics?: LintDiagnostic[];
}

const ROSTER_URL = "/api/admin/timetable/allocate";
const TEMPLATE_URL = "/api/admin/timetable/template";

/**
 * TimetableStudio — the Zero-Hardcoded Class Timetable & Workload Studio.
 *
 * ONE role-aware component wired across HOD / faculty / admin surfaces:
 *   - manage roles (HOD / principal / admin / sysadmin / OIE / exam_branch /
 *     timetable_committee) get the full studio: allocate subjects + lead/co
 *     faculty, slot the weekly grid, run the kernel linter and publish.
 *   - view roles (faculty / student + every manage role) get the read-only
 *     grid, KPI strip and can never dead-end: "Request Timetable Change"
 *     forwards the full context bundle up the Steward → Owner → Custodian chain.
 *
 * Zero hardcoding: days, periods, break/lunch boundaries, rooms/labs,
 * governance tiers, workload math and role authority all come from the live
 * DB (catalog + timetable APIs + kernel modules). Nothing is declared here.
 */
export function TimetableStudio({
  roleLabel = "Timetable",
  purpose,
}: {
  roleLabel?: string;
  purpose?: string;
}) {
  const role = useAuthStore((s) => s.role);
  const canView = canViewTimetable(role ?? undefined);
  const roleCanManage = canManageTimetable(role ?? undefined);

  const {
    data: studioResponse,
    loading,
    error,
    refresh,
  } = useApiResource<TimetableCatalogResponse>(TEMPLATE_URL, {
    ttlMs: 30_000,
    enabled: canView,
  });

  const { catalog, refresh: refreshCatalog } = useCatalog(canView);

  const {
    data: rosterResponse,
    error: rosterError,
  } = useApiResource<{ success: boolean; data: FacultyRosterRow[] }>(
    ROSTER_URL,
    { ttlMs: 60_000, enabled: canView && roleCanManage },
  );

  const studio = studioResponse?.data ?? null;
  const canManage = roleCanManage && (studio?.canManage ?? true);

  const [tab, setTab] = useState<Tab>("grid");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [highlightFacultyId, setHighlightFacultyId] = useState<string | null>(null);
  const [slotDraft, setSlotDraft] = useState<SlotDraftInitial | null>(null);
  const [editingEntry, setEditingEntry] = useState<EntryView | null>(null);

  /* ── Normalized view models (all DB-derived) ───────────────────── */
  const template: TemplateView | null = useMemo(
    () => normalizeTemplate(studio?.template),
    [studio?.template],
  );
  const allocations: AllocationView[] = useMemo(
    () => (studio?.allocations ?? []).map(normalizeAllocation),
    [studio?.allocations],
  );
  const entries: EntryView[] = useMemo(
    () => (studio?.entries ?? []).map(normalizeEntry),
    [studio?.entries],
  );
  const sections: SectionOption[] = useMemo(
    () => normalizeSections(studio?.sections),
    [studio?.sections],
  );
  const lint: LintDiagnostic[] = studio?.lintDiagnostics ?? [];
  const lintErrors = useMemo(
    () => lint.filter((d) => d.severity === "error"),
    [lint],
  );
  const workload = useMemo(
    () => buildWorkload(allocations, entries),
    [allocations, entries],
  );

  const roster: FacultyRosterRow[] = rosterResponse?.data ?? [];
  const facultyNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of roster) {
      map.set(row.id, row.name?.trim() || row.email?.trim() || row.id.slice(0, 8));
    }
    for (const allocation of allocations) {
      for (const id of allocation.facultyIds) {
        if (!map.has(id)) map.set(id, id.slice(0, 8));
      }
    }
    return map;
  }, [roster, allocations]);

  const rooms: RoomOption[] = useMemo(
    () => catalog?.roomsAndLabs ?? [],
    [catalog?.roomsAndLabs],
  );
  const activeTemplates: ActiveTemplateOption[] = useMemo(
    () => catalog?.activeTemplates ?? [],
    [catalog?.activeTemplates],
  );

  const governanceTiers = useMemo(() => {
    const fromCatalog = catalog?.timetableGovernance?.tiers;
    const fromStudio = studio?.governance?.tiers;
    const source =
      Array.isArray(fromCatalog) && fromCatalog.length > 0
        ? fromCatalog
        : fromStudio;
    return normalizeGovernanceTiers(source);
  }, [catalog?.timetableGovernance, studio?.governance]);

  const dayOptions = useMemo(
    () => workingDayOptions(activeTemplates, template),
    [activeTemplates, template],
  );

  const firstTeachingPeriod = useMemo(() => {
    const first = nonBreakSlots(template?.slots ?? [])[0];
    return first?.period ?? 1;
  }, [template]);

  /* ── Cache invalidation + mutation runner ──────────────────────── */
  const invalidate = useCallback(async () => {
    invalidateApiCache(["/api/admin/timetable", "/api/config/catalog"]);
    await Promise.all([refresh(), refreshCatalog()]);
  }, [refresh, refreshCatalog]);

  const run = useCallback(
    async (fn: () => Promise<unknown>, okText: string): Promise<boolean> => {
      setBusy(true);
      setNotice(null);
      try {
        await fn();
        await invalidate();
        setNotice({ kind: "ok", text: okText });
        return true;
      } catch (e) {
        setNotice({
          kind: "err",
          text: errorMessage(e),
          diagnostics: errorDiagnostics(e),
        });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [invalidate],
  );

  /* ── Mutations (manage roles only; server re-checks authority) ─── */
  const createTemplate = useCallback(
    async (payload: TemplateFormPayload) => {
      const ok = await run(
        () =>
          timetableRequest(
            TEMPLATE_URL,
            "POST",
            payload as unknown as Record<string, unknown>,
          ),
        "DRAFT template created",
      );
      if (ok) await refreshCatalog();
      return ok;
    },
    [run, refreshCatalog],
  );

  const submitSlot = useCallback(
    async (payload: EntryMutationPayload, editingId: string | null) => {
      if (!template) return false;
      const body = payload as unknown as Record<string, unknown>;
      const ok = editingId
        ? await run(
            () =>
              timetableRequest(
                `/api/admin/timetable/entries/${encodeURIComponent(editingId)}`,
                "PATCH",
                body,
              ),
            "Slot updated",
          )
        : await run(
            () =>
              timetableRequest("/api/admin/timetable/entries", "POST", {
                templateId: template.id,
                ...body,
              }),
            "Slot scheduled",
          );
      if (ok) {
        setSlotDraft(null);
        setEditingEntry(null);
      }
      return ok;
    },
    [run, template],
  );

  const toggleEntryStatus = useCallback(
    async (entry: EntryView) => {
      const next = entry.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
      await run(
        () =>
          timetableRequest(
            `/api/admin/timetable/entries/${encodeURIComponent(entry.id)}`,
            "PATCH",
            { status: next },
          ),
        `Slot marked ${next}`,
      );
    },
    [run],
  );

  const deleteEntry = useCallback(
    async (entry: EntryView) => {
      const ok = await run(
        () =>
          timetableRequest(
            `/api/admin/timetable/entries/${encodeURIComponent(entry.id)}`,
            "DELETE",
          ),
        "Slot deleted",
      );
      if (ok && editingEntry?.id === entry.id) setEditingEntry(null);
    },
    [run, editingEntry],
  );

  const publish = useCallback(async () => {
    if (!template) return;
    await run(
      () =>
        timetableRequest("/api/admin/timetable/publish", "POST", {
          templateId: template.id,
        }),
      "Timetable published",
    );
  }, [run, template]);

  /* ── Role gate ─────────────────────────────────────────────────── */
  if (!canView) {
    return (
      <CardDiv className="flex flex-col items-center gap-2 p-8 text-center">
        <Lock className="size-8 text-text-muted" aria-hidden />
        <div className="text-sm font-semibold text-text-primary">
          No access to the timetable studio
        </div>
        <div className="text-xs text-text-muted">
          Role <span className="font-mono">{role ?? "unknown"}</span> cannot open it.
          Ask your HOD or admin.
        </div>
      </CardDiv>
    );
  }

  const tabs: { key: Tab; label: string; manageOnly?: boolean }[] = [
    { key: "grid", label: "Weekly grid" },
    { key: "allocate", label: "Allocate", manageOnly: true },
    { key: "template", label: "Template & governance" },
    { key: "lint", label: "Lint" },
    { key: "publish", label: "Publish", manageOnly: true },
  ];
  const visibleTabs = tabs.filter((t) => !t.manageOnly || canManage);
  const activeTab: Tab = visibleTabs.some((t) => t.key === tab) ? tab : "grid";

  const roleNoun = template ? `Template ${template.code || template.id.slice(0, 8)}` : "No template";
  const slotInitial: SlotDraftInitial = slotDraft ?? {
    dayOfWeek: dayOptions[0] ?? template?.workingDays[0] ?? "",
    startPeriod: firstTeachingPeriod,
    spanPeriods: 1,
  };
  const slotFormOpen =
    canManage && !!template && (slotDraft !== null || editingEntry !== null);

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel={roleLabel}
        purpose={
          purpose ??
          "Plan the weekly class timetable and workload, slot by slot, with zero hardcoded periods."
        }
        contextLabel={roleNoun}
        statusTone={lintErrors.length ? "critical" : "ok"}
        statusSummary={
          loading && !studio
            ? "Loading timetable catalog…"
            : lintErrors.length
              ? `${lintErrors.length} lint issue(s) block publish`
              : `${entries.length} slot(s) · ${allocations.length} allocation(s) · ${workload.totals.scheduled_periods}/${workload.totals.target_periods} periods`
        }
        primaryAction={{
          label: "Refresh",
          onClick: () => void invalidate(),
          loading,
        }}
        secondaryActions={[
          {
            label: "Request Timetable Change",
            onClick: () => {
              document
                .getElementById("tt-request-change")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
              const field = document.getElementById(
                "tt-request-reason",
              ) as HTMLTextAreaElement | null;
              field?.focus({ preventScroll: true });
            },
          },
        ]}
      />

      {notice && (
        <div
          role={notice.kind === "err" ? "alert" : "status"}
          className={
            "rounded-lg border px-3 py-2 text-xs " +
            (notice.kind === "ok"
              ? "border-action-success/30 bg-action-success/10 font-medium text-action-success"
              : "border-action-danger/30 bg-action-danger/10 text-action-danger")
          }
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="font-medium">{notice.text}</div>
              {notice.diagnostics && notice.diagnostics.length > 0 && (
                <ul className="space-y-0.5">
                  {notice.diagnostics.map((d, i) => (
                    <li key={`${d.code}-${i}`} className="font-mono text-[11px]">
                      [{d.code}] {d.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notice"
              className="shrink-0 text-[11px] font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {rosterError && roleCanManage && (
        <div
          role="alert"
          className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-300"
        >
          Faculty roster could not be loaded ({rosterError}). Allocation still works, but the
          picker is empty — retry with the page refresh button.
        </div>
      )}

      {/* Tab rail */}
      <div
        role="tablist"
        aria-label="Timetable studio sections"
        className="flex flex-wrap gap-1 rounded-lg border border-border bg-bg-surface p-1"
      >
        {visibleTabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={activeTab === t.key}
            onClick={() => setTab(t.key)}
            className={
              "min-h-9 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors " +
              (activeTab === t.key
                ? "bg-action-primary text-white"
                : "text-text-muted hover:bg-bg-elevated hover:text-text-primary")
            }
          >
            {t.label}
            {t.key === "lint" && lint.length > 0 && (
              <span
                className={
                  "ml-1.5 rounded px-1 text-[10px] tabular-nums " +
                  (activeTab === t.key
                    ? "bg-white/20"
                    : lintErrors.length > 0
                      ? "bg-action-danger/15 text-action-danger"
                      : "bg-action-warning/15 text-action-warning")
                }
              >
                {lint.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading && !studio ? (
        <CardDiv className="flex items-center justify-center gap-2 p-8 text-sm text-text-muted">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading timetable studio…
        </CardDiv>
      ) : error && !studio ? (
        <CardDiv className="flex items-center gap-2 p-4 text-xs text-action-danger">
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span>Could not load the timetable catalog: {error}</span>
        </CardDiv>
      ) : (
        <>
          {activeTab === "grid" && (
            <div className="space-y-4">
              <KpiCards
                template={template}
                allocations={allocations}
                entries={entries}
                lint={lint}
                workload={workload}
                facultyNames={facultyNames}
                highlightFacultyId={highlightFacultyId}
                onHighlight={setHighlightFacultyId}
              />

              {slotFormOpen && (
                <SlotScheduleForm
                  key={
                    editingEntry?.id ??
                    `draft-${slotDraft?.dayOfWeek ?? ""}-${slotDraft?.startPeriod ?? ""}`
                  }
                  template={template}
                  allocations={allocations}
                  sections={sections}
                  rooms={rooms}
                  dayOptions={dayOptions}
                  initial={slotInitial}
                  editing={editingEntry}
                  busy={busy}
                  onSubmit={submitSlot}
                  onCancel={() => {
                    setSlotDraft(null);
                    setEditingEntry(null);
                  }}
                />
              )}

              <WeeklyGrid
                template={template}
                allocations={allocations}
                entries={entries}
                sections={sections}
                facultyNames={facultyNames}
                highlightFacultyId={highlightFacultyId}
                canManage={canManage}
                busy={busy}
                onAddSlotAt={(day, startPeriod) => {
                  setEditingEntry(null);
                  setSlotDraft({ dayOfWeek: day, startPeriod, spanPeriods: 1 });
                }}
                onEditEntry={(entry) => {
                  setSlotDraft(null);
                  setEditingEntry(entry);
                }}
                onDeleteEntry={(entry) => void deleteEntry(entry)}
                onToggleStatus={(entry) => void toggleEntryStatus(entry)}
              />
            </div>
          )}

          {activeTab === "allocate" && canManage && (
            <AllocatePanel
              template={template}
              allocations={allocations}
              sections={sections}
              rooms={rooms}
              roster={roster}
              facultyNames={facultyNames}
              busy={busy}
              run={run}
            />
          )}

          {activeTab === "template" && (
            <div className="space-y-4">
              <TemplateTabContent
                activeTemplates={activeTemplates}
                governanceTiers={governanceTiers}
                canManage={canManage}
                busy={busy}
                onCreate={createTemplate}
              />
            </div>
          )}

          {activeTab === "lint" && <LintPanel lint={lint} />}

          {activeTab === "publish" && canManage && (
            <PublishPanel
              template={template}
              entries={entries}
              lint={lint}
              busy={busy}
              onPublish={() => void publish()}
            />
          )}

          <RequestChangePanel templateId={template?.id} />
        </>
      )}
    </div>
  );
}

/* ── Template tab (DB-driven template list + governance bands) ──────── */
function TemplateTabContent({
  activeTemplates,
  governanceTiers,
  canManage,
  busy,
  onCreate,
}: {
  activeTemplates: ActiveTemplateOption[];
  governanceTiers: ReturnType<typeof normalizeGovernanceTiers>;
  canManage: boolean;
  busy: boolean;
  onCreate: (payload: TemplateFormPayload) => Promise<boolean>;
}) {
  return (
    <>
      <section
        aria-label="Timetable governance tiers"
        className="rounded-xl border border-border bg-bg-surface p-4"
      >
        <div className="mb-1 flex items-center gap-1.5 text-sm font-bold text-text-primary">
          <ShieldCheck className="size-4 text-action-primary" aria-hidden />
          Governance tiers
        </div>
        <p className="mb-3 text-[11px] text-text-muted">
          Steward → Owner → Custodian authority loaded from{" "}
          <span className="font-mono">institution.timetable_governance</span>. Callers without
          authority forward the full context bundle to the next tier.
        </p>
        <GovernanceTiers tiers={governanceTiers} />
        {activeTemplates.length > 0 && (
          <div className="mt-3 border-t border-border pt-3">
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted">
              Active templates in catalog ({activeTemplates.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeTemplates.map((tpl) => (
                <span
                  key={`${tpl.code}-${tpl.academicYear}-${tpl.regulationCode}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg-elevated px-2 py-0.5 text-[11px] text-text-primary"
                >
                  <span className="font-mono font-semibold">{tpl.code || "—"}</span>
                  <span className="text-text-muted">{tpl.academicYear}</span>
                  <span className="rounded bg-action-primary/10 px-1 text-[10px] font-semibold text-action-primary">
                    {tpl.status}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {canManage ? (
        <section
          aria-label="Create timetable template"
          className="rounded-xl border border-border bg-bg-surface p-4"
        >
          <div className="mb-3">
            <h3 className="text-sm font-bold text-text-primary">Create a DRAFT template</h3>
            <p className="mt-0.5 text-[11px] text-text-muted">
              Every day, period and break boundary you define here becomes the live structure
              for the weekly grid, the linter and the slot scheduler.
            </p>
          </div>
          <TemplateForm
            activeTemplates={activeTemplates}
            busy={busy}
            onSubmit={onCreate}
          />
        </section>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-bg-surface p-4 text-xs text-text-muted">
          Template creation is restricted to timetable stewards and owners. Use{" "}
          <span className="font-semibold text-text-secondary">Request Timetable Change</span>{" "}
          below to forward a request with full context.
        </div>
      )}
    </>
  );
}

/* ── Lint tab ──────────────────────────────────────────────────────── */
function LintPanel({ lint }: { lint: LintDiagnostic[] }) {
  if (lint.length === 0) {
    return (
      <CardDiv className="p-6 text-center">
        <CheckCircle2 className="mx-auto mb-2 size-6 text-action-success" aria-hidden />
        <div className="text-sm font-semibold text-action-success">No linter issues</div>
        <div className="text-xs text-text-muted">
          The kernel linter reports no clashes, break crossings or workload drift.
        </div>
      </CardDiv>
    );
  }
  return (
    <CardDiv className="space-y-2 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
        <AlertTriangle className="size-4 text-action-warning" aria-hidden />
        {lint.length} diagnostic{lint.length === 1 ? "" : "s"}
      </div>
      <ul className="space-y-1.5">
        {lint.map((d, i) => (
          <li
            key={`${d.code}-${i}`}
            className={
              "rounded-lg border px-3 py-2 text-xs " +
              (d.severity === "error"
                ? "border-action-danger/30 bg-action-danger/10 text-action-danger"
                : "border-action-warning/30 bg-action-warning/10 text-action-warning")
            }
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-bg-surface/60 px-1 font-mono text-[10px] font-bold">
                {d.code}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wide">
                {d.severity}
              </span>
              {d.dayOfWeek && (
                <span className="text-[10px] text-text-muted">
                  {d.dayOfWeek}
                  {typeof d.period === "number" ? ` · P${d.period}` : ""}
                </span>
              )}
              {d.roomCode && (
                <span className="text-[10px] text-text-muted">· Room {d.roomCode}</span>
              )}
            </div>
            <div className="mt-0.5">{d.message}</div>
          </li>
        ))}
      </ul>
    </CardDiv>
  );
}

/* ── Publish tab ───────────────────────────────────────────────────── */
function PublishPanel({
  template,
  entries,
  lint,
  busy,
  onPublish,
}: {
  template: TemplateView | null;
  entries: EntryView[];
  lint: LintDiagnostic[];
  busy: boolean;
  onPublish: () => void;
}) {
  const errors = lint.filter((d) => d.severity === "error");
  const warnings = lint.filter((d) => d.severity !== "error");
  const draftCount = entries.filter((e) => e.status === "DRAFT").length;
  const publishedCount = entries.filter((e) => e.status === "PUBLISHED").length;

  return (
    <CardDiv className="p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
        <Send className="size-4 text-action-primary" aria-hidden /> Publish timetable
      </div>
      {!template ? (
        <div className="text-sm text-text-muted">
          No template to publish yet. Create a DRAFT template first.
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-text-secondary">
            Publishing promotes{" "}
            <span className="font-bold text-text-primary">{draftCount}</span> DRAFT slot
            {draftCount === 1 ? "" : "s"} under{" "}
            <span className="font-mono">{template.code || template.id.slice(0, 8)}</span> to
            PUBLISHED in one atomic outbox transaction —{" "}
            <span className="font-semibold text-text-primary">{publishedCount}</span> already
            published.
          </p>
          <div className="grid gap-2 text-xs sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-bg-elevated px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                Working days
              </div>
              <div className="mt-0.5 font-semibold text-text-primary">
                {template.workingDays.length}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-bg-elevated px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                Teaching periods
              </div>
              <div className="mt-0.5 font-semibold text-text-primary">
                {nonBreakSlots(template.slots).length}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-bg-elevated px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                Lint
              </div>
              <div className="mt-0.5 font-semibold text-text-primary">
                {errors.length} error{errors.length === 1 ? "" : "s"} · {warnings.length} warning
                {warnings.length === 1 ? "" : "s"}
              </div>
            </div>
          </div>

          {errors.length > 0 && (
            <div
              role="alert"
              className="rounded-lg border border-action-danger/30 bg-action-danger/10 px-3 py-2 text-xs text-action-danger"
            >
              <div className="font-semibold">
                Publish blocked by {errors.length} linter error{errors.length === 1 ? "" : "s"}:
              </div>
              <ul className="mt-1 space-y-0.5 font-mono text-[11px]">
                {errors.map((d, i) => (
                  <li key={`${d.code}-${i}`}>[{d.code}] {d.message}</li>
                ))}
              </ul>
            </div>
          )}

          <button
            type="button"
            onClick={onPublish}
            disabled={busy || errors.length > 0}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-action-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Send className="size-4" aria-hidden />
            )}
            {busy ? "Publishing…" : "Publish timetable"}
          </button>
        </div>
      )}
    </CardDiv>
  );
}

/* ── Request Timetable Change (all view roles — never dead-end) ───── */
function RequestChangePanel({ templateId }: { templateId?: string }) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [result, setResult] = useState<ChangeRequestResult | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setErrorText("Describe the change you want the timetable authority to make.");
      return;
    }
    setSubmitting(true);
    setErrorText(null);
    try {
      const data = await timetableRequest<ChangeRequestResult>(
        "/api/admin/timetable/request-change",
        "POST",
        {
          reason: trimmed,
          action: "section_timetable",
          ...(templateId ? { templateId } : {}),
        },
      );
      setResult(data);
      setReason("");
    } catch (err) {
      setErrorText(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const bundle = result?.contextBundle;
  const fieldClass =
    "min-h-9 w-full rounded-lg border border-border bg-bg-elevated px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-action-primary disabled:opacity-50";

  return (
    <section
      id="tt-request-change"
      aria-label="Request timetable change"
      className="rounded-xl border border-border bg-bg-surface p-4"
    >
      <h3 className="text-sm font-bold text-text-primary">Request Timetable Change</h3>
      <p className="mt-0.5 text-[11px] text-text-muted">
        No dead ends: this request is forwarded with the full context bundle (section,
        template, policy version, linter report, workload diff, audit history) to the next
        authority up the Steward → Owner → Custodian chain.
      </p>

      <form onSubmit={handleSubmit} className="mt-3 space-y-2">
        <label htmlFor="tt-request-reason" className="block text-xs font-semibold text-text-secondary">
          Reason / requested change
        </label>
        <textarea
          id="tt-request-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={2}
          disabled={submitting}
          placeholder="e.g. Swap Wednesday P2 with Friday P2 to resolve a faculty clash"
          className={fieldClass}
        />
        {errorText && (
          <div
            role="alert"
            className="rounded-lg border border-action-danger/30 bg-action-danger/10 px-3 py-2 text-xs text-action-danger"
          >
            {errorText}
          </div>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-action-primary px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          {submitting ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
          ) : (
            <Send className="size-3.5" aria-hidden />
          )}
          {submitting ? "Forwarding…" : "Forward request"}
        </button>
      </form>

      {result && bundle && (
        <div
          role="status"
          className="mt-3 space-y-2 rounded-lg border border-action-success/30 bg-action-success/10 p-3 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2 font-semibold text-action-success">
            <CheckCircle2 className="size-4" aria-hidden />
            {result.allowed
              ? "Request recorded under your authority"
              : "Change request forwarded"}
            <span className="rounded-full bg-bg-surface/70 px-2 py-0.5 font-mono text-[10px] text-text-secondary">
              {result.requestId}
            </span>
          </div>

          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Summary
              label="Next authority"
              value={result.nextAuthority ?? "—"}
            />
            <Summary
              label="Forwarded to roles"
              value={result.forwardedTo.length > 0 ? result.forwardedTo.join(", ") : "—"}
            />
            <Summary label="Due by" value={formatDue(result.dueAt)} />
            <Summary label="Scope" value={bundle.scope} />
            <Summary label="Section" value={bundle.section_id ?? "—"} />
            <Summary label="Template" value={bundle.template_id ?? "—"} />
            <Summary label="Policy version" value={bundle.policy_version ?? "—"} />
            <Summary
              label="Conflict linter report"
              value={`${bundle.conflict_linter_report.valid ? "valid" : "blocked"} · ${
                bundle.conflict_linter_report.diagnostics.length
              } diagnostic(s)`}
            />
            <Summary
              label="Workload diff"
              value={`${bundle.workload_diff.totals.scheduled_periods} / ${
                bundle.workload_diff.totals.target_periods
              } periods · delta ${bundle.workload_diff.totals.delta}`}
            />
            <Summary
              label="Workload deficits / surpluses"
              value={`${bundle.workload_diff.totals.deficit_allocations} deficit · ${
                bundle.workload_diff.totals.surplus_allocations
              } surplus`}
            />
            <Summary
              label="Per-faculty load"
              value={`${bundle.workload_diff.per_faculty.length} faculty`}
            />
            <Summary
              label="Audit history"
              value={`${bundle.audit_history.length} entries`}
            />
          </dl>

          <details className="rounded-lg border border-border bg-bg-surface/70 p-2">
            <summary className="cursor-pointer text-[11px] font-semibold text-text-secondary">
              Full context bundle JSON
            </summary>
            <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words font-mono text-[10px] text-text-secondary">
              {JSON.stringify(bundle, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </section>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
        {label}
      </dt>
      <dd className="mt-0.5 break-words font-medium text-text-primary">{value}</dd>
    </div>
  );
}
