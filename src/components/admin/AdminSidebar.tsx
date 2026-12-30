"use client";

/**
 * AdminSidebar — the collapsible manifest-driven shell for the admin
 * console. Mirrors the sysadmin Sidebar exactly (collapse behavior,
 * per-category open state, live infographic minis, active-route
 * highlighting, badge counts) but reads from its own manifest so the IAs
 * can diverge.
 *
 * - Drives its tree of categories/pages from the admin IA manifest
 *   (packages/admin-console-kit/manifest/ia.json).
 * - Collapsible per-category (localStorage-persisted) plus a global
 *   collapsed / expanded mode (icon-only rail).
 * - Renders a live "infographic" mini next to each category header, driven
 *   by the manifest's `infographic` spec + a live overview payload polled at
 *   the layout level.
 * - Auto-expands the category that contains the current route and highlights
 *   the active page row with aria-current + a live count badge.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Shield,
  QrCode,
  MapPin,
  FileSpreadsheet,
  UtensilsCrossed,
  GraduationCap,
  Plug,
  Webhook,
  Briefcase,
  HardHat,
  CalendarCheck,
  Calendar,
  UserCog,
  Settings,
  SlidersHorizontal,
  ShieldCheck,
  KeyRound,
  Globe,
  Smartphone,
  Building2,
  GitBranch,
  Bell,
  BellRing,
  ScrollText,
  Folder,
  Activity,
  HelpCircle,
  Leaf,
  Menu,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ArrowUpRight,
  BookOpen,
  Layers,
  Link2,
  ShieldAlert,
  Server,
  Database,
  HardDrive,
  Wifi,
  Network,
  BarChart2,
  Clock,
  AlertTriangle,
  Plus,
  FileText,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AdminSidebarInfographic } from "./AdminSidebarInfographic";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { ProfileMenuButton } from "@/components/shared/ProfileMenuButton";
import { RoleLogoutButton } from "@/components/shared/RoleLogoutButton";
import manifest from "../../../packages/admin-console-kit/manifest/ia.json";

// ── Admin overview payload shape (subset the infographic reads) ───────────
export interface AdminOverviewPayload {
  command?: { health: string[] };
  identity?: { total?: number; active: number; suspended: number; locked?: number; disabled?: number; deprovisioned: number };
  access?: { mfaCoverage: number; activeCoverage?: number };
  gates?: { status: string[] };
  monitoring?: { errorRate24h: number[] };
  alerts?: { critical: number; high: number; medium: number; low: number };
  automation?: { runs14d: number[] };
  data?: { backupFreshness: number };
  reference?: { departments: number; courses: number; sections: number };
  platform?: { envDrift: number | null; schemaDrift: number | null; schemaVersions?: number | null };
  governance?: { events7d: number[] };
  operations?: { traffic24h: number[] };
  analytics?: { traffic7d: number[] };
  counts?: Record<string, number>;
}

// ── Manifest shape (subset the sidebar consumes) ──────────────────────────
interface ManifestPage {
  id: string;
  route: string;
  title: string;
  kind?: string;
  pollMs?: number;
  sse?: string;
  children?: ManifestPage[];
  label?: string;
  href?: string;
  icon?: string;
  exact?: boolean;
}

interface ManifestCategory {
  id: string;
  label: string;
  icon: string;
  role?: string;
  infographic?: { kind: string; source: string; color?: string };
  order?: number;
  hidden?: boolean;
  pages: ManifestPage[];
}

interface Manifest {
  version: number;
  defaultExpanded?: string;
  categories: ManifestCategory[];
  personal?: ManifestPage[];
}

const ia = manifest as unknown as Manifest;

// ── Icon registry (manifest "icon" string → component) ───────────────────
const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  Users,
  Shield,
  QrCode,
  MapPin,
  FileSpreadsheet,
  UtensilsCrossed,
  GraduationCap,
  Plug,
  Webhook,
  Briefcase,
  HardHat,
  CalendarCheck,
  Calendar,
  UserCog,
  Settings,
  SlidersHorizontal,
  ShieldCheck,
  KeyRound,
  Globe,
  Smartphone,
  Building2,
  GitBranch,
  Bell,
  BellRing,
  ScrollText,
  Folder,
  Activity,
  HelpCircle,
  Leaf,
  Menu,
  BookOpen,
  Layers,
  Link2,
  ShieldAlert,
  Server,
  Database,
  HardDrive,
  Wifi,
  Network,
  BarChart2,
  Clock,
  AlertTriangle,
  Plus,
  FileText,
};

function iconFor(name?: string): LucideIcon {
  return (name && ICONS[name]) || Activity;
}

// ── LocalStorage keys (namespaced to admin so it never collides with
// sysadmin's sidebar persistence) ─────────────────────────────────────────
const OPEN_KEY = "admin:sidebar:open";
const COLLAPSED_KEY = "admin:sidebar:collapsed";

function loadAdminGroupOpen(pageId: string): boolean | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      window.localStorage.getItem(`admin:sidebar:page:${pageId}`) ??
      window.localStorage.getItem(pageId);
    if (raw !== null) {
      return raw === "1" || raw === "true" || raw === "open";
    }
  } catch {
    return null;
  }
  return null;
}

function saveAdminGroupOpen(pageId: string, isOpen: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`admin:sidebar:page:${pageId}`, isOpen ? "1" : "0");
    window.localStorage.setItem(pageId, isOpen ? "1" : "0");
  } catch {
    /* no-op */
  }
}

function loadOpenState(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(OPEN_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function loadCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

// ── Component ─────────────────────────────────────────────────────────────
export interface AdminSidebarProps {
  overview: AdminOverviewPayload | null;
  /** When true, force the rail to its expanded (label-visible) width and ignore
   *  the localStorage collapsed state. Used by the mobile off-canvas drawer,
   *  which is always wide enough to show labels. */
  forceExpanded?: boolean;
  /** Fire after any nav link is activated. The mobile drawer uses this to
   *  close itself on successful navigation. */
  onNavigate?: () => void;
}

export function AdminSidebar({ overview, forceExpanded, onNavigate }: AdminSidebarProps) {
  const pathname = usePathname();

  // Per-category open map. Hydrate from localStorage on mount; default to
  // "the manifest's defaultExpanded + all open" so the user sees every
  // category on first visit.
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [hydratedOpen, setHydratedOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [hydratedCollapsed, setHydratedCollapsed] = useState(false);
  // 1.9 — tail categories are hidden by default; "Show all" reveals them.
  const [showAll, setShowAll] = useState(false);

  // Sort by manifest `order` (1..6 canonical buckets first), then hide
  // `hidden: true` categories unless showAll is set.
  const categories = useMemo(
    () =>
      [...ia.categories]
        .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
        .filter((c) => showAll || !c.hidden),
    [ia.categories, showAll],
  );

  // Effective collapsed state: forceExpanded overrides the stored value.
  const isCollapsed = forceExpanded ? false : collapsed;

  useEffect(() => {
    setOpen((prev) => {
      const stored = loadOpenState();
      if (Object.keys(stored).length === 0) {
        const all: Record<string, boolean> = {};
        categories.forEach((c) => {
          all[c.id] = c.id === ia.defaultExpanded ? true : true;
        });
        return { ...all, ...prev };
      }
      const merged: Record<string, boolean> = { ...prev };
      categories.forEach((c) => {
        if (!(c.id in stored)) merged[c.id] = true;
        else merged[c.id] = stored[c.id];
      });
      return merged;
    });
    setHydratedOpen(true);
  }, [categories]);

  useEffect(() => {
    setCollapsed(loadCollapsed());
    setHydratedCollapsed(true);
  }, []);

  useEffect(() => {
    if (!hydratedOpen || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(OPEN_KEY, JSON.stringify(open));
    } catch {
      /* no-op */
    }
  }, [open, hydratedOpen]);

  useEffect(() => {
    if (!hydratedCollapsed || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
    } catch {
      /* no-op */
    }
  }, [collapsed, hydratedCollapsed]);

  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>({});

  const personalRoutes = useMemo(() => ia.personal ?? [], []);

  // Initial group hydration
  useEffect(() => {
    const initial: Record<string, boolean> = {};
    const initPages = (pages: ManifestPage[]) => {
      pages.forEach((p) => {
        if (p.children && p.children.length > 0) {
          const id = p.id || p.href || p.route || "";
          const stored = loadAdminGroupOpen(id);
          const pageUrl = p.href || (p.route ? `/admin/${p.route}` : "/admin");
          const isUnder =
            pathname === pageUrl ||
            pathname.startsWith(pageUrl + "/") ||
            p.children.some((c) => {
              const cUrl = c.href || (c.route ? `/admin/${c.route}` : "/admin");
              return pathname === cUrl || pathname.startsWith(cUrl + "/");
            });
          if (stored !== null) {
            initial[id] = stored || isUnder;
          } else {
            initial[id] = isUnder;
          }
        }
      });
    };

    categories.forEach((cat) => initPages(cat.pages));
    initPages(personalRoutes);
    setGroupOpen((prev) => ({ ...initial, ...prev }));
  }, [categories, personalRoutes, pathname]);

  // When collapsed, if the current path starts with page.route (or href), auto-expand the group
  useEffect(() => {
    const checkPages = (pages: ManifestPage[]) => {
      pages.forEach((p) => {
        if (p.children && p.children.length > 0) {
          const pageUrl = p.href || (p.route ? `/admin/${p.route}` : "/admin");
          const matches =
            pathname === pageUrl ||
            pathname.startsWith(pageUrl + "/") ||
            p.children.some((c) => {
              const cUrl = c.href || (c.route ? `/admin/${c.route}` : "/admin");
              return pathname === cUrl || pathname.startsWith(cUrl + "/");
            });
          if (matches) {
            const id = p.id || pageUrl;
            setGroupOpen((prev) => {
              if (prev[id]) return prev;
              saveAdminGroupOpen(id, true);
              return { ...prev, [id]: true };
            });
          }
        }
      });
    };

    categories.forEach((cat) => checkPages(cat.pages));
    checkPages(personalRoutes);
  }, [categories, personalRoutes, pathname]);

  const toggleGroup = useCallback((pageId: string) => {
    setGroupOpen((prev) => {
      const current = prev[pageId] ?? loadAdminGroupOpen(pageId) ?? false;
      const next = !current;
      saveAdminGroupOpen(pageId, next);
      return { ...prev, [pageId]: next };
    });
  }, []);

  // Auto-expand the category that contains the current route.
  const containingCatId = useMemo(() => {
    const active = categories.find((c) =>
      c.pages.some((p) => {
        const url = p.href || (p.route ? `/admin/${p.route}` : "/admin");
        if (pathname === url || pathname.startsWith(url + "/")) return true;
        if (
          p.children?.some((child) => {
            const childUrl = child.href || (child.route ? `/admin/${child.route}` : "/admin");
            return pathname === childUrl || pathname.startsWith(childUrl + "/");
          })
        ) {
          return true;
        }
        return false;
      })
    );
    return active?.id ?? null;
  }, [categories, pathname]);

  useEffect(() => {
    if (!hydratedOpen || !containingCatId) return;
    setOpen((prev) =>
      prev[containingCatId] ? prev : { ...prev, [containingCatId]: true }
    );
  }, [containingCatId, hydratedOpen]);

  const toggleCat = useCallback((id: string) => {
    setOpen((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const collapseAll = useCallback(() => {
    setOpen((prev) => {
      const next: Record<string, boolean> = { ...prev };
      categories.forEach((c) => (next[c.id] = false));
      return next;
    });
  }, [categories]);

  const expandAll = useCallback(() => {
    setOpen((prev) => {
      const next: Record<string, boolean> = { ...prev };
      categories.forEach((c) => (next[c.id] = true));
      return next;
    });
  }, [categories]);

  const widthClass = isCollapsed ? "w-16" : "w-64";

  return (
    <aside
      className={cn(
        "shrink-0 h-full bg-bg-surface border-r border-border flex flex-col",
        widthClass,
        "transition-[width] duration-200"
      )}
      aria-label="Admin navigation"
    >
      {/* Top bar: brand + collapse toggle + expand/collapse all */}
      <div className="flex items-center gap-2 px-3 py-3 border-b border-border">
        <button
          type="button"
          onClick={() => (forceExpanded ? undefined : setCollapsed((v) => !v))}
          aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!isCollapsed}
          className={cn(
            "inline-flex items-center justify-center rounded-md p-1.5",
            "text-text-muted hover:text-text-primary hover:bg-bg-elevated",
            "focus:outline-none focus-visible:ring-2 focus-visible:ring-action-primary",
            "transition-colors"
          )}
        >
          {isCollapsed ? <Menu className="h-4 w-4" /> : <ChevronsDownUp className="h-4 w-4" />}
        </button>
        {!isCollapsed && (
          <>
            <BrandLogo
              variant="mark"
              size="xs"
              motion="reactive"
              status="idle"
              className="shrink-0"
              alt="JNTUH UCEJ — Admin"
            />
            <span className="text-sm font-semibold tracking-tight text-text-primary flex-1 min-w-0 truncate">
              Admin
            </span>
            <button
              type="button"
              onClick={collapseAll}
              title="Collapse all"
              className="inline-flex items-center justify-center rounded-md p-1 text-text-muted hover:text-text-primary hover:bg-bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
            >
              <ChevronsDownUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={expandAll}
              title="Expand all"
              className="inline-flex items-center justify-center rounded-md p-1 text-text-muted hover:text-text-primary hover:bg-bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
            >
              <ChevronsUpDown className="h-3.5 w-3.5" />
            </button>
            {!showAll && ia.categories.some((c) => c.hidden) && (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                title="Show all categories"
                className="rounded-md px-2 py-1 text-xs text-text-muted hover:text-text-primary hover:bg-bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
              >
                Show all
              </button>
            )}
          </>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto py-2.5 px-2 space-y-2">
        {categories.map((cat) => {
          const Icon = iconFor(cat.icon);
          const isOpen = open[cat.id] ?? false;
          const isCollapsedInner = isCollapsed;

          if (isCollapsedInner) {
            return (
              <div key={cat.id} className="px-1 py-0.5">
                <Link
                  href={cat.pages[0]?.href ?? "/admin/overview"}
                  aria-label={cat.label}
                  title={cat.label}
                  onClick={() => {
                    if (!forceExpanded) setCollapsed(false);
                    onNavigate?.();
                  }}
                  className="flex items-center justify-center h-9 w-full rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-elevated transition-colors"
                >
                  <Icon className="h-4 w-4" />
                </Link>
              </div>
            );
          }

          return (
            <div key={cat.id} className="select-none">
              <div className="flex items-center gap-1 px-1 py-1">
                <button
                  type="button"
                  onClick={() => toggleCat(cat.id)}
                  aria-expanded={isOpen}
                  className="flex items-center gap-1.5 flex-1 min-w-0 rounded-lg px-2 py-1 text-text-muted hover:text-text-primary hover:bg-bg-elevated/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-action-primary transition-colors"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider truncate flex-1 text-left">
                    {cat.label}
                  </span>
                  <ChevronRight
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 transition-transform",
                      isOpen ? "rotate-90" : "rotate-0"
                    )}
                    aria-hidden="true"
                  />
                </button>
                <div className="shrink-0 w-12 flex items-center justify-end pr-1">
                  <AdminSidebarInfographic
                    spec={cat.infographic}
                    overview={overview}
                  />
                </div>
              </div>

              {isOpen && (
                <ul className="space-y-0.5 pb-1 pl-1">
                  {cat.pages.map((page) => {
                    const pageId = page.id || page.href || page.route || page.label || "";
                    const pageTitle = page.title || page.label || "";
                    const pageHref = page.href || (page.route ? `/admin/${page.route}` : "/admin");
                    const PageIcon = iconFor(page.icon);

                    if (page.children && page.children.length > 0) {
                      const isGroupOpen = groupOpen[pageId] ?? false;
                      const isGroupActive =
                        pathname === pageHref ||
                        pathname.startsWith(pageHref + "/") ||
                        page.children.some((c) => {
                          const cUrl = c.href || (c.route ? `/admin/${c.route}` : "/admin");
                          return pathname === cUrl || pathname.startsWith(cUrl + "/");
                        });

                      return (
                        <li key={pageId} className="space-y-0.5">
                          <button
                            type="button"
                            onClick={() => toggleGroup(pageId)}
                            aria-expanded={isGroupOpen}
                            className={cn(
                              "flex items-center gap-2 w-full rounded-lg px-2.5 py-1.5 text-[13px] transition-colors text-left",
                              isGroupActive
                                ? "text-text-primary font-medium bg-bg-elevated/60"
                                : "text-text-secondary hover:text-text-primary hover:bg-bg-elevated/60"
                            )}
                          >
                            <PageIcon className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                            <span className="flex-1 truncate">{pageTitle}</span>
                            <ChevronRight
                              className={cn(
                                "h-3.5 w-3.5 shrink-0 transition-transform text-text-muted",
                                isGroupOpen ? "rotate-90" : "rotate-0"
                              )}
                              aria-hidden="true"
                            />
                          </button>
                          {isGroupOpen && (
                            <ul className="border-l border-border pl-2.5 space-y-0.5 ml-4 my-0.5">
                              {page.children.map((child) => {
                                const childId = child.id || child.href || child.route || child.label || "";
                                const childHref = child.href || (child.route ? `/admin/${child.route}` : "/admin");
                                const childTitle = child.title || child.label || "";
                                const isChildActive =
                                  pathname === childHref || pathname.startsWith(childHref + "/");
                                const countKey = child.label || childTitle;
                                const liveCount = countKey ? overview?.counts?.[countKey] : undefined;
                                const hasLive = liveCount !== undefined && liveCount !== null;
                                return (
                                  <li key={childId}>
                                    <Link
                                      href={childHref}
                                      aria-current={isChildActive ? "page" : undefined}
                                      onClick={onNavigate}
                                      className={cn(
                                        "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs transition-colors",
                                        isChildActive
                                          ? "bg-action-primary/10 text-action-primary font-medium"
                                          : "text-text-muted hover:text-text-primary hover:bg-bg-elevated/60"
                                      )}
                                    >
                                      <span className="flex-1 truncate">{childTitle}</span>
                                      {hasLive && (
                                        <span
                                          className={cn(
                                            "ml-auto inline-flex items-center justify-center rounded-full bg-bg-elevated text-[11px] font-semibold tabular-nums min-w-4 h-4 px-1.5",
                                            isChildActive
                                              ? "text-action-primary"
                                              : "text-text-muted"
                                          )}
                                          title={`${childTitle}: ${liveCount} live`}
                                        >
                                          {liveCount}
                                        </span>
                                      )}
                                    </Link>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </li>
                      );
                    }

                    const isActive = page.exact
                      ? pathname === pageHref
                      : pathname === pageHref || pathname.startsWith(pageHref + "/");
                    const countKey = page.label || pageTitle;
                    const liveCount = countKey ? overview?.counts?.[countKey] : undefined;
                    const hasLive =
                      liveCount !== undefined && liveCount !== null;
                    return (
                      <li key={pageId}>
                        <Link
                          href={pageHref}
                          aria-current={isActive ? "page" : undefined}
                          onClick={onNavigate}
                          className={cn(
                            "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors",
                            isActive
                              ? "bg-action-primary/10 text-action-primary font-medium"
                              : "text-text-secondary hover:text-text-primary hover:bg-bg-elevated/60"
                          )}
                        >
                          <PageIcon className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                          <span className="flex-1 truncate">{pageTitle}</span>
                          {hasLive && (
                            <span
                              className={cn(
                                "ml-auto inline-flex items-center justify-center rounded-full bg-bg-elevated text-[11px] font-semibold tabular-nums min-w-[18px] h-[18px] px-1.5",
                                isActive
                                  ? "text-action-primary"
                                  : "text-text-muted"
                              )}
                              title={`${pageTitle}: ${liveCount} live`}
                            >
                              {liveCount}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}

        {/* Personal footer routes (manifest `personal`) */}
        {!isCollapsed && personalRoutes.length > 0 && (
          <div className="border-t border-border mt-2 pt-2 px-1">
            {personalRoutes.map((p) => {
              const pId = p.id || p.href || p.route || p.label || "";
              const pTitle = p.title || p.label || "";
              const pHref = p.href || (p.route ? `/admin/${p.route}` : "/admin");

              if (p.children && p.children.length > 0) {
                const isGroupOpen = groupOpen[pId] ?? false;
                const isGroupActive =
                  pathname === pHref ||
                  pathname.startsWith(pHref + "/") ||
                  p.children.some((c) => {
                    const cUrl = c.href || (c.route ? `/admin/${c.route}` : "/admin");
                    return pathname === cUrl || pathname.startsWith(cUrl + "/");
                  });

                return (
                  <div key={pId} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => toggleGroup(pId)}
                      aria-expanded={isGroupOpen}
                      className={cn(
                        "flex items-center gap-1.5 w-full rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors text-left",
                        isGroupActive
                          ? "text-text-primary bg-bg-elevated/60"
                          : "text-text-secondary hover:text-text-primary hover:bg-bg-elevated/60"
                      )}
                    >
                      <span className="flex-1 truncate">{pTitle}</span>
                      <ChevronRight
                        className={cn(
                          "h-3.5 w-3.5 shrink-0 transition-transform text-text-muted",
                          isGroupOpen ? "rotate-90" : "rotate-0"
                        )}
                        aria-hidden="true"
                      />
                    </button>
                    {isGroupOpen && (
                      <ul className="border-l border-border pl-2.5 space-y-0.5 ml-3 my-0.5">
                        {p.children.map((child) => {
                          const childId = child.id || child.href || child.route || child.label || "";
                          const childHref = child.href || (child.route ? `/admin/${child.route}` : "/admin");
                          const childTitle = child.title || child.label || "";
                          const isChildActive =
                            pathname === childHref || pathname.startsWith(childHref + "/");
                          return (
                            <li key={childId}>
                              <Link
                                href={childHref}
                                aria-current={isChildActive ? "page" : undefined}
                                onClick={onNavigate}
                                className={cn(
                                  "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs transition-colors",
                                  isChildActive
                                    ? "bg-action-primary/10 text-action-primary font-medium"
                                    : "text-text-muted hover:text-text-primary hover:bg-bg-elevated/60"
                                )}
                              >
                                <span className="flex-1 truncate">{childTitle}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              }

              const isActive =
                pathname === pHref || pathname.startsWith(pHref + "/");
              return (
                <Link
                  key={p.href}
                  href={pHref}
                  aria-current={isActive ? "page" : undefined}
                  onClick={onNavigate}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors",
                    isActive
                      ? "bg-action-primary/10 text-action-primary font-medium"
                      : "text-text-secondary hover:text-text-primary hover:bg-bg-elevated/60"
                  )}
                >
                  <span className="flex-1 truncate">{pTitle}</span>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 opacity-60"
                    aria-hidden="true"
                  />
                </Link>
              );
            })}
          </div>
        )}
      </nav>

      {/* Account footer: profile button + appearance + sign out */}
      <div className="border-t border-border shrink-0 p-2.5 space-y-1.5">
        <ProfileMenuButton consoleRoot="/admin" compact={isCollapsed} />
        {!isCollapsed && (
          <RoleLogoutButton variant="compact" className="w-full justify-center" />
        )}
      </div>
    </aside>
  );
}
