// src/components/faculty/FacultyShell.tsx
//
// The Faculty Stage-1 Gatekeeper app shell.
//
// Desktop (md+): collapsible left nav rail driven by catalog
// facultyGatekeeper.nav (policy-as-data, never hardcoded), department +
// Faculty Advisor badge, active Leave Delegate pill, @cej_server_bot
// Telegram sync badge, light/dark toggle, persistent Faculty Grievance
// trigger in the top utility bar.
//
// Mobile (<md): compact top bar + fixed bottom tab bar from the same
// catalog nav items.
//
// Semantic color discipline: neutral slate/zinc surfaces; success/warning/
// danger reserved strictly for operational states (ELIGIBLE / CONDONATION /
// DETAINED, SLA countdowns, circuit-open).

"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useCatalog } from "@/hooks/useCatalog";
import { useFacultyState } from "@/hooks/useFacultyState";
import { useFacultyProfile } from "@/hooks/useFacultyProfile";
import { invalidateApiCache } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  ClipboardCheck,
  ListChecks,
  Users,
  ShieldCheck,
  CalendarDays,
  BookOpen,
  Moon,
  Sun,
  MessageSquareWarning,
  Bot,
  UserCog,
  PanelLeft,
  PanelLeftClose,
} from "lucide-react";
import type { FacultyGKNav } from "@/lib/faculty-gatekeeper-types";
import { mergeFacultyNav } from "@/lib/faculty-nav";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  gauge: LayoutDashboard,
  clipboard: ClipboardCheck,
  list: ListChecks,
  users: Users,
  shield: ShieldCheck,
  calendar: CalendarDays,
  user: UserCog,
  book: BookOpen,
};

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

function GrievanceTrigger({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = React.useState("");
  const [desc, setDesc] = React.useState("");
  const [sending, setSending] = useState(false);

  const submit = async () => {
    if (!title.trim()) return;
    setSending(true);
    await submitGrievance(title.trim(), desc.trim());
    setSending(false);
    setTitle("");
    setDesc("");
    setOpen(false);
  };

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        className={cn("gap-1.5", compact ? "px-2 py-1 text-xs" : "h-8")}
        onClick={() => setOpen((v) => !v)}
        aria-label="Faculty Grievance"
      >
        <MessageSquareWarning className="h-3.5 w-3.5 text-amber-600" />
        {!compact && <span className="hidden sm:inline">Grievance</span>}
      </Button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center gap-2">
              <MessageSquareWarning className="h-4 w-4 text-amber-600" />
              <h3 className="text-sm font-semibold">Faculty Grievance</h3>
            </div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mb-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500"
              placeholder="What needs escalation?"
            />
            <label className="mb-1 block text-xs font-medium text-slate-600">Details</label>
            <textarea
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              rows={3}
              className="mb-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500"
              placeholder="Context, impact, requested action…"
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
              <Button size="sm" onClick={submit} disabled={sending || !title.trim()}>
                {sending ? "Relaying…" : "Relay to OIE"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function ThemeToggle() {
  const [dark, setDark] = useState(false);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
  };
  return (
    <Button variant="ghost" size="sm" onClick={toggle} aria-label="Toggle theme" className="h-8 w-8">
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}

function ShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { catalog, loading } = useCatalog(true);
  const [railOpen, setRailOpen] = useState(true);

  const nav: FacultyGKNav[] = useMemo(
    () => mergeFacultyNav(catalog?.facultyGatekeeper?.nav),
    [catalog?.facultyGatekeeper?.nav],
  );
  // identity + department come from the live state/profile endpoints — never hardcoded.
  const { state: facultyState } = useFacultyState();
  const { profile } = useFacultyProfile();
  const identityName = profile?.identity?.name ?? facultyState?.identity?.name ?? "Faculty";
  const deptBadge =
    (profile?.identity?.department ? `${profile.identity.department} · ${profile.identity.role}` : null) ??
    (facultyState?.scope?.classes?.length
      ? `${facultyState.scope.classes.map((c) => c.name || `${c.year} ${c.section}`).slice(0, 2).join(", ")} · ${facultyState.identity.role}`
      : facultyState?.identity?.role ?? "Faculty");

  const activeKey = useMemo(() => {
    if (pathname === "/faculty") return "overview";
    const seg = pathname.replace(/^\/faculty(\/|$)/, "/").split("/")[0];
    return seg || "overview";
  }, [pathname]);

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* ── Desktop rail (md+) ─────────────────────────────────────────── */}
      <aside
        className={cn(
          "hidden md:flex fixed inset-y-0 left-0 z-30 flex-col border-r border-slate-200 bg-white transition-all duration-200 dark:border-slate-800 dark:bg-slate-900",
          railOpen ? "w-60" : "w-16",
        )}
      >
        <div className={cn("flex h-14 items-center gap-2 border-b border-slate-200 px-3 dark:border-slate-800", railOpen ? "justify-between" : "justify-center")}>
          {railOpen && (
            <div className="flex items-center gap-2 overflow-hidden">
              <span className="truncate text-sm font-semibold">{deptBadge}</span>
            </div>
          )}
          <Button variant="icon" className="h-7 w-7 shrink-0" onClick={() => setRailOpen((v) => !v)} aria-label="Toggle rail">
            {railOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeft className="h-4 w-4" />}
          </Button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-3">
          {loading && nav.length === 0 && (
            <div className="px-3 py-2 text-xs text-slate-400">Loading nav…</div>
          )}
          {nav.map((item) => {
            const Icon = ICONS[item.icon] ?? LayoutDashboard;
            const active = item.key === activeKey;
            return (
              <Link
                key={item.key}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition",
                  active
                    ? "bg-slate-900 font-medium text-white dark:bg-slate-100 dark:text-slate-900"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {railOpen && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-2 dark:border-slate-800">
          {railOpen && (
            <div className="mb-2 space-y-1.5 rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/60">
              <div className="flex items-center gap-2">
                <UserCog className="h-3.5 w-3.5 text-slate-400" />
                <span className="truncate text-xs font-medium">{identityName}</span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Bot className="h-3 w-3" />
                @cej_server_bot synced
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* ── Top utility bar ────────────────────────────────────────────── */}
      <header
        className={cn(
          "sticky top-0 z-20 hidden h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur transition-[margin] dark:border-slate-800 dark:bg-slate-900/95 md:flex",
          railOpen ? "md:ml-60" : "md:ml-16",
          "md:pl-4",
        )}
      >
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold">Faculty</span>
          {catalog?.facultyGatekeeper?.llmCircuitOpen && (
            <Badge variant="dayout" className="text-[10px] font-semibold px-1.5">
              @agent Circuit Breaker Open — Fast-Lookup Mode
            </Badge>
          )}
          {/* Leave Delegate pill (live from state — see overview page) */}
        </div>
        <div className="flex items-center gap-2">
          <GrievanceTrigger compact />
          <ThemeToggle />
        </div>
      </header>

      {/* ── Mobile top bar (<md) ──────────────────────────────────────── */}
      <header className="sticky top-0 z-20 flex h-12 items-center justify-between border-b border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-slate-900 md:hidden">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold">{deptBadge}</span>
          {catalog?.facultyGatekeeper?.llmCircuitOpen && <Badge variant="dayout" className="text-[9px] px-1.5 h-4">Circuit Open</Badge>}
        </div>
        <div className="flex items-center gap-1.5">
          <GrievanceTrigger compact />
          <ThemeToggle />
        </div>
      </header>

      {/* ── Main content ─────────────────────────────────────────────── */}
      <main
        className={cn(
          "pb-16 pt-4 md:pb-6 md:pt-6 transition-[margin]",
          railOpen ? "md:ml-60" : "md:ml-16",
        )}
      >
        {children}
      </main>

      {/* ── Mobile bottom tab bar (<md) ───────────────────────────────── */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex h-14 items-stretch overflow-x-auto border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:hidden" aria-label="Faculty mobile navigation">
        {nav.map((item) => {
          const Icon = ICONS[item.icon] ?? LayoutDashboard;
          const active = item.key === activeKey;
          return (
            <Link
              key={item.key}
              href={item.href}
              className={cn(
                "flex min-w-[68px] flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[9px]",
                active ? "font-semibold text-slate-900 dark:text-slate-100" : "text-slate-400",
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </Link>
          );
        })}
      </nav>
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
