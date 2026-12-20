"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Inbox,
  ArrowUpRight,
  FilePlus2,
  Ticket,
  ScanLine,
  LayoutDashboard,
  ClipboardList,
  Clock,
} from "lucide-react";
import { useAuthStore, useHasHydrated } from "@/stores/authStore";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";

/**
 * QuickActions — a compact set of role-aware quick-action buttons.
 *
 * Reads the user's role from useAuthStore and shows 3-6 contextually
 * useful actions that route to the correct sub-pages. No admin/approver
 * power is granted to non-approvers: approver-only actions render only
 * when the signed-in user actually holds an approver or admin role.
 */

interface QuickAction {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  href: string;
}

const APPROVER_ROLES = new Set([
  "caretaker",
  "deputy_warden",
  "hostel_manager",
  "faculty",
  "hod",
  "oie",
  "vice_principal",
  "principal",
  "exam_branch",
  "exam_superintendent",
  "admin",
  "sysadmin",
]);

/** Canonical home + approvals inbox per approver role. */
const APPROVER_HOMES: Record<string, { home: string; inbox: string; escalated?: string }> = {
  principal: { home: "/principal", inbox: "/principal/approvals", escalated: "/principal/approvals?status=ESCALATED" },
  admin: { home: "/admin", inbox: "/admin/permission-policies", escalated: "/admin/permission-policies" },
  sysadmin: { home: "/sysadmin", inbox: "/sysadmin", escalated: "/sysadmin?tab=approvals" },
  faculty: { home: "/faculty", inbox: "/faculty" },
  hod: { home: "/hod", inbox: "/hod/approvals/pending", escalated: "/hod/approvals/escalated" },
  vice_principal: { home: "/vice-principal", inbox: "/vice-principal/approvals", escalated: "/vice-principal/approvals?status=ESCALATED" },
  oie: { home: "/oie", inbox: "/oie/queue/pending", escalated: "/oie/queue/escalated" },
  exam_branch: { home: "/exam-branch", inbox: "/exam/permissions", escalated: "/exam/permissions?status=ESCALATED" },
  exam_superintendent: { home: "/exam/superintendent", inbox: "/exam/permissions", escalated: "/exam/permissions?status=ESCALATED" },
  caretaker: { home: "/hostel/permissions", inbox: "/hostel/permissions", escalated: "/hostel/permissions?status=ESCALATED" },
  deputy_warden: { home: "/deputy-warden", inbox: "/deputy-warden/delegated-approvals", escalated: "/deputy-warden/delegated-approvals?status=ESCALATED" },
  hostel_manager: { home: "/hostel-manager", inbox: "/hostel-manager/complaints", escalated: "/hostel-manager/complaints" },
};

function actionsForRole(role: string | null, userGateId?: string | null): QuickAction[] {
  if (!role) return [];

  // Approvers (including admin/sysadmin)
  if (APPROVER_ROLES.has(role)) {
    const target = APPROVER_HOMES[role] ?? { home: "/", inbox: "/", escalated: "/" };
    return [
      { label: "Open Approval Inbox", icon: Inbox, href: target.inbox },
      { label: "View Escalated", icon: ArrowUpRight, href: target.escalated ?? target.inbox },
      { label: "New Request", icon: FilePlus2, href: role === "admin" ? "/admin/permission-policies" : target.inbox },
      { label: "All Pending", icon: Ticket, href: target.inbox },
      { label: "Dashboard", icon: LayoutDashboard, href: target.home },
    ];
  }

  // Student
  if (role === "student") {
    return [
      { label: "Request Pass", icon: FilePlus2, href: "/student/permissions/new" },
      { label: "View My Requests", icon: Ticket, href: "/student/permissions" },
      { label: "My Passes", icon: ClipboardList, href: "/student/passes" },
      { label: "Dashboard", icon: LayoutDashboard, href: "/student" },
    ];
  }

  // Parent / Guardian
  if (role === "parent" || role === "guardian") {
    return [
      { label: "Request Pass", icon: FilePlus2, href: "/guardian/request-status" },
      { label: "View My Requests", icon: Ticket, href: "/guardian/request-status" },
      { label: "Child Status", icon: LayoutDashboard, href: "/guardian/child-status" },
      { label: "Dashboard", icon: LayoutDashboard, href: "/guardian" },
    ];
  }

  // Operator: the landing page's hero already shows the primary "Open gate
  // desk" CTA. A second near-identical button in QuickActions was the
  // #2 friction point in the 20-persona run ("duplicate 'Open gate desk'
  // elements lack visual distinction"). So QuickActions points at a
  // distinct, useful destination instead of repeating the desk link.
  if (role === "operator") {
    return [
      { label: "My recent scans", icon: Clock, href: "/operator/transactions" },
      { label: "Look up a person", icon: ScanLine, href: "/operator/lookup" },
    ];
  }

  // Staff
  if (role === "staff") {
    return [
      { label: "My day", icon: LayoutDashboard, href: "/staff/my-day" },
      { label: "Assigned tasks", icon: ClipboardList, href: "/staff/assigned-tasks" },
      { label: "Requests", icon: Ticket, href: "/staff/requests" },
      { label: "Leaves", icon: FilePlus2, href: "/staff/leaves" },
      { label: "Dashboard", icon: LayoutDashboard, href: "/staff" },
    ];
  }

  // Worker
  if (role === "worker") {
    return [
      { label: "Work orders", icon: ClipboardList, href: "/worker/work-orders" },
      { label: "Shifts", icon: Ticket, href: "/worker/shifts" },
      { label: "History", icon: ArrowUpRight, href: "/worker/history" },
      { label: "Dashboard", icon: LayoutDashboard, href: "/worker" },
    ];
  }

  // Admin / Sysadmin fallback (already handled above, but keep a floor)
  return [{ label: "Dashboard", icon: LayoutDashboard, href: "/" }];
}

export interface QuickActionsProps {
  /** Optional embedded view (no wrapper card). Default: wrapped in a card. */
  compact?: boolean;
}

export function QuickActions({ compact = false }: QuickActionsProps) {
  const hasHydrated = useHasHydrated();
  const user = useAuthStore((s) => s.user);
  const role = user?.role ?? null;
  const router = useRouter();

  const actions = useMemo(() => {
    if (!hasHydrated || !role) return [] as QuickAction[];
    return actionsForRole(role, user?.gateId ?? null);
  }, [hasHydrated, role, user?.gateId]);

  const navigate = useCallback(
    (href: string) => {
      router.push(href);
    },
    [router]
  );

  const grid = (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {actions.map((a) => (
        <button
          key={a.label}
          type="button"
          onClick={() => navigate(a.href)}
          className="surface-card group flex min-h-14 items-center gap-3 bg-bg-surface p-3.5 text-left transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring active:scale-[0.99]"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-bg-elevated text-action-primary">
            <a.icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 text-sm font-semibold text-text-primary">
            {a.label}
          </span>
        </button>
      ))}
    </div>
  );

  if (actions.length === 0) {
    return (
      <WidgetBoundary title="Quick Actions">
        <div className="surface-card min-w-0 bg-bg-surface p-4 sm:p-5">
          <p className="text-xs text-text-muted">
            No quick actions available for your role.
          </p>
        </div>
      </WidgetBoundary>
    );
  }

  const card = (
    <div className="surface-card min-w-0 bg-bg-surface p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-2">
        <Inbox className="h-4 w-4 text-action-primary" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-text-primary">Quick Actions</h3>
      </div>
      {grid}
    </div>
  );

  if (compact) {
    return <WidgetBoundary title="Quick Actions">{card}</WidgetBoundary>;
  }
  return <WidgetBoundary title="Quick Actions">{card}</WidgetBoundary>;
}

export default QuickActions;
