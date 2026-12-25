// Phase 2.9 controlled tests: response policy engine & notification channels (synthetic, read-only).
import { describe, it, expect, beforeEach } from "vitest";
import {
  listResponsePolicies,
  getResponsePolicy,
  resolveActions,
  setResponsePolicyEnabled,
  enableDestructiveAction,
  disableDestructiveAction,
  type ResponseAction,
} from "@/lib/intelligence/response/policies";
import {
  listNotificationPolicies,
  getNotificationPolicy,
  resolveChannels,
  allowWebhookHost,
  denyWebhookHost,
  isWebhookHostAllowed,
} from "@/lib/intelligence/response/notifications";

describe("response policy engine", () => {
  beforeEach(() => {
    // Reset destructive flags and policy-enabled state between tests.
    disableDestructiveAction("revoke_session");
    disableDestructiveAction("pause_export_job");
    disableDestructiveAction("apply_queue_controls");
    setResponsePolicyEnabled("resp.revoke_session", false);
    setResponsePolicyEnabled("resp.pause_export_job", false);
    setResponsePolicyEnabled("resp.apply_queue_controls", false);
  });

  it("safe policies return their actions with no destructive gating", () => {
    expect(resolveActions("resp.deny_and_log")).toEqual(["log", "notify_only"]);
    expect(resolveActions("resp.notify_only")).toEqual(["log", "notify_only"]);
    expect(resolveActions("resp.notify_immediate_escalate")).toEqual([
      "log",
      "notify_immediate_escalate",
    ]);
  });

  it("destructive policies return no actions unless policy enabled + opted in", () => {
    // Policy disabled by default -> no actions.
    expect(resolveActions("resp.revoke_session")).toEqual([]);
    expect(resolveActions("resp.pause_export_job")).toEqual([]);
    expect(resolveActions("resp.apply_queue_controls")).toEqual([]);

    // Enable policy but not destructive action -> only non-destructive actions.
    setResponsePolicyEnabled("resp.revoke_session", true);
    setResponsePolicyEnabled("resp.pause_export_job", true);
    setResponsePolicyEnabled("resp.apply_queue_controls", true);
    expect(resolveActions("resp.revoke_session")).toEqual(["log", "notify_immediate_escalate"]);
    expect(resolveActions("resp.pause_export_job")).toEqual(["log", "notify_and_escalate"]);
    expect(resolveActions("resp.apply_queue_controls")).toEqual(["log", "notify_and_escalate"]);
    // Reset.
    setResponsePolicyEnabled("resp.revoke_session", false);
    setResponsePolicyEnabled("resp.pause_export_job", false);
    setResponsePolicyEnabled("resp.apply_queue_controls", false);
  });

  it("opt-in enables destructive actions when policy is enabled", () => {
    setResponsePolicyEnabled("resp.revoke_session", true);
    enableDestructiveAction("revoke_session");
    expect(resolveActions("resp.revoke_session")).toContain("revoke_session");
    disableDestructiveAction("revoke_session");
    expect(resolveActions("resp.revoke_session")).not.toContain("revoke_session");
    setResponsePolicyEnabled("resp.revoke_session", false);
  });

  it("unknown policy returns empty actions", () => {
    expect(resolveActions("resp.does_not_exist")).toEqual([]);
  });

  it("listResponsePolicies includes safe defaults", () => {
    const ids = listResponsePolicies().map((p) => p.id);
    expect(ids).toContain("resp.deny_and_log");
    expect(ids).toContain("resp.revoke_session");
    expect(listResponsePolicies().find((p) => p.id === "resp.revoke_session")?.destructive).toBe(
      true,
    );
  });

  it("getResponsePolicy returns undefined for unknown", () => {
    expect(getResponsePolicy("resp.unknown")).toBeUndefined();
  });
});

describe("notification channel engine", () => {
  beforeEach(() => {
    denyWebhookHost("example.com");
  });

  it("security alert resolves to security_channel only", () => {
    expect(resolveChannels("notify.security_alert")).toEqual(["security_channel"]);
  });

  it("immediate security resolves to security_channel + webhook", () => {
    expect(resolveChannels("notify.immediate_security")).toEqual([
      "security_channel",
      "webhook",
    ]);
  });

  it("unknown notification policy returns empty channels", () => {
    expect(resolveChannels("notify.unknown")).toEqual([]);
  });

  it("webhook host allowlist controls resolution", () => {
    expect(isWebhookHostAllowed("example.com")).toBe(false);
    allowWebhookHost("example.com");
    expect(isWebhookHostAllowed("example.com")).toBe(true);
    denyWebhookHost("example.com");
    expect(isWebhookHostAllowed("example.com")).toBe(false);
  });

  it("listNotificationPolicies includes defaults", () => {
    const ids = listNotificationPolicies().map((p) => p.id);
    expect(ids).toContain("notify.security_alert");
    expect(ids).toContain("notify.immediate_security");
  });

  it("getNotificationPolicy returns undefined for unknown", () => {
    expect(getNotificationPolicy("notify.unknown")).toBeUndefined();
  });
});
