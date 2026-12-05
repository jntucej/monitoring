"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /student/materials — the student's study-materials shelf.
 *
 * Faculty publish notes, slides and reference links per class through
 * /api/faculty/study-materials. The endpoint already authorises students
 * (STUDENT_ROLES) and scopes rows to the student's own department/year/
 * section, but no student surface consumed it — so uploaded material was
 * invisible to the people it was written for. This page closes that loop.
 *
 * Read-only by design: students can filter and open material, never publish.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  ExternalLink,
  FileText,
  Loader2,
  Search,
  Video,
  Link2,
  Folder,
  FileQuestion,
} from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useApiResource } from "@/hooks/useApiResource";

interface Material {
  id: string;
  class_id: string;
  subject_code: string | null;
  title: string;
  description: string | null;
  url: string;
  file_url?: string;
  kind: string;
  created_at: string;
  faculty_name: string | null;
}

interface MaterialsResp {
  success: boolean;
  data: { materials: Material[] };
}

const KIND_ICON: Record<string, React.ReactNode> = {
  PDF: <FileText className="h-4 w-4" aria-hidden />,
  VIDEO: <Video className="h-4 w-4" aria-hidden />,
  LINK: <Link2 className="h-4 w-4" aria-hidden />,
  FOLDER: <Folder className="h-4 w-4" aria-hidden />,
  OTHER: <FileQuestion className="h-4 w-4" aria-hidden />,
};

const KIND_TONE: Record<string, string> = {
  PDF: "bg-rose-500/10 text-rose-400",
  VIDEO: "bg-violet-500/10 text-violet-400",
  LINK: "bg-sky-500/10 text-sky-400",
  FOLDER: "bg-amber-500/10 text-amber-400",
  OTHER: "bg-[var(--bg-raised)] text-text-muted",
};

function materialHref(m: Material): string {
  const url = m.url || m.file_url || "#";
  return url;
}

function isExternal(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

export default function StudentMaterialsPage() {
  const { data, loading, error, refresh } = useApiResource<MaterialsResp>(
    "/api/faculty/study-materials",
    { ttlMs: 30_000 },
  );
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<string>("ALL");

  const materials = useMemo(
    () => (data?.data?.materials ?? []).slice().sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    ),
    [data],
  );

  const kinds = useMemo(() => {
    const set = new Set<string>();
    for (const m of materials) set.add((m.kind || "OTHER").toUpperCase());
    return ["ALL", ...Array.from(set).sort()];
  }, [materials]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return materials.filter((m) => {
      if (kind !== "ALL" && (m.kind || "OTHER").toUpperCase() !== kind) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        (m.subject_code ?? "").toLowerCase().includes(q) ||
        (m.faculty_name ?? "").toLowerCase().includes(q) ||
        (m.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [materials, query, kind]);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 px-4 py-6 sm:px-6">
      <ContextSituationBar
        roleLabel="Student"
        purpose="Open the notes, slides and reference links your faculty published for your class."
        why="Material is scoped to your own department, year and section — you only see what was shared with your class."
        contextLabel="Study Materials"
        statusTone="info"
        statusSummary={
          loading
            ? "Loading your class materials…"
            : `${materials.length} item${materials.length === 1 ? "" : "s"} shared with your class.`
        }
        primaryAction={{ label: "Academic Command Centre", href: "/student/academics" }}
        secondaryAction={{ label: "Class Timetable", href: "/student/timetable" }}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, subject or faculty"
            aria-label="Search study materials"
            className="h-9 w-full rounded-lg border border-border bg-bg-surface pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by material type">
          {kinds.map((k) => {
            const active = kind === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                aria-pressed={active}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? "bg-action-primary text-white"
                    : "bg-[var(--bg-raised)] text-text-secondary hover:text-text-primary"
                }`}
              >
                {k === "ALL" ? "All" : k}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-bg-surface p-6 text-sm text-text-muted">
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
          Loading materials…
        </div>
      ) : error ? (
        <div className="rounded-xl border border-border bg-bg-surface p-6">
          <p className="text-sm font-semibold text-action-danger">Could not load materials</p>
          <p className="mt-1 text-xs text-text-muted">{error}</p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="mt-3 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text-primary hover:bg-[var(--bg-raised)]"
          >
            Try again
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-bg-surface p-8 text-center">
          <BookOpen className="mx-auto h-6 w-6 text-text-muted" aria-hidden />
          <p className="mt-2 text-sm font-semibold text-text-primary">
            {materials.length === 0 ? "No materials shared yet" : "No material matches your filter"}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            {materials.length === 0
              ? "When your faculty publish notes or links for your class, they appear here."
              : "Clear the search or pick a different type."}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {filtered.map((m) => {
            const k = (m.kind || "OTHER").toUpperCase();
            const href = materialHref(m);
            return (
              <li
                key={m.id}
                className="rounded-xl border border-border bg-bg-surface p-4 transition-colors hover:border-action-primary/40"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      KIND_TONE[k] ?? KIND_TONE.OTHER
                    }`}
                  >
                    {KIND_ICON[k] ?? KIND_ICON.OTHER}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-semibold text-text-primary">{m.title}</h2>
                      {m.subject_code && (
                        <span className="rounded-full bg-[var(--bg-raised)] px-2 py-0.5 font-mono text-[10px] font-semibold text-text-secondary">
                          {m.subject_code}
                        </span>
                      )}
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${KIND_TONE[k] ?? KIND_TONE.OTHER}`}>
                        {k}
                      </span>
                    </div>
                    {m.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-text-secondary">{m.description}</p>
                    )}
                    <p className="mt-1 text-[11px] text-text-muted">
                      {m.faculty_name ? `${m.faculty_name} · ` : ""}
                      {new Date(m.created_at).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                  {href && href !== "#" && (
                    <a
                      href={href}
                      target={isExternal(href) ? "_blank" : undefined}
                      rel={isExternal(href) ? "noreferrer noopener" : undefined}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-text-primary hover:bg-[var(--bg-raised)]"
                    >
                      Open
                      <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-center text-xs text-text-muted">
        Looking for something specific? Ask in the{" "}
        <Link href="/student/bridge" className="font-semibold text-action-primary hover:underline">
          class feed
        </Link>{" "}
        or open your{" "}
        <Link href="/student/academics" className="font-semibold text-action-primary hover:underline">
          academic command centre
        </Link>
        .
      </p>      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}
