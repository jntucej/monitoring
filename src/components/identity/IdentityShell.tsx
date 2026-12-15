"use client";

/**
 * IdentityShell — the responsive admin shell for /identity.
 * Persistent sidebar on desktop, collapsible, mobile drawer, breadcrumbs.
 * Uses existing design tokens (no new framework).
 *
 * The sidebar is permission-filtered, not role-filtered: every entry names the
 * IAM capability it needs, and the same grant table the API enforces
 * (`src/lib/identity/iam-policy.ts`) decides what appears. An admin therefore
 * sees the directory, provisioning, imports, sessions and audit surfaces, while
 * role authoring, providers, SSO and settings are absent rather than merely
 * disabled. Hiding a link is presentation only — the API rejects a direct call
 * if the capability is missing.
 */

import { useState, ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, Users, UserPlus, Upload, Shield, KeyRound,
  MonitorSmartphone, FileText, Settings, Menu, X, ChevronRight,
  ArrowLeft, Link2, FlaskConical,
  Fingerprint, Cloud, Network, RotateCw, Link as LinkIcon, GitBranch,
  LifeBuoy, Activity, History, UserCheck, ShieldAlert, ArrowRightLeft,
} from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { hasIamPermission, type IamPermission } from "@/lib/identity/iam-policy";

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  permission: IamPermission;
  /** Alternate label on the restricted (admin) surface. */
  adminLabel?: string;
}

const NAV: Array<{ group: string; items: NavItem[] }> = [
  {
    group: "Overview",
    items: [
      {
        label: "Identity Overview",
        adminLabel: "Overview",
        href: "/identity/overview",
        icon: LayoutDashboard,
        permission: "view_users",
      },
    ],
  },
  {
    group: "People",
    items: [
      {
        label: "Users",
        adminLabel: "User Directory",
        href: "/identity/users",
        icon: Users,
        permission: "view_users",
      },
      {
        label: "Provisioning",
        adminLabel: "User Provisioning",
        href: "/identity/provisioning",
        icon: UserPlus,
        permission: "provision_users",
      },
      {
        label: "Import & Sync",
        adminLabel: "Import History",
        href: "/identity/imports",
        icon: Upload,
        permission: "manage_imports",
      },
    ],
  },
  {
    group: "Access",
    items: [
      { label: "Roles & Permissions", href: "/identity/roles", icon: Shield, permission: "manage_roles" },
      { label: "Providers", href: "/identity/providers", icon: KeyRound, permission: "view_providers" },
      { label: "Google SSO", href: "/identity/providers/google", icon: Fingerprint, permission: "view_providers" },
      { label: "Google Setup Wizard", href: "/identity/providers/google/setup", icon: GitBranch, permission: "manage_sso" },
      { label: "Keycloak", href: "/identity/keycloak", icon: Cloud, permission: "manage_sso" },
      { label: "OIDC Discovery", href: "/identity/oidc", icon: Network, permission: "view_providers" },
      { label: "Redirect URIs", href: "/identity/redirects", icon: LinkIcon, permission: "manage_sso" },
      { label: "SSO Configuration", href: "/identity/sso", icon: Link2, permission: "manage_sso" },
      { label: "Authentication", href: "/identity/authentication", icon: Fingerprint, permission: "manage_sso" },
    ],
  },
  {
    group: "Security",
    items: [
      {
        label: "Sessions & Devices",
        href: "/identity/sessions",
        icon: MonitorSmartphone,
        permission: "view_sessions",
      },
      {
        label: "Audit & Security",
        adminLabel: "Audit History",
        href: "/identity/audit",
        icon: FileText,
        permission: "view_audit",
      },
      {
        label: "Mock Scenarios",
        adminLabel: "Diagnostics",
        href: "/identity/scenarios",
        icon: FlaskConical,
        permission: "view_users",
      },
    ],
  },
  {
    group: "Lifecycle",
    items: [
      { label: "Identity Links", href: "/identity/identity-links", icon: LinkIcon, permission: "view_users" },
      { label: "Conflicts", href: "/identity/conflicts", icon: ShieldAlert, permission: "manage_sso" },
      { label: "Access Requests", href: "/identity/access-requests", icon: UserCheck, permission: "manage_roles" },
      { label: "Onboarding", href: "/identity/onboarding", icon: UserPlus, permission: "provision_users" },
      { label: "Policies", href: "/identity/policies", icon: Shield, permission: "manage_roles" },
    ],
  },
  {
    group: "Operations",
    items: [
      { label: "Diagnostics", href: "/identity/diagnostics", icon: Activity, permission: "view_sessions" },
      { label: "Recovery", href: "/identity/recovery", icon: LifeBuoy, permission: "view_audit" },
      { label: "Configuration History", href: "/identity/configuration-history", icon: History, permission: "view_audit" },
    ],
  },
  {
    group: "System",
    items: [{ label: "Settings", href: "/identity/settings", icon: Settings, permission: "manage_settings" }],
  },
];

export function IdentityShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const role = useAuthStore((s) => s.role);

  const isActive = (href: string) =>
    href === "/identity" ? pathname === "/identity" : pathname.startsWith(href);

  return (
    <div className="flex min-h-screen bg-bg-base text-text-primary">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-64 flex-col border-r border-border bg-bg-surface">
        <SidebarContent pathname={pathname} isActive={isActive} role={role} />
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 bg-black/40"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute left-0 top-0 h-full w-64 bg-bg-surface border-r border-border">
            <button
              type="button"
              className="absolute right-3 top-3 p-1.5 text-text-muted hover:text-text-primary"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
            >
              <X className="w-4 h-4" />
            </button>
            <SidebarContent pathname={pathname} isActive={isActive} role={role} />
          </aside>
        </div>
      )}

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-bg-base/90 px-4 py-3 backdrop-blur">
          <button
            type="button"
            className="lg:hidden p-1.5 text-text-muted hover:text-text-primary"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <IdentityBreadcrumbs pathname={pathname} />
        </header>
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}

function SidebarContent({
  pathname,
  isActive,
  role,
}: {
  pathname: string;
  isActive: (href: string) => boolean;
  role: string | null | undefined;
}) {
  const sections = NAV.map((section) => ({
    ...section,
    items: section.items.filter((item) => hasIamPermission(role, item.permission)),
  })).filter((section) => section.items.length > 0);

  const restricted = role === "admin";

  return (
    <nav className="flex-1 overflow-y-auto p-3">
      <Link
        href={restricted ? "/admin/overview" : "/sysadmin"}
        className="mb-3 flex items-center gap-2 rounded-lg border border-border px-2.5 py-2 text-xs text-text-muted hover:bg-bg-elevated hover:text-text-primary"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Gate Monitor
      </Link>
      <div className="px-2 py-2 mb-2">
        <div className="text-sm font-semibold">College IAM</div>
        <div className="text-[11px] text-text-muted">
          {restricted ? "Identity & Access (restricted)" : "Identity & Access"}
        </div>
      </div>
      {sections.map((section) => (
        <div key={section.group} className="mb-4">
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
            {section.group}
          </div>
          {section.items.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                  active
                    ? "bg-action-primary/12 text-action-primary font-medium"
                    : "text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {restricted && item.adminLabel ? item.adminLabel : item.label}
                </span>
              </Link>
            );
          })}
        </div>
      ))}
      <div className="px-2 py-2 mt-4 border-t border-border text-[11px] text-text-muted">
        AUTH_MODE = <code className="font-mono text-action-primary">mock</code>
      </div>
    </nav>
  );
}

export function IdentityBreadcrumbs({ pathname }: { pathname: string }) {
  const segments = pathname.split("/").filter(Boolean).slice(1); // drop "identity"
  // A trailing record id (usr-…, role-…) is not a readable label on its own,
  // so detail routes read "Users › Detail" instead of "Usr Stu 001".
  const isRecordId = (s: string) => /^(usr|role|imp|ext|sess|evt|prov)-/.test(s);
  const ACRONYMS: Record<string, string> = { sso: "SSO", iam: "IAM", oidc: "OIDC" };
  const labelFor = (s: string) =>
    isRecordId(s)
      ? "Detail"
      : ACRONYMS[s] ?? s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const crumbs = segments.map((segment, i) => ({
    href: "/identity/" + segments.slice(0, i + 1).join("/"),
    label: labelFor(segment),
    current: i === segments.length - 1,
  }));

  return (
    <div className="flex items-center gap-1.5 text-sm min-w-0">
      <Link href="/identity" className="text-text-secondary hover:text-text-primary">
        Identity
      </Link>
      {crumbs.map((crumb) => (
        <span key={crumb.href} className="flex items-center gap-1.5 min-w-0">
          <ChevronRight className="w-3.5 h-3.5 shrink-0 text-text-muted" />
          {crumb.current ? (
            <span className="font-medium truncate">{crumb.label}</span>
          ) : (
            <Link href={crumb.href} className="text-text-secondary hover:text-text-primary">
              {crumb.label}
            </Link>
          )}
        </span>
      ))}
      {crumbs.length === 0 && (
        <span className="flex items-center gap-1.5">
          <ChevronRight className="w-3.5 h-3.5 text-text-muted" />
          <span className="font-medium">Overview</span>
        </span>
      )}
    </div>
  );
}
