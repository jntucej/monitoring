"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useCallback } from "react";
import { ChevronDown, ChevronRight, LogOut } from "lucide-react";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { cn } from "@/lib/utils";
import type { NavGroup, NavLink, NavEntry, NavContext, NavChild, RoleManifest } from "./types";

function isActive(pathname: string | null, href: string, rootHref: string) {
  if (!pathname) return false;
  if (href === rootHref) return pathname === rootHref;
  return pathname === href || pathname.startsWith(href + "/");
}

function groupActive(pathname: string | null, group: NavGroup, rootHref: string) {
  return group.children.some((c) => isActive(pathname, c.href, rootHref));
}

/** P1: filter a nav entry by its `when(ctx)` predicate. Omit → always keep. */
function entryVisible(entry: NavEntry, ctx?: NavContext): boolean {
  if (!entry.when || !ctx) return true;
  try {
    return entry.when(ctx);
  } catch {
    return true; // fail-open for nav (cosmetic)
  }
}

/** P1: filter a group child by its `when(ctx)` predicate. Omit → always keep. */
function childVisible(child: NavChild, ctx?: NavContext): boolean {
  if (!child.when || !ctx) return true;
  try {
    return child.when(ctx);
  } catch {
    return true; // fail-open for nav (cosmetic)
  }
}

export function RoleSidebar({
  manifest,
  onNavigate,
}: {
  manifest: RoleManifest;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // clear cookies locally as a fallback
    }
    localStorage.removeItem("access_token");
    localStorage.removeItem("session-token");
    router.push("/login");
  }, [router, loggingOut]);
  // P1: the live context the `when(ctx)` predicates evaluate against.
  const navCtx = manifest.navContext;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(manifest.storageKey);
      if (raw) setExpanded(JSON.parse(raw));
    } catch {
      /* storage blocked — start collapsed */
    }
  }, [manifest.storageKey]);

  useEffect(() => {
    const active = manifest.nav.find(
      (e): e is NavGroup =>
        e.kind === "group" && groupActive(pathname, e, manifest.rootHref)
    );
    if (!active) return;
    setExpanded((prev) => {
      if (prev[active.id]) return prev;
      const next = { ...prev, [active.id]: true };
      try {
        localStorage.setItem(manifest.storageKey, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, [pathname, manifest]);

  const toggle = useCallback(
    (id: string) => {
      setExpanded((prev) => {
        const next = { ...prev, [id]: !prev[id] };
        try {
          localStorage.setItem(manifest.storageKey, JSON.stringify(next));
        } catch {
          /* ignore */
        }
        return next;
      });
    },
    [manifest.storageKey]
  );

  const close = useCallback(() => onNavigate?.(), [onNavigate]);
  const Footer = manifest.footer;

  return (
    <div className="flex h-full w-full flex-col bg-bg-surface">
      <header className="surface-card shrink-0 px-4 py-3 flex items-center gap-3">
        <BrandLogo variant="mark" size="sm" motion="reactive" className="shrink-0" />
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-text-muted truncate">
            {manifest.brand.short}
          </p>
          <p className="text-sm font-semibold text-text-primary truncate">
            {manifest.brand.long}
          </p>
        </div>
      </header>

      <nav
        className="flex-1 overflow-y-auto p-2"
        aria-label={`${manifest.role} navigation`}
      >
        {manifest.nav
          .filter((entry) => entryVisible(entry, navCtx))
          .map((entry) =>
            entry.kind === "link" ? (
              <LinkRow
                key={entry.href}
                entry={entry}
                active={isActive(pathname, entry.href, manifest.rootHref)}
                onNavigate={close}
              />
            ) : (
              <GroupRow
                key={entry.id}
                group={entry}
                ctx={navCtx}
                expanded={!!expanded[entry.id]}
                active={groupActive(pathname, entry, manifest.rootHref)}
                pathname={pathname}
                rootHref={manifest.rootHref}
                onToggle={() => toggle(entry.id)}
                onNavigate={close}
              />
            )
          )}
      </nav>

      <footer className="surface-card shrink-0 p-2 space-y-1">
        {Footer && <Footer />}
        {manifest.hasProfile !== false && (
          <Link
            href={`${manifest.rootHref}/profile`}
            onClick={close}
            className="surface-card flex items-center gap-2 px-3 py-1.5 text-xs text-text-muted hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            Account settings
          </Link>
        )}
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="surface-card flex w-full items-center gap-2 px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
        >
          <LogOut className="size-3.5" />
          {loggingOut ? "Signing out…" : "Sign out"}
        </button>
      </footer>
    </div>
  );
}

function LinkRow({
  entry,
  active,
  onNavigate,
}: {
  entry: NavLink;
  active: boolean;
  onNavigate?: () => void;
}) {
  const Icon = entry.icon;
  return (
    <Link
      href={entry.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
        active
          ? "bg-action-primary/10 font-medium text-action-primary"
          : "text-text-secondary hover:bg-bg-elevated"
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="flex-1">{entry.label}</span>
    </Link>
  );
}

function GroupRow({
  group,
  ctx,
  expanded,
  active,
  pathname,
  rootHref,
  onToggle,
  onNavigate,
}: {
  group: NavGroup;
  ctx?: NavContext;
  expanded: boolean;
  active: boolean;
  pathname: string | null;
  rootHref: string;
  onToggle: () => void;
  onNavigate?: () => void;
}) {
  const Icon = group.icon;
  const Chevron = expanded ? ChevronDown : ChevronRight;
  // P1: filter children by their `when(ctx)` predicate.
  const visibleChildren = (ctx ? group.children.filter((c) => childVisible(c, ctx)) : group.children);

  return (
    <div className="mb-0.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className={cn(
          "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
          active
            ? "text-action-primary"
            : "text-text-secondary hover:bg-bg-elevated"
        )}
      >
        <Icon className="size-4 shrink-0" aria-hidden />
        <span className="flex-1 text-left">{group.label}</span>
        <Chevron aria-hidden className={cn("size-3.5 shrink-0 text-text-muted transition-transform duration-200", expanded && "rotate-90")} />
      </button>

      {expanded && (
        <ul className="mt-0.5 space-y-0.5 pl-7">
          {visibleChildren.map((child) => {
            const childActive = isActive(pathname, child.href, rootHref);
            return (
              <li key={child.href}>
                <Link
                  href={child.href}
                  onClick={onNavigate}
                  aria-current={childActive ? "page" : undefined}
                  className={cn(
                    "block rounded-md px-3 py-1.5 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                    childActive
                      ? "bg-action-primary/10 font-medium text-action-primary"
                      : "text-text-muted hover:bg-bg-elevated hover:text-text-secondary"
                  )}
                >
                  {child.label}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
