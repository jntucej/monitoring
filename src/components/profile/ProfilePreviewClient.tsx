// src/components/profile/ProfilePreviewClient.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronRight, MapPin, Phone, Mail, Building2, UserCircle2,
  ShieldCheck, FolderOpen, ArrowUpRight, Clock,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface PersonProfile {
  id: string;
  name: string;
  email: string;
  officialPhone: string | null;
  role: string;
  status: string;
  departmentId: string | null;
  uniqueId: string | null;
  lastLoginAt: string | null;
}

interface ProfessionalDetails {
  type: "employee" | "student";
  employee_id?: string;
  designation?: string;
  department_id?: string;
  staff_category?: string;
  roll?: string;
  year?: number;
  section?: string;
  branch?: string;
  department?: string;
  hostel_block?: string;
  room_number?: string;
}

interface Position {
  id: string;
  position_key: string;
  display_title: string;
  is_active: boolean;
  effective_from: string;
  effective_to: string | null;
  notes?: string;
}

interface Relationship {
  relationship: string;
  status: string;
  // outgoing
  target_type?: string;
  target_id?: string;
  target_name?: string | null;
  target_position?: string | null;
  // incoming
  source_type?: string;
  source_id?: string;
  source_name?: string | null;
  source_position?: string | null;
}

interface ProfileData {
  person: PersonProfile;
  professional: ProfessionalDetails | null;
  positions: Position[];
  relationships: {
    outgoing: Relationship[];
    incoming: Relationship[];
  };
}

// ── Helper ────────────────────────────────────────────────────────────────────

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: "numeric", month: "short", day: "numeric",
    });
  } catch {
    return iso;
  }
}

// ── Component ─────────────────────────────────────────────────────────────────

export function ProfilePreviewClient({ userId }: { userId: string }) {
  const [data, setData] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/profiles/${encodeURIComponent(userId)}`, { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => {
        if (cancelled) return;
        if (json?.success && json?.data) setData(json.data as ProfileData);
        else setError("Unable to load profile.");
      })
      .catch(() => {
        if (!cancelled) setError("Profile not available.");
      })
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [userId]);

  if (loading) {
    return (
      <div className="flex items-center gap-3 text-sm text-text-muted py-8">
        <Clock className="h-4 w-4 animate-spin" />
        Loading profile…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-border bg-bg-elevated p-6 text-center">
        <p className="text-sm text-text-muted">{error ?? "Not found"}</p>
        <Link href="/profile" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-action-primary hover:underline">
          Back to profile
          <ChevronRight className="h-3 w-3" />
        </Link>
      </div>
    );
  }

  const { person, professional, positions, relationships } = data;
  const hasPositions = positions.length > 0;
  const hasRelationships =
    relationships.outgoing.length > 0 || relationships.incoming.length > 0;

  return (
    <div className="space-y-6">
      {/* ── Header card ──────────────────────────────────────────────────── */}
      <div className="flex items-start gap-4 rounded-2xl border border-border bg-bg-elevated p-5">
        {/* Avatar */}
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-action-primary/10 text-xl font-bold text-action-primary">
          {person.name?.[0] ?? "?"}
        </div>
        {/* Identity */}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold text-text-primary">
            {person.name}
          </h1>
          <p className="text-xs text-text-muted">
            {person.role}
            {person.status !== "ACTIVE" && (
              <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-600 text-[10px] font-semibold uppercase">
                {person.status}
              </span>
            )}
          </p>
          {person.uniqueId && (
            <p className="mt-0.5 text-[11px] text-text-muted font-mono">
              {person.uniqueId}
            </p>
          )}
        </div>
      </div>

      {/* ── Layer A · Professional identity ──────────────────────────────── */}
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
          <UserCircle2 className="h-4 w-4" />
          Professional identity
        </h2>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
          {professional?.type === "employee" && professional.designation && (
            <Field label="Designation" value={professional.designation} />
          )}
          {professional?.type === "employee" && professional.employee_id && (
            <Field label="Employee ID" value={professional.employee_id} />
          )}
          {professional?.type === "student" && professional.roll && (
            <Field label="Roll No." value={professional.roll} />
          )}
          {professional?.type === "student" && professional.branch && (
            <Field label="Branch" value={professional.branch} />
          )}
          {professional?.type === "student" && professional.year && (
            <Field label="Year" value={String(professional.year)} />
          )}
          {(professional?.department || professional?.department_id) && (
            <Field label="Department" value={professional.department ?? professional.department_id ?? "—"} />
          )}
          {professional?.type === "student" && professional.hostel_block && (
            <Field label="Hostel Block" value={professional.hostel_block} />
          )}
          {person.email && (
            <Field
              label="Official email"
              value={person.email}
              action={{ icon: Mail, href: `mailto:${person.email}`, label: "Email" }}
            />
          )}
          {person.officialPhone && (
            <Field
              label="Phone"
              value={person.officialPhone}
              action={{ icon: Phone, href: `tel:${person.officialPhone}`, label: "Call" }}
            />
          )}
          {person.lastLoginAt && (
            <Field label="Last login" value={formatDate(person.lastLoginAt)} />
          )}
        </dl>
      </section>

      {/* ── Layer B · Institutional authority ────────────────────────────── */}
      {hasPositions && (
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
            <ShieldCheck className="h-4 w-4" />
            Positions held
          </h2>
          <ul className="space-y-2">
            {positions.map((p) => (
              <li key={p.id} className="flex items-start gap-3 text-xs">
                <FolderOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-muted" />
                <div className="flex-1">
                  <span className="font-semibold text-text-primary">{p.display_title}</span>
                  <span className="ml-2 rounded bg-bg-sunken px-1.5 py-0.5 text-[10px] text-text-muted">
                    {p.position_key}
                  </span>
                  <p className="mt-0.5 text-text-muted">
                    {formatDate(p.effective_from)}
                    {p.effective_to ? ` – ${formatDate(p.effective_to)}` : " – present"}
                    {p.notes ? ` · ${p.notes}` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── Relationships ─────────────────────────────────────────────────── */}
      {hasRelationships && (
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
            <ArrowUpRight className="h-4 w-4" />
            Organizational relationships
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {relationships.outgoing.length > 0 && (
              <RelCol title="Reports / Delegates to" rels={relationships.outgoing} side="out" />
            )}
            {relationships.incoming.length > 0 && (
              <RelCol title="Supervised / Escalated by" rels={relationships.incoming} side="in" />
            )}
          </div>
        </section>
      )}

      {/* ── Official contact ──────────────────────────────────────────────── */}
      {(person.email || person.officialPhone) && (
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
            <MapPin className="h-4 w-4" />
            Official contact
          </h2>
          <div className="flex flex-wrap gap-3">
            {person.email && (
              <a
                href={`mailto:${person.email}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-bg-sunken px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated transition-colors"
              >
                <Mail className="h-3.5 w-3.5" />
                {person.email}
              </a>
            )}
            {person.officialPhone && (
              <a
                href={`tel:${person.officialPhone}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-bg-sunken px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated transition-colors"
              >
                <Phone className="h-3.5 w-3.5" />
                {person.officialPhone}
              </a>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function Field({
  label,
  value,
  action,
}: {
  label: string;
  value: string;
  action?: { icon: typeof Mail; href: string; label: string };
}) {
  const Icon = action?.icon ?? Building2;
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-wider text-text-muted">{label}</dt>
      <dd className="mt-0.5 flex items-center gap-1.5 text-text-primary">
        <span className="truncate">{value}</span>
        {action && (
          <a href={action.href} className="shrink-0 text-action-primary hover:underline text-[10px]">
            {action.label}
          </a>
        )}
      </dd>
    </div>
  );
}

function RelCol({
  title,
  rels,
  side,
}: {
  title: string;
  rels: Relationship[];
  side: "in" | "out";
}) {
  return (
    <div>
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-text-muted">{title}</h3>
      <ul className="space-y-1.5">
        {rels.map((r, i) => {
          const displayName =
            side === "out" ? r.target_name ?? r.target_position ?? "unknown" : r.source_name ?? r.source_position ?? "unknown";
          const entityHref =
            side === "out"
              ? r.target_type === "position" && r.target_id
                ? `/positions/${r.target_id}`
                : r.target_id
                  ? `/profile/${r.target_id}`
                  : null
              : r.source_type === "position" && r.source_id
                ? `/positions/${r.source_id}`
                : r.source_id
                  ? `/profile/${r.source_id}`
                  : null;
          return (
            <li key={i} className="flex items-center gap-2 text-xs text-text-primary">
              <span className="rounded bg-bg-sunken px-1.5 py-0.5 text-[10px] font-medium text-text-muted">
                {r.relationship}
              </span>
              {entityHref ? (
                <Link href={entityHref} className="font-medium hover:text-action-primary hover:underline truncate">
                  {displayName}
                </Link>
              ) : (
                <span className="truncate">{displayName}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
