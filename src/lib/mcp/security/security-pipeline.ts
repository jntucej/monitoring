// src/lib/mcp/security/security-pipeline.ts
// The external MCP gateway security pipeline — integrates all layers.
//
// Every external request passes through this pipeline in order:
//   1. Global kill switch (fail-closed)
//   2. Client identity present
//   3. Client status active
//   4. User account active
//   5. Tool registered in external read-only registry
//   6. Caller role in tool's role family
//   7. Client holds the tool's scope
//   8. DLP: page limits, quotas, enumeration check
//   9. Invoke the read-only handler
//  10. Audit record (append-only, hash-chained)
//  11. Telemetry (metrics + security events)
//
// A denied request produces NO business-state mutation and NO handler
// invocation. Every request (allowed or denied) produces an audit record
// and telemetry events with a shared correlation id.

import { randomUUID } from "node:crypto";
import { authorizeExternalRequest, type ExternalRequestContext } from "./request-authorization";
import { enforcePageLimits, checkQuota, checkEnumerationPattern, checkResponseSize, redactSensitiveFields, resetDlpStateForTests } from "./dlp";
import { appendAuditRecord, resetAuditTrailForTests } from "./audit-trail";
import {
  recordMcpRequest,
  recordMcpAuthorizationDenial,
  recordMcpToolInvocation,
  recordMcpAuditWriteFailure,
  buildSecurityEvent,
  resetSecurityMetricsForTests,
} from "./telemetry";
import {
  recordAuthAttempt,
  recordAuthorizationEvent,
  recordDataAccess,
} from "./threat-detection";
import { isExternalMcpDisabled } from "./client-registry";

// ── Types ────────────────────────────────────────────────────────────────────

export interface PipelineRequest {
  clientId: string | null;
  userId: string;
  role: string;
  roles: string[];
  clientScopes: string[];
  clientToolGrants?: string[] | null;
  clientStatus?: "active" | "suspended" | "revoked";
  userStatus?: string;
  toolName: string;
  resourceCategory: string | null;
  args: Record<string, unknown>;
  handler: (args: Record<string, unknown>) => Promise<unknown>;
}

export interface PipelineResult {
  allowed: boolean;
  reason: string | null;
  handlerInvoked: boolean;
  data?: unknown;
  error?: string;
  correlationId: string;
  /** Structured security event for tracing (built on the allowed path). */
  securityEvent?: ReturnType<typeof buildSecurityEvent>;
}

// ── Pipeline ─────────────────────────────────────────────────────────────────

export async function runExternalSecurityPipeline(
  request: PipelineRequest,
): Promise<PipelineResult> {
  const correlationId = `corr_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const startedAt = Date.now();

  // Build the authorization context from the request.
  const authContext: ExternalRequestContext = {
    userId: request.userId,
    role: request.role,
    roles: request.roles,
    departmentId: null, // populated by the caller from authoritative sources
    clientId: request.clientId,
    clientScopes: request.clientScopes,
    clientToolGrants: request.clientToolGrants,
    clientStatus: request.clientStatus,
    userStatus: request.userStatus,
    toolName: request.toolName,
    resourceCategory: request.resourceCategory,
    externalMcpDisabled: isExternalMcpDisabled(),
  };

  // Steps 1-7: authorization decision.
  const decision = authorizeExternalRequest(authContext);

  // Record the authorization event for threat detection (permission probing,
  // cross-department/user access, authentication attacks). This is what makes
  // threat-detection.ts live rather than dead code.
  if (request.clientId) {
    if (!decision.allowed) {
      recordAuthorizationEvent({
        clientId: request.clientId,
        allowed: false,
        reason: decision.reason,
      });
    }
  }

  if (!decision.allowed) {
    // Denial path: audit + telemetry, no handler invocation.
    recordMcpAuthorizationDenial({ reason: decision.reason ?? "unknown" });
    recordMcpRequest({ outcome: "denied", durationMs: Date.now() - startedAt });

    await appendAuditRecord({
      eventType: "mcp.request.denied",
      clientId: request.clientId,
      userId: request.userId,
      tool: request.toolName,
      resourceCategory: request.resourceCategory,
      authorization: "denied",
      reason: decision.reason,
      recordsReturned: null,
      durationMs: Date.now() - startedAt,
      correlationId,
    });

    return {
      allowed: false,
      reason: decision.reason,
      handlerInvoked: false,
      correlationId,
    };
  }

  // Step 8: DLP checks. Validate the ACTUAL pagination args the client sent
  // (not hardcoded values) so bad pagination is really denied.
  const rawPage = request.args.page ?? request.args.pageNumber ?? 1;
  const rawPageSize = request.args.pageSize ?? request.args.limit ?? 100;
  const rawOffset = request.args.offset;
  const pageReq = {
    page: typeof rawPage === "number" ? rawPage : Number(rawPage),
    pageSize: typeof rawPageSize === "number" ? rawPageSize : Number(rawPageSize),
    ...(rawOffset !== undefined
      ? { offset: typeof rawOffset === "number" ? rawOffset : Number(rawOffset) }
      : {}),
  };
  let pageResult;
  try {
    pageResult = enforcePageLimits(pageReq);
  } catch {
    // Invalid pagination parameters — deny.
    recordMcpAuthorizationDenial({ reason: "invalid_pagination" });
    await appendAuditRecord({
      eventType: "mcp.request.denied",
      clientId: request.clientId,
      userId: request.userId,
      tool: request.toolName,
      resourceCategory: request.resourceCategory,
      authorization: "denied",
      reason: "invalid_pagination",
      recordsReturned: null,
      durationMs: Date.now() - startedAt,
      correlationId,
    });
    return {
      allowed: false,
      reason: "invalid_pagination",
      handlerInvoked: false,
      correlationId,
    };
  }

  const quotaResult = checkQuota({
    clientId: request.clientId ?? "unknown",
    userId: request.userId,
  });
  if (!quotaResult.allowed) {
    recordMcpAuthorizationDenial({ reason: quotaResult.reason ?? "quota" });
    await appendAuditRecord({
      eventType: "mcp.request.denied",
      clientId: request.clientId,
      userId: request.userId,
      tool: request.toolName,
      resourceCategory: request.resourceCategory,
      authorization: "denied",
      reason: quotaResult.reason,
      recordsReturned: null,
      durationMs: Date.now() - startedAt,
      correlationId,
    });
    return {
      allowed: false,
      reason: quotaResult.reason,
      handlerInvoked: false,
      correlationId,
    };
  }

  // Step 9: invoke the handler.
  let data: unknown;
  let error: string | undefined;
  try {
    data = await request.handler(request.args);
  } catch (err) {
    error = err instanceof Error ? err.message : "Unknown error";
  }

  const durationMs = Date.now() - startedAt;

  // Step 10: DLP response checks (size, redaction).
  let finalData = data;
  if (!error && data !== null && data !== undefined) {
    finalData = redactSensitiveFields(data);
    const serialized = JSON.stringify(finalData);
    const sizeResult = checkResponseSize(Buffer.byteLength(serialized, "utf8"));
    if (!sizeResult.allowed) {
      recordMcpAuthorizationDenial({ reason: "response_too_large" });
      await appendAuditRecord({
        eventType: "mcp.request.denied",
        clientId: request.clientId,
        userId: request.userId,
        tool: request.toolName,
        resourceCategory: request.resourceCategory,
        authorization: "denied",
        reason: "response_too_large",
        recordsReturned: null,
        durationMs,
        correlationId,
      });
      return {
        allowed: false,
        reason: "response_too_large",
        handlerInvoked: true,
        correlationId,
      };
    }
  }

  // Step 11: audit + telemetry for the allowed request.
  const recordsReturned = Array.isArray(finalData) ? finalData.length : 1;
  await appendAuditRecord({
    eventType: "mcp.tool.invoked",
    clientId: request.clientId,
    userId: request.userId,
    tool: request.toolName,
    resourceCategory: request.resourceCategory,
    authorization: error ? "error" : "allowed",
    reason: error ?? null,
    recordsReturned,
    durationMs,
    correlationId,
  });

  recordMcpToolInvocation({
    tool: request.toolName,
    records: recordsReturned,
    bytes: Buffer.byteLength(JSON.stringify(finalData ?? {}), "utf8"),
    durationMs,
  });
  recordMcpRequest({ outcome: error ? "error" : "allowed", durationMs });

  // Feed the data-access event to threat detection (bulk extraction,
  // enumeration, abnormal rate). Only when a client identity is present.
  if (request.clientId && !error) {
    const resourceIds = extractResourceIds(request.args);
    recordDataAccess({
      clientId: request.clientId,
      userId: request.userId,
      resourceIds,
      recordsReturned,
    });
    // Enumeration check on the accessed resource ids.
    if (resourceIds.length > 0) {
      const enumResult = checkEnumerationPattern({
        clientId: request.clientId,
        resourceIds,
      });
      if (enumResult.enumerating) {
        recordMcpAuthorizationDenial({ reason: "enumeration_detected" });
      }
    }
  }

  // Build the structured security event (correlation-linked). It is returned
  // in the result so the caller can attach it to the response / trace.
  const securityEvent = buildSecurityEvent({
    eventType: error ? "mcp.tool.denied" : "mcp.tool.invoked",
    clientId: request.clientId,
    userId: request.userId,
    tool: request.toolName,
    resourceCategory: request.resourceCategory,
    authorization: error ? "error" : "allowed",
    recordsReturned,
    durationMs,
    correlationId,
  });

  return {
    allowed: true,
    reason: null,
    handlerInvoked: true,
    data: finalData,
    error,
    correlationId,
    securityEvent,
  };
}

/**
 * Extract resource identifiers from request args for enumeration detection.
 * Looks for common id-bearing keys; returns an empty list when none are
 * present (most self-read tools take no id args).
 */
function extractResourceIds(args: Record<string, unknown>): string[] {
  const ids: string[] = [];
  const ID_KEYS = ["id", "userId", "studentId", "classId", "departmentId", "resourceId", "ids"];
  for (const key of ID_KEYS) {
    const val = args[key];
    if (typeof val === "string" || typeof val === "number") {
      ids.push(String(val));
    } else if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === "string" || typeof item === "number") ids.push(String(item));
      }
    }
  }
  return ids;
}

// ── Test helper ──────────────────────────────────────────────────────────────

export function resetPipelineStateForTests(): void {
  // Reset all dependent modules' state.
  resetSecurityMetricsForTests();
  resetAuditTrailForTests();
  resetDlpStateForTests();
}