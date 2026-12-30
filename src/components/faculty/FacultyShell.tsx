// src/components/faculty/FacultyShell.tsx
//
// The Faculty Stage-1 Gatekeeper app shell — mobile-first responsive.
//
// Desktop (md+): fixed left rail grouped into Teaching / Classroom /
// Planning / Account, backed by catalog facultyGatekeeper.nav merged with
// the code registry. Mobile (<md): sticky top bar, fixed bottom nav, and a
// slide-over drawer covering the full grouped nav.
//
// Graphite tokens only; success/warning/danger reserved for operational
// states (circuit breaker, alerts). Identity and department badges remain
// live from the faculty profile/state endpoints.

"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, MoreHorizontal, MessageSquareWarning, User } from "lucide-react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { useCatalog } from "@/hooks/useCatalog";
import { useFacultyState } from "@/hooks/useFacultyState";
import { useFacultyProfile } from "@/hooks/useFacultyProfile";
import { invalidateApiCache } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { IntegrityInboxStrip } from "@/components/integrity";
import { cn } from "@/lib/utils";
import type { FacultyGKNav } from "@/lib/faculty-gatekeeper-types";
import { mergeFacultyNav } from "@/lib/faculty-nav";
import { FacultyDrawer } from "./FacultyDrawer";
import {
  FACULTY_BOTTOM_NAV,
  buildFacultyNavGroups,
  getFacultyPageLabel,
  isFacultyNavActive,
} from "./nav-config";
import {
  FacultyAlert,
  facultyButtonClass,
} from "./shared/FacultyUI";

async function submitGrievance(title: string, description: string) {
  const res = await fetch("/api/faculty/forms/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    credentials: "include",
    body: JSON.stringify({
      formKey: "faculty_grievance",
      values: { category: "faculty", title, description, priority: "MEDIUM" },
    }),
  });
  if (res.ok) invalidateApiCache("/api/faculty/state/gatekeeper");
}

function GrievanceModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [title, setTitle] = React.useState("");
  const [desc, setDesc] = React.useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const submit = async () => {
    if (!title.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      await submitGrievance(title.trim(), desc.trim());
      setTitle("");
      setDesc("");
      onClose();
    } catch {
      setError("Could not relay the grievance. Please try again.");
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Faculty Grievance"
      onClick={onClose}
    >
      <div
        className="surface-card w-full max-w-md bg-bg-surface p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center gap-2">
          <MessageSquareWarning className="size-4 text-action-warning" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-text-primary">Faculty Grievance</h3>
        </div>
        {error && (
          <FacultyAlert tone="danger" className="mb-3">
            {error}
          </FacultyAlert>
        )}
        <label
          htmlFor="grievance-title"
          className="mb-1 block text-xs font-medium text-text-secondary"
        >
          Title
        </label>
        <input
          id="grievance-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mb-3 min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          placeholder="What needs escalation?"
        />
        <label
          htmlFor="grievance-details"
          className="mb-1 block text-xs font-medium text-text-secondary"
        >
          Details
        </label>
        <textarea
          id="grievance-details"
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          rows={3}
          className="mb-3 w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          placeholder="Context, impact, requested action…"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className={facultyButtonClass("ghost", "md")}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={sending || !title.trim()}
            className={facultyButtonClass("primary", "md")}
          >
            {sending ? "Relaying…" : "Relay to OIE"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { catalog, loading } = useCatalog(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [grievanceOpen, setGrievanceOpen] = useState(false);

  const nav: FacultyGKNav[] = useMemo(
    () => mergeFacultyNav(catalog?.facultyGatekeeper?.nav),
    [catalog?.facultyGatekeeper?.nav],
  );
  const groups = useMemo(() => buildFacultyNavGroups(nav), [nav]);

  // identity + department come from the live state/profile endpoints — never hardcoded.
  const { state: facultyState } = useFacultyState();
  const { profile } = useFacultyProfile();
  const identityName = profile?.identity?.name ?? facultyState?.identity?.name ?? "Faculty";
  const deptBadge =
    (profile?.identity?.department
      ? `${profile.identity.department} · ${profile.identity.role}`
      : null) ??
    (facultyState?.scope?.classes?.length
      ? `${facultyState.scope.classes
          .map((c) => c.name || `${c.year} ${c.section}`)
          .slice(0, 2)
          .join(", ")} · ${facultyState.identity.role}`
      : facultyState?.identity?.role ?? "Faculty");

  const circuitOpen = Boolean(catalog?.facultyGatekeeper?.llmCircuitOpen);
  const pageLabel = getFacultyPageLabel(pathname);
  const moreActive =
    !FACULTY_BOTTOM_NAV.some((item) => isFacultyNavActive(pathname, item.href));

  return (
    <div className="min-h-dvh bg-bg-base">
      <a
        href="#faculty-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-action-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      {/* Desktop / tablet rail */}
      <FacultyDrawer
        open={true}
        onClose={() => {}}
        isRail={true}
        groups={groups}
        navLoading={loading}
        identityName={identityName}
        deptBadge={deptBadge}
        circuitOpen={circuitOpen}
        onOpenGrievance={() => setGrievanceOpen(true)}
      />

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-bg-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
        <div className="flex h-14 items-center gap-2 px-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="flex size-11 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-text-muted">
              Faculty Console
            </p>
            <p className="truncate text-sm font-bold text-text-primary">{pageLabel}</p>
          </div>
          <button
            type="button"
            onClick={() => setGrievanceOpen(true)}
            aria-label="Faculty Grievance"
            className="flex size-11 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <MessageSquareWarning
              className={cn("size-5", circuitOpen && "text-action-warning")}
              aria-hidden="true"
            />
          </button>
          <Link
            href="/faculty/profile"
            aria-label="Faculty profile"
            className="flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-action-primary text-xs font-bold text-white">
              {identityName.charAt(0).toUpperCase() || <User className="size-4" />}
            </span>
          </Link>
        </div>
        {circuitOpen && (
          <div className="border-t border-action-warning/25 bg-action-warning/10 px-3 py-1.5 text-[11px] font-medium text-action-warning">
            @agent Circuit Breaker Open — Fast-Lookup Mode
          </div>
        )}
      </header>

      {/* Main content */}
      <div className="md:pl-64">
        <main
          id="faculty-main-content"
          tabIndex={-1}
          className="min-w-0 pb-[calc(3.5rem+env(safe-area-inset-bottom))] outline-none md:pb-0"
        >
          {/* Role-scoped "Needs Wiring" inbox strip — hidden for roles with no
              integrity inbox; never a false "All wired" claim. */}
          <IntegrityInboxStrip compact />
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-around border-t border-border bg-bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {FACULTY_BOTTOM_NAV.map((item) => {
          const active = isFacultyNavActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold transition-colors",
                active ? "text-text-primary" : "text-text-muted hover:text-text-secondary",
              )}
            >
              <span
                className={cn(
                  "flex items-center justify-center rounded-lg px-2.5 py-1 transition-colors",
                  active && "bg-action-primary/10 text-action-primary",
                )}
              >
                <Icon className="size-5" aria-hidden="true" />
              </span>
              {item.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open all navigation"
          aria-current={moreActive ? "page" : undefined}
          className={cn(
            "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold transition-colors",
            moreActive ? "text-text-primary" : "text-text-muted hover:text-text-secondary",
          )}
        >
          <span
            className={cn(
              "flex items-center justify-center rounded-lg px-2.5 py-1 transition-colors",
              moreActive && "bg-action-primary/10 text-action-primary",
            )}
          >
            <MoreHorizontal className="size-5" aria-hidden="true" />
          </span>
          More
        </button>
      </nav>

      {/* Mobile slide-over drawer */}
      <FacultyDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        groups={groups}
        navLoading={loading}
        identityName={identityName}
        deptBadge={deptBadge}
        circuitOpen={circuitOpen}
        onOpenGrievance={() => setGrievanceOpen(true)}
      />

      <GrievanceModal open={grievanceOpen} onClose={() => setGrievanceOpen(false)} />
    </div>
  );
}

export function FacultyShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard allowedRoles={["faculty", "hod", "admin", "sysadmin"]}>
      <ShellInner>{children}</ShellInner>
    </AuthGuard>
  );
}
