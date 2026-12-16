"use client";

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
  UserCog,
} from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/EmptyState";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useFacultyProfile } from "@/hooks/useFacultyProfile";
import {
  FacultyCard,
  FacultyInlineLoading,
  FacultyPageHeader,
  FacultyStatCard,
  FACULTY_PAGE_CLASS,
} from "@/components/faculty/shared/FacultyUI";

export default function FacultyProfilePage() {
  const { profile, loading, error } = useFacultyProfile();

  if (loading || (!profile && error === null)) {
    return (
      <div className={FACULTY_PAGE_CLASS}>
        <FacultyInlineLoading label="Loading your profile…" />
      </div>
    );
  }
  if (!profile) {
    return (
      <div className={FACULTY_PAGE_CLASS}>
        <EmptyState
          title="Profile not available"
          description={error ?? "Could not load your faculty profile."}
        />
      </div>
    );
  }

  const { identity, teachingLoad, achievements, assignments } = profile;

  return (
    <div className={FACULTY_PAGE_CLASS}>
      {/* ── Identity header ──────────────────────────────────────────── */}
      <FacultyCard>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-full border border-border bg-bg-elevated text-text-secondary sm:size-14">
              <User className="size-6 sm:size-7" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="break-words text-lg font-bold text-text-primary">
                {identity.name ?? "Faculty"}
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <Badge variant="entry" dot={false}>
                  {identity.role}
                </Badge>
                {identity.designation && (
                  <Badge variant="offline" dot={false}>
                    {identity.designation}
                  </Badge>
                )}
                {identity.isHod && (
                  <Badge variant="success" dot={false}>
                    HOD
                  </Badge>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-1 text-xs text-text-secondary sm:items-end">
            {identity.department && (
              <span className="flex items-center gap-1.5">
                <Building2 className="size-3.5" aria-hidden="true" />
                {identity.department}
              </span>
            )}
            {identity.joiningDate && (
              <span className="flex items-center gap-1.5">
                <Calendar className="size-3.5" aria-hidden="true" />
                Since{" "}
                {new Date(identity.joiningDate).toLocaleDateString("en-IN", {
                  year: "numeric",
                  month: "short",
                })}
              </span>
            )}
          </div>
        </div>

        {(identity.email || identity.phone) && (
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-border pt-4 text-xs text-text-secondary">
            {identity.email && (
              <span className="flex min-w-0 items-center gap-1.5">
                <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                <a
                  href={`mailto:${identity.email}`}
                  className="break-all hover:text-text-primary hover:underline"
                >
                  {identity.email}
                </a>
              </span>
            )}
            {identity.phone && (
              <span className="flex items-center gap-1.5">
                <Phone className="size-3.5" aria-hidden="true" />
                {identity.phone}
              </span>
            )}
          </div>
        )}
      </FacultyCard>

      {/* ── Teaching load ───────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile
          icon={<Layers className="size-5" />}
          label="Classes"
          value={String(teachingLoad.totalClasses)}
          sub="assigned to you"
          href="/faculty/schedule"
        />
        <StatTile
          icon={<BookOpen className="size-5" />}
          label="Subjects"
          value={String(teachingLoad.totalSubjects)}
          sub="across your classes"
          href="/faculty/academics#evaluations"
        />
        <StatTile
          icon={<Users className="size-5" />}
          label="Mentees"
          value={String(achievements.menteesAdvised)}
          sub="you advise"
          href="/faculty/academics#mentees"
        />
      </div>

      <FacultyCard title="What I teach" icon={Briefcase}>
        {teachingLoad.classes.length === 0 ? (
          <EmptyState
            title="No classes assigned"
            description="Your teaching load will appear here once you're assigned to classes."
          />
        ) : (
          <ul className="space-y-2">
            {teachingLoad.classes.map((c) => (
              <li
                key={c.classId}
                className="flex flex-col gap-2 rounded-xl border border-border bg-bg-elevated p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <Link
                    href={`/faculty/schedule?class=${encodeURIComponent(c.classId)}`}
                    className="text-sm font-medium text-text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    {c.label}
                  </Link>
                  <span className="text-[11px] text-text-muted">timetable</span>
                  <Link
                    href={`/faculty/assignments?class=${encodeURIComponent(c.classId)}`}
                    className="text-xs font-semibold text-action-info hover:underline"
                  >
                    assignments →
                  </Link>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant={c.role === "class_teacher" ? "success" : "entry"}
                    dot={false}
                  >
                    {c.role === "class_teacher" ? "Class Teacher" : "Subject"}
                  </Badge>
                  {c.subjects.map((s) => (
                    <Badge key={s} variant="offline" dot={false} className="font-mono">
                      {s}
                    </Badge>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </FacultyCard>

      {/* ── Achievements ────────────────────────────────────────────── */}
      <FacultyCard title="Achievements" icon={Star}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <AchievementCell
            icon={<Star className="size-4 text-action-warning" />}
            label="Avg rating"
            value={
              achievements.reviewAverage != null
                ? achievements.reviewAverage.toFixed(1)
                : "—"
            }
            hint={`${achievements.reviewCount} reviews`}
            href="/faculty/academics#evaluations"
          />
          <AchievementCell
            icon={<Users className="size-4 text-action-info" />}
            label="Mentees advised"
            value={String(achievements.menteesAdvised)}
            href="/faculty/academics#mentees"
          />
          <AchievementCell
            icon={<BrainCircuit className="size-4 text-action-primary" />}
            label="Gaps closed"
            value={String(achievements.knowledgeGapsClosed)}
            href="/faculty/academics#bridge"
          />
          <AchievementCell
            icon={<FileText className="size-4 text-action-success" />}
            label="Materials"
            value={String(achievements.materialsPublished)}
            href="/faculty/materials"
          />
        </div>
      </FacultyCard>

      {/* ── Assignment history ──────────────────────────────────────── */}
      <FacultyCard title="Assignment history" icon={History}>
        {assignments.length === 0 ? (
          <EmptyState
            title="No assignments recorded"
            description="Your past and current subject/class assignments will appear here."
          />
        ) : (
          <ul className="space-y-1.5">
            {assignments.slice(0, 12).map((a) => (
              <li
                key={a.id}
                className="flex flex-col gap-1.5 rounded-xl border border-border bg-bg-elevated px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="flex min-w-0 flex-wrap items-center gap-2">
                  <Badge
                    variant={a.isActive ? "success" : "offline"}
                    dot={false}
                    className="w-14 justify-center"
                  >
                    {a.isActive ? "ACTIVE" : "CLOSED"}
                  </Badge>
                  <Link
                    href={`/faculty/assignments?class=${encodeURIComponent(a.id)}`}
                    className="font-medium text-text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    {a.classLabel ?? "Unknown class"}
                  </Link>
                  <span className="font-mono text-text-secondary">{a.subjectCode}</span>
                </span>
                <span className="text-text-secondary">
                  {a.role.replace("_", " ")} ·{" "}
                  {new Date(a.assignedAt).toLocaleDateString("en-IN")}
                </span>
              </li>
            ))}
            {assignments.length > 12 && (
              <li>
                <Link
                  href="/faculty/academics#evaluations"
                  className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-action-info hover:underline"
                >
                  View all in evaluations <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </li>
            )}
          </ul>
        )}
      </FacultyCard>

      <DrillDownNav
        links={[
          { href: "/faculty", label: "Home" },
          { href: "/faculty/schedule", label: "Schedule" },
          { href: "/faculty/academics", label: "Academics" },
        ]}
      />
    </div>
  );
}

function StatTile({
  icon,
  label,
  value,
  sub,
  href,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  sub?: string;
  href?: string;
}) {
  const inner = (
    <div className="surface-card min-w-0 bg-bg-surface p-4 transition-colors hover:border-action-primary/40">
      <div className="flex items-center gap-2 text-text-secondary">
        {icon}
        <span className="text-xs font-medium">{label}</span>
      </div>
      <div className="mt-2 text-2xl font-bold tabular-nums text-text-primary">
        {value}
      </div>
      {sub && <div className="text-xs text-text-muted">{sub}</div>}
      {href && (
        <div className="mt-1 text-xs font-semibold text-action-info">View details →</div>
      )}
    </div>
  );
  return href ? (
    <Link
      href={href}
      className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
    >
      {inner}
    </Link>
  ) : (
    inner
  );
}

function AchievementCell({
  icon,
  label,
  value,
  hint,
  href,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  hint?: string;
  href?: string;
}) {
  const inner = (
    <div className="rounded-xl border border-border bg-bg-elevated p-3 transition-colors hover:border-border-strong">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-text-secondary">
        {icon}
        {label}
      </div>
      <div className="mt-1 text-lg font-bold tabular-nums text-text-primary">{value}</div>
      {hint && <div className="text-[11px] text-text-muted">{hint}</div>}
      {href && (
        <div className="mt-1 text-[11px] font-semibold text-action-info">
          View details →
        </div>
      )}
    </div>
  );
  return href ? (
    <Link
      href={href}
      className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
    >
      {inner}
    </Link>
  ) : (
    inner
  );
}
