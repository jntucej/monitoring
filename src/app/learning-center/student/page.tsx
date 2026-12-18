import Link from "next/link";
import { ArrowRight, BookOpen, Shield, Sparkles } from "lucide-react";
import { loadStudentGuidePageModel } from "@/lib/learning-center/student-guide-spec";
import {
  ChapterRail,
  LiveValue,
  PrivacyHeader,
} from "@/components/learning-center/student-guide";
import type { StudentGuideData, LivePolicyValues } from "@/lib/learning-center/student-guide-spec";
import { StudentGuideIntro } from "./intro-client";

interface PageProps {
  data: StudentGuideData;
  live: LivePolicyValues;
}

async function HubPageInner({ data, live }: PageProps) {
  return (
    <div className="min-h-dvh bg-bg-base">
      <header className="border-b border-border bg-bg-base">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
            <BookOpen className="h-4 w-4 text-action-primary" />
            Learning Center · Student Role Guide
          </div>
          <h1 className="mt-2 text-2xl font-bold text-text-primary sm:text-3xl">
            {data.role.displayName} — how the campus portal works for you
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-text-secondary">
            Every figure on these pages is read live from the institution&apos;s policy catalog.
            Where a value shows &ldquo;not configured,&rdquo; your institution has not seeded it
            yet — the guide never invents numbers.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <LiveValue label="Active regulation" value={live.activeRegulationCode} />
            <LiveValue label="Eligible minimum attendance" value={live.eligibleMinPct} suffix="%" />
            <LiveValue label="Condonation floor" value={live.condonationMinPct} suffix="%" />
            <LiveValue label="Curfew" value={live.curfewTime} />
            <LiveValue label="Gate mode" value={live.gateMode} />
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-6xl gap-8 px-4 py-6 sm:px-6">
        <div className="hidden lg:block w-72 shrink-0">
          <ChapterRail data={data} activeSlug={null} prefix="/learning-center/student" />
        </div>
        <main className="min-w-0 flex-1 space-y-6">
          {/* Mobile chapter selector */}
          <div className="lg:hidden">
            <ChapterRail data={data} activeSlug={null} prefix="/learning-center/student" />
          </div>

          <StudentGuideIntro data={data} />

          <PrivacyHeader data={data} />

          {/* Chapter cards */}
          <div className="grid gap-4 sm:grid-cols-2">
            {data.chapters.map((ch) => (
              <Link
                key={ch.slug}
                href={`/learning-center/student/${ch.slug}`}
                className="group rounded-lg border border-border bg-bg-base p-4 transition-colors hover:border-action-primary"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                    Chapter {ch.number}
                  </span>
                  <ArrowRight className="h-4 w-4 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-action-primary" />
                </div>
                <h2 className="mt-1 text-sm font-semibold text-text-primary">{ch.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-text-secondary">{ch.summary}</p>
                {ch.visibleTo ? (
                  <p className="mt-2 flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
                    <Sparkles className="h-3 w-3" /> {ch.visibleTo}
                  </p>
                ) : null}
              </Link>
            ))}
          </div>

          {/* Gaps & caveats */}
          <section>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Shield className="h-4 w-4 text-action-primary" />
              Known gaps & live-system caveats
            </h2>
            <div className="mt-3 space-y-4">
              {data.gaps.map((g) => (
                <details key={g.title} className="rounded-lg border border-border bg-bg-base p-3">
                  <summary className="cursor-pointer text-sm font-semibold text-text-primary">
                    {g.title} <span className="text-xs font-normal text-text-muted">({g.items.length})</span>
                  </summary>
                  <ul className="mt-2 space-y-1.5">
                    {g.items.map((it, i) => (
                      <li key={i} className="text-xs leading-relaxed text-text-secondary">
                        <span className="font-medium text-text-primary">{it.label}</span>{" "}
                        <span className="rounded bg-bg-subtle px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-text-muted">
                          {it.status}
                        </span>
                        {it.note ? <span className="mt-0.5 block text-text-muted">{it.note}</span> : null}
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-text-muted">{data.liveNote}</p>
          </section>

          {/* Spec sources */}
          <section>
            <h2 className="text-sm font-semibold text-text-primary">Traceability — spec sources</h2>
            <p className="mt-1 text-xs text-text-muted">
              Each section of this guide cites its source file(s) from the delivery spec set.
            </p>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              {data.specSources.map((s) => (
                <li key={s.file} className="flex items-center gap-1.5 text-[11px]">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      s.found ? "bg-emerald-500" : "bg-rose-500"
                    }`}
                  />
                  <span className="truncate font-mono text-text-secondary">{s.file}</span>
                  {!s.found ? <span className="text-rose-500">(missing)</span> : null}
                </li>
              ))}
            </ul>
          </section>
        </main>
      </div>
    </div>
  );
}

export default async function LearningCenterStudentPage() {
  const { data, live } = await loadStudentGuidePageModel();
  return <HubPageInner data={data} live={live} />;
}
