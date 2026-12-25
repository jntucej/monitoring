// src/app/api/intelligence/command-center/route.ts
// GET /api/intelligence/command-center
// Sysadmin command center: incidents, role-wise analytics, response/notification policies.
// All GET (read-only); mutations to policies go through explicit endpoints.
//
// Protected: sysadmin + admin roles only. Read-only against existing tables.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { z } from "zod";
import {
  listIncidents,
  type Incident,
} from "@/lib/intelligence/incidents/lifecycle";
import { getRoleAnalytics, type AnalyticsRole } from "@/lib/intelligence/analytics/role-wise";
import {
  listResponsePolicies,
  getResponsePolicy,
  setResponsePolicyEnabled,
  type ResponsePolicy,
} from "@/lib/intelligence/response/policies";
import {
  listNotificationPolicies,
  getNotificationPolicy,
  setNotificationPolicyEnabled,
  type NotificationPolicy,
} from "@/lib/intelligence/response/notifications";

const QuerySchema = z.object({
  limit: z.coerce.number().min(1).max(200).default(50),
  offset: z.coerce.number().min(0).default(0),
  severity: z.enum(["S1", "S2", "S3", "S4"]).optional(),
  state: z
    .enum([
      "OPEN",
      "ACKNOWLEDGED",
      "INVESTIGATING",
      "CONTAINMENT",
      "VERIFYING",
      "RESOLVED",
      "FALSE_POSITIVE",
      "DUPLICATE",
      "SUPPRESSED",
      "REOPENED",
    ])
    .optional(),
  category: z.string().optional(),
  window_minutes: z.coerce.number().min(5).max(10080).default(60),
  roles: z.string().optional(), // comma-separated role allowlist
});

export const GET = withApiChain(
  async (req: NextRequest) => {
    const parsed = QuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
    if (!parsed.success) {
      return fail("VALIDATION", "Invalid query parameters", 400);
    }
    const q = parsed.data;

    // Incidents (from public.alerts, read-only).
    const incidents = await listIncidents({
      limit: q.limit,
      offset: q.offset,
      severity: q.severity,
      state: q.state,
      category: q.category,
    });

    // Role-wise analytics (read-only).
    const roles = q.roles
      ? (q.roles.split(",").filter(
          (r): r is AnalyticsRole =>
            ["student", "faculty", "admin", "sysadmin", "principal", "other"].includes(r),
        ) as AnalyticsRole[])
      : undefined;
    const analytics = await getRoleAnalytics({
      window_minutes: q.window_minutes,
      roles,
    });

    // Response + notification policies (in-memory, read-only here).
    const responsePolicies = listResponsePolicies();
    const notificationPolicies = listNotificationPolicies();

    return ok({
      incidents,
      analytics,
      response_policies: responsePolicies,
      notification_policies: notificationPolicies,
      window_minutes: q.window_minutes,
      generated_at: new Date().toISOString(),
    });
  },
  {
    route: "/api/intelligence/command-center",
    auth: "user",
    requiredRole: ["admin", "sysadmin"],
    rateLimit: {
      keyPrefix: "cmd_center",
      maxRequests: 60,
      windowMs: 60_000,
    },
  },
);

// POST to toggle a response policy (destructive gating handled in policies.ts).
export const POST = withApiChain(
  async (req: NextRequest) => {
    const body = await req.json().catch(() => null);
    const policyId =
      body && typeof body === "object" && "policy_id" in body
        ? String((body as { policy_id?: unknown }).policy_id)
        : null;
    const enabled =
      body && typeof body === "object" && "enabled" in body
        ? Boolean((body as { enabled?: unknown }).enabled)
        : null;

    if (!policyId || enabled === null) {
      return fail("VALIDATION", "policy_id and enabled are required", 400);
    }

    const isResponse = getResponsePolicy(policyId);
    const isNotification = getNotificationPolicy(policyId);
    if (!isResponse && !isNotification) {
      return fail("NOT_FOUND", "Policy not found", 404);
    }

    if (isResponse) {
      setResponsePolicyEnabled(policyId, enabled);
    }
    if (isNotification) {
      setNotificationPolicyEnabled(policyId, enabled);
    }

    return ok({
      policy_id: policyId,
      enabled,
      updated_at: new Date().toISOString(),
    });
  },
  {
    route: "/api/intelligence/command-center",
    auth: "user",
    requiredRole: ["sysadmin"], // only sysadmin can toggle policies
    csrf: true,
    rateLimit: {
      keyPrefix: "cmd_center_policy",
      maxRequests: 30,
      windowMs: 60_000,
    },
  },
);
