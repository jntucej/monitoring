"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /faculty/profile — the self-facing faculty profile.
 *
 * Everything about "who I am and what I deal with":
 *   1. Identity  — name, role, designation, department, contact, joining date.
 *   2. Teaching  — how many classes I teach, how many subjects (the
 *     "multiple subjects × multiple classes" load), per-class detail.
 *   3. Achievements — review rating, mentees advised, knowledge gaps closed,
 *     study materials published (all read-only aggregates, never fabricated).
 *   4. Assignment history — my faculty_assignments rows (class, subject,
 *     role, when, active/inactive).
 *
 * All data flows from the single /api/faculty/profile BFF call; every section
 * degrades to an explicit "no data" state when a slice is empty.
 */

import Link from "next/link";
import {
  User,
  Phone,
  Mail,
  Briefcase,
  Building2,
  Calendar,
  BookOpen,
  Star,
  Users,
  BrainCircuit,
  FileText,
  Layers,
  History,
  ArrowRight,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/EmptyState";
import { useFacultyProfile } from "@/hooks/useFacultyProfile";

export default function FacultyProfilePage() {
  const { profile, loading, error } = useFacultyProfile();

  if (loading || (!profile && error === null)) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 text-sm text-text-secondary">
        Loading your profile…
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <EmptyState title="Profile not available" description={error ?? "Could not load your faculty profile."} />
      </div>
    );
  }

  const { identity, teachingLoad, achievements, assignments } = profile;

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      {/* ── Identity header ──────────────────────────────────────────── */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <User className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-text-primary">{identity.name ?? "Faculty"}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Badge variant="entry" dot={false}>{identity.role}</Badge>
                {identity.designation && <Badge variant="offline" dot={false}>{identity.designation}</Badge>}
                {identity.isHod && <Badge variant="success" dot={false}>HOD</Badge>}
              </div>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 text-xs text-text-secondary">
            {identity.department && (
              <span className="flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5" />
                {identity.department}
              </span>
            )}
            {identity.joiningDate && (
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                Since {new Date(identity.joiningDate).toLocaleDateString("en-IN", { year: "numeric", month: "short" })}
              </span>
            )}
          </div>
        </div>

        {(identity.email || identity.phone) && (
          <div className="mt-4 flex flex-wrap gap-4 border-t border-slate-100 pt-4 text-xs text-text-secondary dark:border-slate-800">
            {identity.email && (
              <span className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5" />
                <a href={`mailto:${identity.email}`} className="hover:text-text-primary">{identity.email}</a>
              </span>
            )}
            {identity.phone && (
              <span className="flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" />
                {identity.phone}
              </span>
            )}
          </div>
        )}
      </div>

      {/* ── Teaching load ───────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatTile
          icon={<Layers className="h-5 w-5" />}
          label="Classes"
          value={String(teachingLoad.totalClasses)}
          sub="assigned to you"
          href="/faculty/schedule"
        />
        <StatTile
          icon={<BookOpen className="h-5 w-5" />}
          label="Subjects"
          value={String(teachingLoad.totalSubjects)}
          sub="across your classes"
          href="/faculty/evaluations"
        />
        <StatTile
          icon={<Users className="h-5 w-5" />}
          label="Mentees"
          value={String(achievements.menteesAdvised)}
          sub="you advise"
          href="/faculty/mentees"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
          <Briefcase className="h-4 w-4 text-slate-400" />
          What I teach
        </div>
        {teachingLoad.classes.length === 0 ? (
          <EmptyState title="No classes assigned" description="Your teaching load will appear here once you're assigned to classes." />
        ) : (
          <ul className="space-y-2">
            {teachingLoad.classes.map((c) => (
              <li
                key={c.classId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/40"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/faculty/schedule?class=${encodeURIComponent(c.classId)}`}
                    className="text-sm font-medium text-text-primary underline-offset-2 hover:text-sky-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-primary"
                  >
                    {c.label}
                  </Link>
                  <span className="text-[11px] text-slate-400">timetable</span>
                  <Link
                    href={`/faculty/assignments?class=${encodeURIComponent(c.classId)}`}
                    className="text-[11px] font-medium text-sky-600 hover:underline"
                  >
                    assignments →
                  </Link>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={c.role === "class_teacher" ? "success" : "entry"} dot={false}>
                    {c.role === "class_teacher" ? "Class Teacher" : "Subject"}
                  </Badge>
                  {c.subjects.map((s) => (
                    <Badge key={s} variant="offline" dot={false} className="font-mono">{s}</Badge>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ── Achievements ────────────────────────────────────────────── */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
          <Star className="h-4 w-4 text-amber-500" />
          Achievements
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <AchievementCell
            icon={<Star className="h-4 w-4 text-amber-500" />}
            label="Avg rating"
            value={achievements.reviewAverage != null ? achievements.reviewAverage.toFixed(1) : "—"}
            hint={`${achievements.reviewCount} reviews`}
            href="/faculty/evaluations"
          />
          <AchievementCell
            icon={<Users className="h-4 w-4 text-sky-500" />}
            label="Mentees advised"
            value={String(achievements.menteesAdvised)}
            href="/faculty/mentees"
          />
          <AchievementCell
            icon={<BrainCircuit className="h-4 w-4 text-violet-500" />}
            label="Gaps closed"
            value={String(achievements.knowledgeGapsClosed)}
            href="/faculty/bridge"
          />
          <AchievementCell
            icon={<FileText className="h-4 w-4 text-emerald-500" />}
            label="Materials"
            value={String(achievements.materialsPublished)}
            href="/faculty"
          />
        </div>
      </div>

      {/* ── Assignment history ──────────────────────────────────────── */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
          <History className="h-4 w-4 text-slate-400" />
          Assignment history
        </div>
        {assignments.length === 0 ? (
          <EmptyState title="No assignments recorded" description="Your past and current subject/class assignments will appear here." />
        ) : (
          <ul className="space-y-1.5">
            {assignments.slice(0, 12).map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs"
              >
                <span className="flex items-center gap-2">
                  <Badge variant={a.isActive ? "success" : "offline"} dot={false} className="w-14 justify-center">
                    {a.isActive ? "ACTIVE" : "CLOSED"}
                  </Badge>
                  <Link
                    href={`/faculty/assignments?class=${encodeURIComponent(a.id)}`}
                    className="font-medium text-text-primary underline-offset-2 hover:text-sky-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-primary"
                  >
                    {a.classLabel ?? "Unknown class"}
                  </Link>
                  <span className="font-mono text-text-secondary">{a.subjectCode}</span>
                </span>
                <span className="text-text-secondary">
                  {a.role.replace("_", " ")} · {new Date(a.assignedAt).toLocaleDateString("en-IN")}
                </span>
              </li>
            ))}
            {assignments.length > 12 && (
              <li>
                <Link
                  href="/faculty/evaluations"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  View all in evaluations <ArrowRight className="h-3 w-3" />
                </Link>
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}

function StatTile({ icon, label, value, sub, href }: { icon: React.ReactNode; label: string; value: string; sub?: string; href?: string }) {
  const inner = (
    <div className="rounded-xl border border-slate-200 bg-white p-4 transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900/50">
      <div className="flex items-center gap-2 text-text-secondary">{icon}
        <span className="text-xs font-medium">{label}</span>
      </div>
      <div className="mt-2 text-2xl font-semibold text-text-primary">{value}</div>
      {sub && <div className="text-[11px] text-text-secondary">{sub}</div>}
      {href && <div className="mt-1 text-[11px] font-medium text-sky-600">View details →</div>}
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

function AchievementCell({ icon, label, value, hint, href }: { icon: React.ReactNode; label: string; value: string; hint?: string; href?: string }) {
  const inner = (
    <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900/40">
      <div className="flex items-center gap-1.5 text-[11px] text-text-secondary">{icon}{label}</div>
      <div className="mt-1 text-lg font-semibold text-text-primary">{value}</div>
      {hint && <div className="text-[10px] text-text-secondary">{hint}</div>}
      {href && <div className="mt-1 text-[10px] font-medium text-sky-600">View details →</div>}      <DrillDownNav links={ [
  { href: "/faculty", label: "Home" },
] } />

    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}
