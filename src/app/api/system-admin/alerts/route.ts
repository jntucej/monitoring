// src/app/api/system-admin/alerts/route.ts
// System Administrator alert rules and history for the Command Center.
// Reads/writes the real public.alert_rules and public.alerts tables via
// @/lib/alerting. Never fabricates alerts: reports table failures honestly.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import {
  getAlertRules,
  createAlertRule,
  toggleAlertRule,
  deleteAlertRule,
  getAlertHistory,
} from "@/lib/alerting";

async function handle(req: NextRequest) {
  const { searchParams } = new URL(req.url);

  // ── GET: list rules + history ──
  if (req.method === "GET") {
    const includeHistory = searchParams.get("includeHistory") === "1";

    let rules: any[] = [];
    let history: any[] = [];
    let rulesError: string | undefined;
    let historyError: string | undefined;

    try {
      rules = await getAlertRules();
    } catch (err) {
      rulesError = err instanceof Error ? err.message : "Failed to load alert rules";
    }

    if (includeHistory) {
      try {
        history = await getAlertHistory();
      } catch (err) {
        historyError = err instanceof Error ? err.message : "Failed to load alert history";
      }
    }

    return NextResponse.json({
      schema: "system-admin.alerts.v1",
      generatedAt: new Date().toISOString(),
      rules,
      history,
      rulesError,
      historyError,
      source: rulesError ? "unavailable" : "postgres",
    });
  }

  // ── POST: create a new alert rule ──
  if (req.method === "POST") {
    let body: { name?: string; metric?: string; threshold?: number; durationMinutes?: number; severity?: string; channel?: string; webhookUrl?: string; enabled?: boolean };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const { name, metric, threshold, durationMinutes, severity, channel, webhookUrl, enabled } = body;

    if (!name || typeof name !== "string") {
      return NextResponse.json({ error: "name is required" }, { status: 400 });
    }
    if (!metric || typeof metric !== "string") {
      return NextResponse.json({ error: "metric is required" }, { status: 400 });
    }
    if (typeof threshold !== "number" || !Number.isFinite(threshold)) {
      return NextResponse.json({ error: "threshold must be a number" }, { status: 400 });
    }
    if (typeof durationMinutes !== "number" || !Number.isFinite(durationMinutes) || durationMinutes <= 0) {
      return NextResponse.json({ error: "durationMinutes must be a positive number" }, { status: 400 });
    }
    if (!severity || !["critical", "warning", "info"].includes(severity)) {
      return NextResponse.json({ error: "severity must be critical, warning, or info" }, { status: 400 });
    }
    if (!channel || !["opsgenie", "pagerduty", "webhook", "email"].includes(channel)) {
      return NextResponse.json({ error: "channel must be opsgenie, pagerduty, webhook, or email" }, { status: 400 });
    }

    let created: any;
    try {
      created = await createAlertRule({
        name,
        metric,
        threshold,
        durationMinutes,
        severity: severity as any,
        channel: channel as any,
        webhookUrl,
        enabled: enabled ?? true,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to create alert rule" },
        { status: 500 }
      );
    }

    return NextResponse.json({ schema: "system-admin.alerts.v1", rule: created }, { status: 201 });
  }

  // ── PATCH: toggle an alert rule ──
  if (req.method === "PATCH") {
    const id = searchParams.get("id") ?? "";
    const enabledParam = searchParams.get("enabled");
    const enabled = enabledParam === "true";

    if (!id) {
      return NextResponse.json({ error: "rule id is required" }, { status: 400 });
    }

    let updated: any;
    try {
      updated = await toggleAlertRule(id, enabled);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to toggle alert rule" },
        { status: 500 }
      );
    }

    if (!updated) {
      return NextResponse.json({ error: "Alert rule not found" }, { status: 404 });
    }

    return NextResponse.json({ schema: "system-admin.alerts.v1", rule: updated });
  }

  // ── DELETE: remove an alert rule ──
  if (req.method === "DELETE") {
    const id = searchParams.get("id") ?? "";
    if (!id) {
      return NextResponse.json({ error: "rule id is required" }, { status: 400 });
    }

    let removed: any;
    try {
      removed = await deleteAlertRule(id);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to delete alert rule" },
        { status: 500 }
      );
    }

    if (!removed) {
      return NextResponse.json({ error: "Alert rule not found" }, { status: 404 });
    }

    return NextResponse.json({ schema: "system-admin.alerts.v1", rule: removed });
  }

  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}

const wrapped = withAuthorization(async (req: NextRequest) => {
  return handle(req);
}, { requiredRole: ["admin", "sysadmin"] });
export { wrapped as GET, wrapped as POST, wrapped as PATCH, wrapped as DELETE };

// PATCH / DELETE for toggling/deleting rules would be added here when the
// underlying lib methods exist. Kept minimal to avoid fabricating endpoints.
