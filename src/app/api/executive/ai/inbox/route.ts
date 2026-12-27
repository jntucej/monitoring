// /api/executive/ai/inbox
//
// Shared "action inbox" surface for the two leadership roles. One route,
// role-resolved server-side: the Principal gets the principal queue, the
// Vice Principal gets the VP queue — each task set derived from the SAME
// agent capability profile the floating agent uses, so the inbox and the
// agent never drift apart. A task appearing here does NOT authorize
// execution; it carries the endpoint a confirmed, authorized action would
// use (the caller's own authenticated call against that guarded route).
//
// Guards: auth:user + requiredRole (the 4 executive/operator roles). Every
// item is read-only retrieval; there is no write path in this route.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { executeAgentTool } from "@/lib/agent/toolGateway";
import type { AuthContext } from "@/lib/authContext";

interface InboxItem {
  id: string;
  kind: "approval" | "escalation" | "emergency" | "sla" | "deadline" | "governance";
  title: string;
  detail: string;
  priority: "high" | "medium" | "low";
  source: string;
  slaDeadline: string | null;
  actionEndpoint: string | null;
  missionKey: string;
}

function isHigh(r: { slaDeadline?: string | null; status?: string; workflowType?: string }): "high" | "medium" | "low" {
  const status = r.status ?? "";
  const workflow = r.workflowType ?? "";
  if (status === "ESCALATED" || workflow === "exam" || workflow === "emergency") return "high";
  if (r.slaDeadline && new Date(r.slaDeadline).getTime() < Date.now()) return "high";
  return "medium";
}

function principalInbox(auth: AuthContext): Promise<InboxItem[]> {
  return (async () => {
    const items: InboxItem[] = [];

    const approvals = await executeAgentTool(auth, "get_principal_pending_approvals", { limit: 20 });
    // AgentToolResult.data is the tool's RO envelope: { ok, data: {...}, source }.
    const ap = (approvals.data as { ok?: boolean; data?: { count?: number; items?: Array<{ ticket: string; workflowType: string; subject: string; slaDeadline: string | null; status: string; decideEndpoint: string }> } }).data;
    if (approvals.ok && ap?.items) {
      for (const it of ap.items) {
        items.push({
          id: it.ticket,
          kind: "approval",
          title: it.subject ? `${it.subject}` : `${it.ticket} · ${it.workflowType}`,
          detail: `${it.ticket} (${it.workflowType})`,
          priority: isHigh({ slaDeadline: it.slaDeadline, status: it.status, workflowType: it.workflowType }),
          source: "/api/permissions (principal stage)",
          slaDeadline: it.slaDeadline,
          actionEndpoint: it.decideEndpoint,
          missionKey: `approval:${it.ticket}`,
        });
      }
    }

    const escalations = await executeAgentTool(auth, "get_principal_escalations");
    const es = escalations.data as { ok?: boolean; data?: { open?: number; flags?: Array<{ flagRef: string; note: string; ticket: string | undefined; status: string; respondEndpoint: string }> } };
    if (escalations.ok && es?.data?.flags) {
      for (const f of es.data.flags.filter((x) => x.status === "OPEN")) {
        items.push({
          id: f.flagRef,
          kind: "escalation",
          title: `VP escalation: ${f.note.slice(0, 80)}`,
          detail: f.ticket ? `Refs ticket ${f.ticket}` : "Standalone flag",
          priority: "high",
          source: "vp_flags bridge",
          slaDeadline: null,
          actionEndpoint: f.respondEndpoint,
          missionKey: `escalation:${f.flagRef}`,
        });
      }
    }

    const emergency = await executeAgentTool(auth, "get_principal_emergency_status");
    const em = emergency.data as { ok?: boolean; data: { activeLockdowns: Array<{ scope_type: string; public_message: string | null }>; unresolvedAlerts: Array<{ severity: string; title: string }>; slaBreachesOpen: number } };
    if (emergency.ok) {
      for (const ld of em.data.activeLockdowns) {
        items.push({
          id: `lockdown:${ld.scope_type}`,
          kind: "emergency",
          title: `ACTIVE ${ld.scope_type} lockdown${ld.public_message ? `: ${ld.public_message}` : ""}`,
          detail: "Lift requires step-up + DELETE /api/admin/lockdown",
          priority: "high",
          source: "lockdown_broadcasts",
          slaDeadline: null,
          actionEndpoint: "/api/admin/lockdown (DELETE)",
          missionKey: `lockdown:${ld.scope_type}`,
        });
      }
      for (const a of em.data.unresolvedAlerts.filter((x) => x.severity === "critical")) {
        items.push({
          id: `alert:${a.title}`,
          kind: "emergency",
          title: `CRITICAL alert: ${a.title}`,
          detail: "Unresolved security alert",
          priority: "high",
          source: "alerts",
          slaDeadline: null,
          actionEndpoint: null,
          missionKey: `alert:${a.title}`,
        });
      }
      if (em.data.slaBreachesOpen > 0) {
        items.push({
          id: "sla-breach",
          kind: "sla",
          title: `${em.data.slaBreachesOpen} open SLA deadline watch(es) past due`,
          detail: "Review breached SLA watches",
          priority: "high",
          source: "deadline_watches",
          slaDeadline: null,
          actionEndpoint: null,
          missionKey: "sla-breach",
        });
      }
    }

    return items;
  })();
}

function vpInbox(auth: AuthContext): Promise<InboxItem[]> {
  return (async () => {
    const items: InboxItem[] = [];

    const approvals = await executeAgentTool(auth, "get_vp_pending_approvals", { limit: 20 });
    const ap = (approvals.data as { ok?: boolean; data?: { count?: number; items?: Array<{ ticket: string; workflowType: string; subject: string; slaDeadline: string | null; status: string; decideVia: string }> } }).data;
    if (approvals.ok && ap?.items) {
      for (const it of ap.items) {
        items.push({
          id: it.ticket,
          kind: "approval",
          title: it.subject ? `${it.subject}` : `${it.ticket} · ${it.workflowType}`,
          detail: `${it.ticket} (${it.workflowType})`,
          priority: isHigh({ slaDeadline: it.slaDeadline, status: it.status, workflowType: it.workflowType }),
          source: "/api/permissions (vice_principal stage)",
          slaDeadline: it.slaDeadline,
          actionEndpoint: "/api/permissions/bulk",
          missionKey: `vp-approval:${it.ticket}`,
        });
      }
    }

    const bridge = await executeAgentTool(auth, "get_vp_bridge");
    const br = (bridge.data as { ok?: boolean; data?: { unresolved: number; vpToPrincipal: Array<{ flagRef: string; note: string; status: string; raisedAt: string }> } }).data;
    if (bridge.ok && br && br.unresolved > 0) {
      for (const f of br.vpToPrincipal.filter((x) => x.status === "OPEN")) {
        items.push({
          id: f.flagRef,
          kind: "escalation",
          title: `Pending escalation to Principal: ${f.note.slice(0, 80)}`,
          detail: "Awaiting Principal response",
          priority: "high",
          source: "vp_flags bridge",
          slaDeadline: null,
          actionEndpoint: "/api/vp/bridge (GET status)",
          missionKey: `vp-escalation:${f.flagRef}`,
        });
      }
    }

    const exam = await executeAgentTool(auth, "get_vp_exam_access", { pending_only: true });
    const ex = (exam.data as { ok?: boolean; data?: { exceptions?: Array<{ ticket: string; candidate: string; status: string; stage: string; decideEndpoint: string }> } }).data;
    if (exam.ok && ex?.exceptions) {
      for (const e of ex.exceptions) {
        items.push({
          id: e.ticket,
          kind: "approval",
          title: `Exam-access exception ${e.ticket}${e.candidate ? ` — ${e.candidate}` : ""}`,
          detail: `Stage ${e.stage} · ${e.status}`,
          priority: "medium",
          source: "permission_requests (exam)",
          slaDeadline: null,
          actionEndpoint: e.decideEndpoint,
          missionKey: `vp-exam-access:${e.ticket}`,
        });
      }
    }

    const classIssues = await executeAgentTool(auth, "get_vp_class_issues");
    const ci = (classIssues.data as { ok?: boolean; data?: { open?: number; items?: Array<{ ref: string; topic: string; class: string; resolveEndpoint: string }> } }).data;
    if (classIssues.ok && ci?.items) {
      for (const c of ci.items) {
        items.push({
          id: c.ref,
          kind: "governance",
          title: `Class issue: ${c.topic}`,
          detail: c.class,
          priority: "medium",
          source: "class_level_issues",
          slaDeadline: null,
          actionEndpoint: c.resolveEndpoint,
          missionKey: `vp-class-issue:${c.ref}`,
        });
      }
    }

    return items;
  })();
}

async function handleGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  const role = auth.role;
  if (role === "vice_principal") {
    const items = await vpInbox(auth);
    return ok({ role, items, count: items.length });
  }
  // principal (and admin/sysadmin operator surface) get the principal queue.
  const items = await principalInbox(auth);
  return ok({ role: role === "principal" ? "principal" : "operator", items, count: items.length });
}

export const GET = withApiChain(handleGet, {
  route: "/api/executive/ai/inbox",
  auth: "user",
  // Fail-closed to the executive/operator roles only — the agent's own
  // family gates (canInvokeAgentTool) are the second, independent check.
  requiredRole: ["principal", "vice_principal", "admin", "sysadmin"],
});
