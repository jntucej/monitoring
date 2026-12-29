import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadHostelManagerGuidePageModel } from "@/lib/learning-center/hostel-manager-guide-spec";
import {
  ChapterRail,
  PrevNext,
  SectionBlock,
} from "@/components/learning-center/student-guide";

export function generateStaticParams() {
  return [
    { chapter: "onboarding-block-warden-oversight" },
    { chapter: "hostel-pass-chain" },
    { chapter: "curfew-roll-checks" },
    { chapter: "occupancy-reconciliation" },
    { chapter: "gate-pass-consumption" },
    { chapter: "escalation-to-chief-warden" },
    { chapter: "visitor-management" },
  ];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ chapter: string }>;
}): Promise<Metadata> {
  const { chapter } = await params;
  const { data } = await loadHostelManagerGuidePageModel();
  const ch = data.chapters.find((c) => c.slug === chapter);
  if (!ch) return { title: "Chapter not found" };
  return {
    title: `${ch.title} — Hostel Manager Guide`,
    description: ch.summary,
  };
}

export default async function ChapterPage({
  params,
}: {
  params: Promise<{ chapter: string }>;
}) {
  const { chapter } = await params;
  const { data, live } = await loadHostelManagerGuidePageModel();
  const ch = data.chapters.find((c) => c.slug === chapter);
  if (!ch) notFound();

  return (
    <div className="min-h-dvh bg-bg-base">
      <header className="border-b border-border bg-bg-base">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
            Learning Center · Hostel Manager Guide · Chapter {ch.number} of {data.chapters.length}
          </p>
          <h1 className="mt-1.5 text-xl font-bold text-text-primary sm:text-2xl">{ch.title}</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-text-secondary">{ch.summary}</p>
          {ch.visibleTo ? (
            <p className="mt-2 rounded-md bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
              {ch.visibleTo}
            </p>
          ) : null}
        </div>
      </header>

      <div className="mx-auto flex max-w-6xl gap-8 px-4 py-6 sm:px-6">
        <div className="hidden w-72 shrink-0 lg:block">
          <div className="sticky top-16">
            <ChapterRail data={data} activeSlug={ch.slug} prefix="/learning-center/hostel_manager" />
          </div>
        </div>

        <main className="min-w-0 flex-1 space-y-8">
          <div className="lg:hidden">
            <ChapterRail data={data} activeSlug={ch.slug} prefix="/learning-center/hostel_manager" />
          </div>

          {ch.sections.map((s) => (
            <SectionBlock
              key={s.id}
              chapter={ch}
              section={s}
              live={live}
              prefix="/learning-center/hostel_manager"
            />
          ))}

          <div>
            <PrevNext data={data} activeSlug={ch.slug} prefix="/learning-center/hostel_manager" />
          </div>

          <p className="text-[11px] text-text-muted">Sources: {ch.sources.join(" · ")}</p>
        </main>
      </div>
    </div>
  );
}
