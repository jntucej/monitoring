"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Check, ChevronDown, ChevronRight, Search, X } from "lucide-react";
import { useCatalog } from "@/hooks/useCatalog";
import type {
  GuideCallout,
  GuideChapter,
  GuideChecklistItem,
  GuideSection,
  LivePolicyValues,
  StudentGuideData,
} from "@/lib/learning-center/student-guide-spec";

// ---------------------------------------------------------------------------
// Shared primitives
// ---------------------------------------------------------------------------



function readProgress(prefix = "/learning-center/student"): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  const key = `lc.${prefix.replace(/[^a-z]/gi, "_")}.chapterProgress.v1`;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

function progressKey(prefix = "/learning-center/student"): string {
  return `lc.${prefix.replace(/[^a-z]/gi, "_")}.chapterProgress.v1`;
}

export function fmtPct(v: number | null | undefined): string {
  return v == null ? "not configured" : `${v}%`;
}

export function LiveValue({
  value,
  label,
  suffix,
}: {
  value: number | string | null | undefined;
  label: string;
  suffix?: string;
}) {
  const configured = value != null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg-base px-2.5 py-1 text-xs font-medium text-text-primary">
      <span className="text-text-muted">{label}:</span>
      <span className={configured ? "font-semibold text-action-primary" : "text-text-muted italic"}>
        {configured ? String(value) + (suffix ?? "") : "not configured live"}
      </span>
      {!configured && (
        <span className="rounded bg-bg-subtle px-1 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted">
          fallback
        </span>
      )}
    </span>
  );
}

export function Callout({ c }: { c: GuideCallout }) {
  const tone = c.tone;
  const toneCls: Record<GuideCallout["tone"], string> = {
    info: "border-l-sky-500 bg-sky-500/5",
    warn: "border-l-amber-500 bg-amber-500/5",
    live: "border-l-emerald-500 bg-emerald-500/5",
    gap: "border-l-rose-500 bg-rose-500/5",
  };
  const badge: Record<GuideCallout["tone"], string> = {
    info: "Info",
    warn: "Watch",
    live: "Live System Note",
    gap: "Prerequisite / Known Gap",
  };
  return (
    <div className={`rounded-md border border-l-4 ${toneCls[tone]} p-3`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">
          {badge[tone]}
        </span>
        <span className="text-sm font-semibold text-text-primary">{c.title}</span>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">{c.body}</p>
      <p className="mt-1.5 text-[11px] text-text-muted">{c.source}</p>
    </div>
  );
}

export function FlowDiagram({ flow }: { flow: Array<{ label: string; hint?: string }> }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="list" aria-label="Workflow steps">
      {flow.map((f, i) => (
          <span key={f.label + i} className="inline-flex" role="listitem">
            <span className="inline-flex flex-col rounded-lg border border-border bg-bg-base px-3 py-1.5 text-center">
              <span className="text-xs font-semibold text-text-primary">
                {i + 1}. {f.label}
              </span>
              {f.hint ? <span className="text-[11px] text-text-muted">{f.hint}</span> : null}
            </span>
            {i < flow.length - 1 ? <ChevronRight className="mx-1 h-4 w-4 text-text-muted" /> : null}
          </span>
      ))}
    </div>
  );
}

export function Checklist({
  chapterSlug,
  items,
  prefix = "/learning-center/student",
}: {
  chapterSlug: string;
  items: GuideChecklistItem[];
  prefix?: string;
}) {
  const [init] = useState(() => ({
    done: readProgress(prefix)[chapterSlug] ?? [],
    hydrated: true,
  }));
  const [done, setDone] = useState<string[]>(init.done);

  const toggle = useCallback(
    (id: string) => {
      setDone((prev) => {
        const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
        if (typeof window !== "undefined") {
          const all = readProgress(prefix);
          all[chapterSlug] = next;
          window.localStorage.setItem(progressKey(prefix), JSON.stringify(all));
        }
        return next;
      });
    },
    [chapterSlug, prefix],
  );

  if (items.length === 0) return null;
  const doneCount = items.filter((i) => done.includes(i.id)).length;

  return (
    <div className="rounded-lg border border-border bg-bg-base p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-primary">Complete these steps</h3>
        <span className="text-xs font-medium text-text-muted">
          {doneCount}/{items.length}
        </span>
      </div>
      <ul className="mt-3 space-y-2">
        {items.map((i) => {
          const checked = done.includes(i.id);
          return (
            <li key={i.id}>
              <label className="flex cursor-pointer items-start gap-2.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => toggle(i.id)}
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                    checked
                      ? "border-action-primary bg-action-primary text-white"
                      : "border-border bg-bg-base"
                  }`}
                >
                  {checked ? <Check className="h-3.5 w-3.5" /> : null}
                </button>
                <span className={checked ? "text-text-secondary line-through" : "text-text-primary"}>
                  <span className="text-sm font-medium">{i.label}</span>
                  {i.detail ? <span className="block text-xs text-text-muted">{i.detail}</span> : null}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// What-If class calculator (client-side, driven by live catalog thresholds)
// ---------------------------------------------------------------------------

export function WhatIfCalculator({ live }: { live: LivePolicyValues }) {
  const eligible = live.eligibleMinPct;
  const condonation = live.condonationMinPct;
  const [attended, setAttended] = useState(40);
  const [total, setTotal] = useState(50);
  const [subject, setSubject] = useState("");

  const result = useMemo(() => {
    if (eligible == null || total <= 0 || attended < 0 || attended > total) {
      return {
        status: "unconfigured" as const,
        pct: null as number | null,
        margin: null as number | null,
      };
    }
    const pct = (attended / total) * 100;
    let status: "eligible" | "condonation" | "detained" = "eligible";
    if (condonation != null && pct < condonation) status = "detained";
    else if (pct < eligible) status = "condonation";
    // classes still missable while staying at/above the eligible minimum
    const margin = Math.floor((pct - eligible) * (total / 100));
    return { status, pct, margin };
  }, [eligible, condonation, attended, total]);

  const bandCls: Record<string, string> = {
    eligible: "bg-emerald-500/10 border-emerald-500 text-emerald-700 dark:text-emerald-400",
    condonation: "bg-amber-500/10 border-amber-500 text-amber-700 dark:text-amber-400",
    detained: "bg-rose-500/10 border-rose-500 text-rose-700 dark:text-rose-400",
    unconfigured: "bg-bg-subtle border-border text-text-muted",
  };
  const bandLabel: Record<string, string> = {
    eligible: "Eligible",
    condonation: "Condonation Required",
    detained: "Detention Risk",
    unconfigured: "Thresholds not configured live",
  };

  return (
    <div className="rounded-lg border border-border bg-bg-base p-4">
      <h3 className="text-sm font-semibold text-text-primary">What-If class calculator</h3>
      <p className="mt-1 text-xs text-text-muted">
        Bands: eligible ≥ {fmtPct(eligible)} · condonation floor {fmtPct(condonation)} ·
        regulation {live.activeRegulationCode ?? "live"} — all read live from the policy catalog.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-medium text-text-secondary">
          Subject (optional)
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. MAT201"
            className="mt-1 w-full rounded-md border border-border bg-bg-base px-2.5 py-2 text-sm text-text-primary outline-none focus:border-action-primary"
          />
        </label>
        <label className="text-xs font-medium text-text-secondary">
          Classes attended: {attended}
          <input
            type="range"
            min={0}
            max={Math.max(total, 1)}
            value={Math.min(attended, total)}
            onChange={(e) => setAttended(Number(e.target.value))}
            className="mt-2 w-full accent-[var(--color-action-primary)]"
          />
        </label>
        <label className="text-xs font-medium text-text-secondary">
          Classes held: {total}
          <input
            type="range"
            min={1}
            max={200}
            value={total}
            onChange={(e) => {
              const t = Number(e.target.value);
              setTotal(t);
              setAttended((a) => Math.min(a, t));
            }}
            className="mt-2 w-full accent-[var(--color-action-primary)]"
          />
        </label>
      </div>
      <div className={`mt-3 rounded-md border p-3 text-sm ${bandCls[result.status]}`}>
        <div className="font-semibold">
          {subject ? `${subject}: ` : ""}
          {bandLabel[result.status]}
        </div>
        {result.status !== "unconfigured" && result.pct != null ? (
          <p className="mt-1 text-xs opacity-80">
            You are at {result.pct.toFixed(1)}%.{" "}
            {result.status === "eligible" && result.margin != null
              ? `You can still miss up to ${Math.max(result.margin, 0)} more class(es) and stay eligible.`
              : result.status === "condonation"
                ? "Below the eligible minimum — approval-based condonation is required to sit the exam."
                : "Below the condonation floor — the academic section must review your case."}
          </p>
        ) : (
          <p className="mt-1 text-xs opacity-80">
            Live thresholds are not configured yet — the app will not guess numbers. Check back once
            your institution seeds the exam-eligibility policy.
          </p>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section renderer (client) — a guide section + its callouts/checklist/flow
// ---------------------------------------------------------------------------

export function SectionBlock({
  chapter,
  section,
  live,
  prefix = "/learning-center/student",
}: {
  chapter: GuideChapter;
  section: GuideSection;
  live: LivePolicyValues;
  prefix?: string;
}) {
  const isWhatIf = section.id === "what-if";
  return (
    <section id={section.id} className="scroll-mt-24">
      <h2 className="text-lg font-semibold text-text-primary">{section.title}</h2>
      {section.paragraphs.map((p, i) => (
        <p key={i} className="mt-2 text-sm leading-relaxed text-text-secondary">
          {p}
        </p>
      ))}
      {section.bullets.length > 0 ? (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-text-secondary">
          {section.bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      ) : null}
      {section.flow ? <div className="mt-4"><FlowDiagram flow={section.flow} /></div> : null}
      {isWhatIf ? <div className="mt-4"><WhatIfCalculator live={live} /></div> : null}
      {section.id === "eligibility-bands" ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <LiveValue label="Eligible minimum" value={live.eligibleMinPct} suffix="%" />
          <LiveValue label="Condonation floor" value={live.condonationMinPct} suffix="%" />
          <LiveValue label="Regulation" value={live.activeRegulationCode} />
          <LiveValue
            label="Fees gate"
            value={live.requireFeesPaid ? "required" : "not required"}
          />
        </div>
      ) : null}
      {section.id === "preselected-vs-electives" ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <LiveValue label="Min credits" value={live.minCredits} />
          <LiveValue label="Max credits" value={live.maxCredits} />
          <LiveValue label="Attendance gate" value={live.attendanceGatePct} suffix="%" />
        </div>
      ) : null}
      {section.id === "mess-rebates" ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <LiveValue label="Mess daily rate" value={live.messDailyRateInr != null ? `₹${live.messDailyRateInr}` : null} />
          <LiveValue label="Rebate min days" value={live.messRebateMinConsecutiveDays} suffix=" days" />
          <LiveValue label="Curfew" value={live.curfewTime} />
          <LiveValue label="Gate mode" value={live.gateMode} />
        </div>
      ) : null}
      {section.id === "gate-pass-flow" ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {live.passTypes.map((p) => (
            <span
              key={p.code}
              className="rounded-full border border-border bg-bg-base px-2.5 py-1 text-xs text-text-secondary"
            >
              {p.name}
              {p.requiresApproval ? " (approval)" : " (auto)"}
            </span>
          ))}
          {live.passTypes.length === 0 ? (
            <span className="text-xs text-text-muted">
              Pass types are configured in the live catalog; none seeded yet.
            </span>
          ) : null}
        </div>
      ) : null}
      {section.id === "allocation-windows" ? (
        <div className="mt-3">
          {live.allocationWindows.length > 0 ? (
            <ul className="space-y-1">
              {live.allocationWindows.map((w) => (
                <li
                  key={`${w.branchCode}-${w.regulationCode}`}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-bg-base px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-text-primary">{w.branchCode}</span>
                  <span className="text-text-muted">·</span>
                  <span className="text-text-secondary">{w.regulationCode}</span>
                  <span className="text-text-muted">·</span>
                  <span className="text-text-secondary">{w.scopeMode}</span>
                  <span
                    className={`ml-auto rounded-full px-2 py-0.5 font-semibold ${
                      w.status === "OPEN"
                        ? "bg-emerald-500/10 text-emerald-600"
                        : "bg-bg-subtle text-text-muted"
                    }`}
                  >
                    {w.status}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-text-muted">
              No allocation windows configured yet — registration windows appear here when your
              institution opens them (live data, zero code changes).
            </p>
          )}
        </div>
      ) : null}
      {section.callouts.length > 0 ? (
        <div className="mt-4 space-y-3">
          {section.callouts.map((c, i) => (
            <Callout key={i} c={c} />
          ))}
        </div>
      ) : null}
      {section.checklist.length > 0 ? (
        <div className="mt-4">
          <Checklist chapterSlug={chapter.slug} items={section.checklist} prefix={prefix} />
        </div>
      ) : null}
      <p className="mt-4 text-[11px] text-text-muted">Source: {section.source}</p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Shared UI kit re-exports (drop-in contract for workbenches + other guides)
// ---------------------------------------------------------------------------
export function OperatorPrivacyHeader({
  data,
}: {
  data: import("@/lib/learning-center/operator-guide-spec").OperatorGuideData;
}) {
  const { role, dataScope, caveats } = data;
  return (
    <div className="rounded-lg border border-border bg-bg-base p-4">
      <h2 className="text-sm font-semibold text-text-primary">
        Gate / shift scope &amp; privacy boundary
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-text-secondary">
        Scope: {role.scope}. Data scope: {dataScope.scope || "assigned gate (users.location_id)"}.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="rounded-md bg-bg-subtle p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Steward → Owner</h3>
          <p className="mt-1 text-xs text-text-secondary">
            The operator is the frontline steward of their gate; the Supervisor owns coverage and the
            Admin owns gate binding.
          </p>
        </div>
        <div className="rounded-md bg-bg-subtle p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Custodian</h3>
          <p className="mt-1 text-xs text-text-secondary">
            SysAdmin owns device health, telemetry, and the audit trail.
          </p>
        </div>
        <div className="rounded-md bg-rose-500/5 p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            Cannot solo-execute
          </h3>
          <ul className="mt-1 space-y-0.5 text-xs text-text-secondary">
            {role.denied.map((d) => (
              <li key={d} className="flex items-start gap-1.5">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                {d}
              </li>
            ))}
            {role.denied.length === 0 ? (
              <li className="text-text-muted">(see role-data-scope for the deny list)</li>
            ) : null}
          </ul>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Read scope</h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {dataScope.read.map((r) => (
              <span key={r} className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                {r}
              </span>
            ))}
          </div>
        </div>
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Write scope</h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {dataScope.write.map((w) => (
              <span key={w} className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                {w}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-3 rounded-md border-l-4 border-l-sky-500 bg-sky-500/5 p-3 text-xs text-text-secondary">
        <p className="font-semibold text-text-primary">Live boundary</p>
        <p className="mt-1">{caveats.staticMapDefault}</p>
        <p className="mt-1">{caveats.photoGeoBoundary}</p>
        <p className="mt-1 text-[11px] text-text-muted">{caveats.source}</p>
      </div>
    </div>
  );
}

export function StaffPrivacyHeader({
  data,
}: {
  data: import("@/lib/learning-center/staff-guide-spec").StaffGuideData;
}) {
  const { role, dataScope, deskBoundary, caveats, crossLinks } = data;
  return (
    <div className="rounded-lg border border-border bg-bg-base p-4">
      <h2 className="text-sm font-semibold text-text-primary">
        Desk / shift scope &amp; privacy boundary
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-text-secondary">
        Scope: {role.scope}. Data scope: {dataScope.scope || "own duties + staff requests"}.
        This is the majority-headcount staff guide — desk, lab, counter, and shift work.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="rounded-md bg-bg-subtle p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Steward → Owner
          </h3>
          <p className="mt-1 text-xs text-text-secondary">
            The desk staff member is the steward of their unit; the desk owner / ADMIN owns
            policy, and the executive track owns publishing.
          </p>
        </div>
        <div className="rounded-md bg-bg-subtle p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Custodian
          </h3>
          <p className="mt-1 text-xs text-text-secondary">
            SYSADMIN owns the system of record, processed_events idempotency, and audit integrity.
          </p>
        </div>
        <div className="rounded-md bg-rose-500/5 p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            Cannot solo-execute
          </h3>
          <ul className="mt-1 space-y-0.5 text-xs text-text-secondary">
            {deskBoundary.prohibited.map((p) => (
              <li key={p} className="flex items-start gap-1.5">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                {p}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Allowed counter actions
          </h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {deskBoundary.allowedActions.map((a) => (
              <span key={a} className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                {a}
              </span>
            ))}
          </div>
        </div>
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Read / write scope
          </h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {dataScope.read.map((r) => (
              <span key={r} className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                {r}
              </span>
            ))}
            {dataScope.write.map((w) => (
              <span key={w} className="rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-400">
                {w}
              </span>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-text-muted">{dataScope.source}</p>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-md border-l-4 border-l-sky-500 bg-sky-500/5 p-3">
          <p className="text-xs font-semibold text-text-primary">Shared guardrails</p>
          <p className="mt-1 text-[11px] text-text-secondary">{caveats.staticMapDefault}</p>
          <p className="mt-1 text-[11px] text-text-secondary">{caveats.vaultIsolation}</p>
          <p className="mt-1 text-[11px] text-text-muted">{caveats.source}</p>
        </div>
        <div className="rounded-md border-l-4 border-l-amber-500 bg-amber-500/5 p-3">
          <p className="text-xs font-semibold text-text-primary">Scoped-out tracks (cross-links)</p>
          <ul className="mt-1 space-y-0.5 text-[11px] text-text-secondary">
            {crossLinks.map((l) => (
              <li key={l.label}>
                <span className="font-medium text-text-primary">{l.label}</span> → {l.to}
                <span className="block text-text-muted">{l.why}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export function WorkerPrivacyHeader({
  data,
}: {
  data: import("@/lib/learning-center/worker-guide-spec").WorkerGuideData;
}) {
  const { role, dataScope, caveats } = data;
  return (
    <div className="rounded-lg border border-border bg-bg-base p-4">
      <h2 className="text-sm font-semibold text-text-primary">
        Zone scope &amp; privacy boundary
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-text-secondary">
        Scope: {role.scope}. Data scope: {dataScope.scope || "assigned tasks"}.
        Mobile-first (375px) task-card surface — zero access to student academic, fee, or
        disciplinary data.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="rounded-md bg-bg-subtle p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Steward → Owner</h3>
          <p className="mt-1 text-xs text-text-secondary">
            The worker executes assigned tasks; the SUPERVISOR owns dispatch and closure.
          </p>
        </div>
        <div className="rounded-md bg-bg-subtle p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Custodian</h3>
          <p className="mt-1 text-xs text-text-secondary">
            SYSADMIN owns the system of record, processed_events idempotency, and audit integrity.
          </p>
        </div>
        <div className="rounded-md bg-rose-500/5 p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            Cannot solo-execute
          </h3>
          <ul className="mt-1 space-y-0.5 text-xs text-text-secondary">
            {role.denied.length > 0 ? (
              role.denied.map((d) => (
                <li key={d} className="flex items-start gap-1.5">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                  {d}
                </li>
              ))
            ) : (
              <li className="text-text-muted">No approval queue of its own (empty permissions)</li>
            )}
          </ul>
        </div>
      </div>
      <div className="mt-3 rounded-md border-l-4 border-l-sky-500 bg-sky-500/5 p-3 text-xs text-text-secondary">
        <p className="font-semibold text-text-primary">Live boundary</p>
        <p className="mt-1">{caveats.zoneLocator}</p>
        <p className="mt-1">{caveats.contractExpiry}</p>
        <p className="mt-1 text-[11px] text-text-muted">{caveats.source}</p>
      </div>
    </div>
  );
}

export function CaretakerPrivacyHeader({
  data,
}: {
  data: import("@/lib/learning-center/caretaker-guide-spec").CaretakerGuideData;
}) {
  const { role, dataScope, caveats } = data;
  return (
    <div className="rounded-lg border border-border bg-bg-base p-4">
      <h2 className="text-sm font-semibold text-text-primary">
        Block custody &amp; privacy boundary
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-text-secondary">
        Scope: {role.scope}. Data scope: {dataScope.scope || "specific blocks assigned"}.
        Static block/room map only — no live GPS or biometric trails.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="rounded-md bg-bg-subtle p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Steward → Owner</h3>
          <p className="mt-1 text-xs text-text-secondary">
            The caretaker stewards the block; the HOSTEL_MANAGER / DEPUTY_WARDEN own hostel
            policy and the SUPERVISOR owns maintenance dispatch.
          </p>
        </div>
        <div className="rounded-md bg-bg-subtle p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Custodian</h3>
          <p className="mt-1 text-xs text-text-secondary">
            SYSADMIN owns the system of record, RLS policies, and audit trail integrity.
          </p>
        </div>
        <div className="rounded-md bg-rose-500/5 p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            Cannot solo-execute
          </h3>
          <ul className="mt-1 space-y-0.5 text-xs text-text-secondary">
            <li className="flex items-start gap-1.5">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
              Chase a missing resident (warden / hostel-manager action)
            </li>
            <li className="flex items-start gap-1.5">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
              Alter gate config or pass approval (operator / admin scope)
            </li>
            <li className="flex items-start gap-1.5">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
              Publish institutional policy (executive scope)
            </li>
          </ul>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Read scope</h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {dataScope.read.map((r) => (
              <span key={r} className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                {r}
              </span>
            ))}
          </div>
        </div>
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Write scope</h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {dataScope.write.map((w) => (
              <span key={w} className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                {w}
              </span>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-text-muted">{dataScope.source}</p>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-md border-l-4 border-l-sky-500 bg-sky-500/5 p-3">
          <p className="text-xs font-semibold text-text-primary">Pass-store caveat</p>
          <p className="mt-1 text-[11px] text-text-secondary">{caveats.passStoreSplit}</p>
        </div>
        <div className="rounded-md border-l-4 border-l-amber-500 bg-amber-500/5 p-3">
          <p className="text-xs font-semibold text-text-primary">Utility escalation</p>
          <p className="mt-1 text-[11px] text-text-secondary">{caveats.utilityEscalation}</p>
          <p className="mt-1 text-[11px] text-text-muted">{caveats.source}</p>
        </div>
      </div>
    </div>
  );
}

export function ParentPrivacyHeader({
  data,
}: {
  data: import("@/lib/learning-center/parent-guide-spec").ParentGuideData;
}) {
  const { role, dataScope, caveats } = data;
  return (
    <div className="rounded-lg border border-border bg-bg-base p-4">
      <h2 className="text-sm font-semibold text-text-primary">
        Ward scope &amp; privacy boundary
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-text-secondary">
        Scope: {role.scope}. Data scope: {dataScope.scope || "own children only"}.
        Read-only over academic records; strictly static campus map (zero live GPS tracking).
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="rounded-md bg-bg-subtle p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Distinct role</h3>
          <p className="mt-1 text-xs text-text-secondary">{role.notDuplicateOf}</p>
        </div>
        <div className="rounded-md bg-bg-subtle p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Consent authority</h3>
          <p className="mt-1 text-xs text-text-secondary">
            Step-2 gate pass consent (OTP / telephonic) is a mandatory gate before warden
            approval — consent is not approval.
          </p>
        </div>
        <div className="rounded-md bg-rose-500/5 p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            Cannot solo-execute
          </h3>
          <ul className="mt-1 space-y-0.5 text-xs text-text-secondary">
            {role.denied.length > 0 ? (
              role.denied.map((d) => (
                <li key={d} className="flex items-start gap-1.5">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                  {d}
                </li>
              ))
            ) : (
              <li className="text-text-muted">
                Pass approval (admin chain) and other families&apos; data
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Read scope</h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {dataScope.read.map((r) => (
              <span key={r} className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                {r}
              </span>
            ))}
          </div>
        </div>
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Write scope</h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {dataScope.write.map((w) => (
              <span key={w} className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                {w}
              </span>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-text-muted">{dataScope.source}</p>
        </div>
      </div>
      <div className="mt-3 rounded-md border-l-4 border-l-sky-500 bg-sky-500/5 p-3 text-xs text-text-secondary">
        <p className="font-semibold text-text-primary">Live boundary</p>
        <p className="mt-1">{caveats.wardLink}</p>
        <p className="mt-1">{caveats.staticMapOnly}</p>
        <p className="mt-1 text-[11px] text-text-muted">{caveats.source}</p>
      </div>
    </div>
  );
}

export function FacultyPrivacyHeader({
  data,
}: {
  data: import("@/lib/learning-center/faculty-guide-spec").FacultyGuideData;
}) {
  const { role, dataScope } = data;
  return (
    <div className="rounded-lg border border-border bg-bg-base p-4">
      <h2 className="text-sm font-semibold text-text-primary">
        Role scope &amp; privacy boundary
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-text-secondary">
        Scope: {role.scope}. Data scope: {dataScope.scope || "assigned classes + mentees (faculty_assignments)"}.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Read scope
          </h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {dataScope.read.map((r) => (
              <span key={r} className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                {r}
              </span>
            ))}
          </div>
        </div>
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Write scope
          </h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {dataScope.write.map((w) => (
              <span key={w} className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                {w}
              </span>
            ))}
          </div>
        </div>
      </div>
      {role.denied.length > 0 ? (
        <div className="mt-3 rounded-md bg-rose-500/5 p-2.5 text-xs text-text-secondary">
          <span className="font-semibold text-rose-600 dark:text-rose-400">You cannot:</span>{" "}
          {role.denied.join(" · ")}
        </div>
      ) : null}
      {role.escalation ? (
        <p className="mt-2 text-[11px] text-text-muted">Escalation: {role.escalation}</p>
      ) : null}
      <p className="mt-1 text-[11px] text-text-muted">{dataScope.source}</p>
    </div>
  );
}

export {
  GuideNavRail,
  LiveCatalogValue,
  ContextToneBadge,
  PressableProvenanceField,
  PresenceBucketList,
} from "./shared-kit";
export type {
  AuthorityTone,
  LifecycleTone,
  FieldProvenance,
  GuideNavItem,
  CanonicalPresenceRow,
} from "./shared-kit";

// ---------------------------------------------------------------------------
// Chapter rail (sticky desktop) + mobile drawer, with progress + search
// ---------------------------------------------------------------------------

export function ChapterRail({
  data,
  activeSlug,
  prefix = "/learning-center/student",
}: {
  data: { chapters: GuideChapter[] };
  activeSlug: string | null;
  prefix?: string;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();
  const pathname = usePathname();

  const progress = useMemo(() => {
    const p = readProgress(prefix);
    const total = data.chapters.reduce((n, c) => n + c.sections.reduce((m, s) => m + s.checklist.length, 0), 0);
    const done = data.chapters.reduce(
      (n, c) => n + (p[c.slug] ?? []).filter((id) => c.sections.some((s) => s.checklist.some((x) => x.id === id))).length,
      0,
    );
    return { done, total };
  }, [data, prefix]);

  const results = useMemo(() => {
    if (query.trim().length < 2) return [];
    const q = query.toLowerCase();
    const out: Array<{ chapter: GuideChapter; section: GuideSection; match: string }> = [];
    for (const ch of data.chapters) {
      for (const s of ch.sections) {
        const hay = `${s.title} ${s.paragraphs.join(" ")} ${s.bullets.join(" ")}`.toLowerCase();
        if (hay.includes(q)) out.push({ chapter: ch, section: s, match: s.title });
      }
    }
    return out.slice(0, 8);
  }, [data, query]);

  const chapterLink = (slug: string, isCurrent: boolean) => {
    const hubHref = isCurrent ? (pathname ?? `${prefix}`) : `${prefix}/${slug}`;
    return hubHref;
  };

  const rail = (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-text-secondary">Chapters</span>
          <span className="text-text-muted">
            {progress.done}/{progress.total} steps
          </span>
        </div>
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-bg-subtle">
          <div
            className="h-full rounded-full bg-action-primary"
            style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
          />
        </div>
      </div>
      <nav aria-label="Guide chapters" className="space-y-1">
        <Link
          href={prefix}
          onClick={() => setDrawerOpen(false)}
          className={`flex items-center justify-between rounded-md px-3 py-2 text-sm ${
            activeSlug == null
              ? "bg-bg-subtle font-semibold text-text-primary"
              : "text-text-secondary hover:bg-bg-subtle"
          }`}
        >
          <span>Overview</span>
          {activeSlug == null ? <Check className="h-4 w-4 text-action-primary" /> : null}
        </Link>
        {data.chapters.map((ch) => {
          const active = activeSlug === ch.slug;
          const stepCount = ch.sections.reduce((n, s) => n + s.checklist.length, 0);
          const doneCount = (readProgress(prefix)[ch.slug] ?? []).filter((id) =>
            ch.sections.some((s) => s.checklist.some((x) => x.id === id)),
          ).length;
          return (
            <Link
              key={ch.slug}
              href={chapterLink(ch.slug, active)}
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm ${
                active ? "bg-bg-subtle font-semibold text-text-primary" : "text-text-secondary hover:bg-bg-subtle"
              }`}
            >
              <span className="truncate">
                {ch.number}. {ch.title}
              </span>
              <span className="flex shrink-0 items-center gap-1 text-[10px] text-text-muted">
                {stepCount > 0 ? `${doneCount}/${stepCount}` : ""}
                {active ? <Check className="h-4 w-4 text-action-primary" /> : null}
              </span>
            </Link>
          );
        })}
      </nav>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search workflows…"
          aria-label="Search across student workflows"
          className="w-full rounded-md border border-border bg-bg-base py-2 pl-8 pr-3 text-sm text-text-primary outline-none focus:border-action-primary"
        />
        {query.trim().length >= 2 ? (
          <div className="mt-1 max-h-64 overflow-auto rounded-md border border-border bg-bg-base">
            {results.length === 0 ? (
              <p className="p-3 text-xs text-text-muted">No matching workflows.</p>
            ) : (
              results.map((r) => (
                <button
                  key={`${r.chapter.slug}-${r.section.id}`}
                  type="button"
                  onClick={() => {
                    router.push(`${prefix}/${r.chapter.slug}#${r.section.id}`);
                    setDrawerOpen(false);
                    setQuery("");
                  }}
                  className="block w-full px-3 py-2 text-left text-xs text-text-secondary hover:bg-bg-subtle"
                >
                  <span className="font-semibold text-text-primary">{r.match}</span>
                  <span className="block text-[11px] text-text-muted">
                    Ch. {r.chapter.number} · {r.chapter.title}
                  </span>
                </button>
              ))
            )}
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside className="sticky top-16 hidden w-72 shrink-0 lg:block">{rail}</aside>

      {/* Mobile drawer */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          className="flex w-full items-center justify-between rounded-md border border-border bg-bg-base px-3 py-2 text-sm font-medium text-text-primary"
        >
          <span>Chapters & search</span>
          <ChevronDown className={`h-4 w-4 transition-transform ${drawerOpen ? "rotate-180" : ""}`} />
        </button>
        {drawerOpen ? (
          <div className="mt-2 rounded-md border border-border bg-bg-base p-3">{rail}</div>
        ) : null}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Chapter page chrome: privacy header, prev/next footer
// ---------------------------------------------------------------------------

export function HodPrivacyHeader({
  data,
}: {
  data: import("@/lib/learning-center/hod-guide-spec").HodGuideData;
}) {
  const { role, dataScope } = data;
  return (
    <div className="rounded-lg border border-border bg-bg-base p-4">
      <h2 className="text-sm font-semibold text-text-primary">
        Role scope &amp; accountability boundary
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-text-secondary">
        Department scope: {role.scope}. Data scope: {dataScope.scope || "departmental (entity_scoped)"}.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="rounded-md bg-bg-subtle p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Steward → Owner
          </h3>
          <p className="mt-1 text-xs text-text-secondary">
            HOD owns the department; PRINCIPAL / OIE own institute-level policy and result
            publication.
          </p>
        </div>
        <div className="rounded-md bg-bg-subtle p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Custodian
          </h3>
          <p className="mt-1 text-xs text-text-secondary">
            SYSADMIN owns the system of record, RLS policies, and audit trail integrity.
          </p>
        </div>
        <div className="rounded-md bg-rose-500/5 p-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            Cannot solo-execute
          </h3>
          <ul className="mt-1 space-y-0.5 text-xs text-text-secondary">
            {role.denied.map((d) => (
              <li key={d} className="flex items-start gap-1.5">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                {d}
              </li>
            ))}
            {role.denied.length === 0 ? (
              <li className="text-text-muted">(see role-permission-matrix for the full deny list)</li>
            ) : null}
          </ul>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Read scope
          </h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {dataScope.read.map((r) => (
              <span
                key={r}
                className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-medium text-text-secondary"
              >
                {r}
              </span>
            ))}
          </div>
        </div>
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Write scope
          </h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {dataScope.write.map((w) => (
              <span
                key={w}
                className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
              >
                {w}
              </span>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-text-muted">{dataScope.source}</p>
        </div>
      </div>
    </div>
  );
}

export function PrivacyHeader({ data }: { data: StudentGuideData }) {
  return (
    <div className="rounded-lg border border-border bg-bg-base p-4">
      <h2 className="text-sm font-semibold text-text-primary">Role scope &amp; privacy boundary</h2>
      <p className="mt-1 text-xs leading-relaxed text-text-secondary">{data.privacyScope.summary}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Self-only records
          </h3>
          <ul className="mt-1 space-y-0.5 text-xs text-text-secondary">
            {data.privacyScope.selfOnly.map((s) => (
              <li key={s} className="flex items-start gap-1.5">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-action-primary" />
                {s}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Private SLA Vault topics
          </h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {data.privacyScope.vaultTopics.map((t) => (
              <span
                key={t}
                className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-medium text-text-secondary"
              >
                {t}
              </span>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-text-muted">{data.privacyScope.source}</p>
        </div>
      </div>
      {data.role.denied.length > 0 ? (
        <div className="mt-3 rounded-md bg-rose-500/5 p-2.5 text-xs text-text-secondary">
          <span className="font-semibold text-rose-600 dark:text-rose-400">You cannot:</span>{" "}
          {data.role.denied.join(" · ")}
        </div>
      ) : null}
    </div>
  );
}

export function PrevNext({
  data,
  activeSlug,
  prefix = "/learning-center/student",
}: {
  data: { chapters: GuideChapter[] };
  activeSlug: string | null;
  prefix?: string;
}) {
  const idx = activeSlug ? data.chapters.findIndex((c) => c.slug === activeSlug) : -1;
  const prev = idx > 0 ? data.chapters[idx - 1] : null;
  const next = idx >= 0 && idx < data.chapters.length - 1 ? data.chapters[idx + 1] : null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
      {prev ? (
        <Link
          href={`${prefix}/${prev.slug}`}
          className="flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm text-text-secondary hover:bg-bg-subtle"
        >
          <ChevronRight className="h-4 w-4 rotate-180" /> {prev.title}
        </Link>
      ) : (
        <span />
      )}
      {next ? (
        <Link
          href={`${prefix}/${next.slug}`}
          className="flex items-center gap-1.5 rounded-md border border-action-primary px-3 py-2 text-sm font-medium text-action-primary hover:bg-bg-subtle"
        >
          {next.title} <ChevronRight className="h-4 w-4" />
        </Link>
      ) : activeSlug ? (
        <Link
          href={prefix}
          className="flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm text-text-secondary hover:bg-bg-subtle"
        >
          Back to overview <X className="h-4 w-4" />
        </Link>
      ) : null}
    </div>
  );
}

export { useCatalog };
