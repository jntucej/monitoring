/**
 * src/lib/intelligence/response/notifications.ts
 *
 * Notification channel engine for Phase 2 (2.6 autonomous response).
 *
 * Maps each `notification_policy_id` referenced by detection rules to a
 * notification channel. Channels are best-effort and never block incident
 * creation. Channels supported: webhook, ops_channel, security_channel,
 * diagnostic_channel. Webhook targets are allowlisted (no arbitrary URLs) to
 * prevent SSRF/exfiltration.
 *
 * No new telemetry platform. Existing infrastructure only.
 */

export type NotificationChannel =
  | "webhook"
  | "ops_channel"
  | "security_channel"
  | "diagnostic_channel"
  | "digest";

export interface NotificationPolicy {
  id: string;
  name: string;
  channels: NotificationChannel[];
  enabled: boolean;
}

const DEFAULT_NOTIFICATION_POLICIES: NotificationPolicy[] = [
  {
    id: "notify.immediate_security",
    name: "Immediate security",
    channels: ["security_channel", "webhook"],
    enabled: true,
  },
  {
    id: "notify.security_alert",
    name: "Security alert",
    channels: ["security_channel"],
    enabled: true,
  },
  {
    id: "notify.digest",
    name: "Digest",
    channels: ["ops_channel"],
    enabled: true,
  },
  {
    id: "notify.operational_alert",
    name: "Operational alert",
    channels: ["ops_channel"],
    enabled: true,
  },
];

const policies = new Map<string, NotificationPolicy>();
for (const p of DEFAULT_NOTIFICATION_POLICIES) policies.set(p.id, p);

/** Allowlisted webhook targets (hostnames only). Default empty = no webhooks. */
const allowedWebhookHosts = new Set<string>();

export function allowWebhookHost(host: string): void {
  allowedWebhookHosts.add(host);
}

export function denyWebhookHost(host: string): void {
  allowedWebhookHosts.delete(host);
}

export function isWebhookHostAllowed(host: string): boolean {
  return allowedWebhookHosts.has(host);
}

export function getNotificationPolicy(id: string): NotificationPolicy | undefined {
  return policies.get(id);
}

export function listNotificationPolicies(): NotificationPolicy[] {
  return Array.from(policies.values());
}

export function setNotificationPolicyEnabled(id: string, enabled: boolean): boolean {
  const p = policies.get(id);
  if (!p) return false;
  p.enabled = enabled;
  return true;
}

export function resolveChannels(id: string): NotificationChannel[] {
  const p = policies.get(id);
  if (!p || !p.enabled) return [];
  return [...p.channels];
}

/** Send a notification to a channel. Best-effort; never throws. */
export async function notify(
  channel: NotificationChannel,
  payload: Record<string, unknown>,
): Promise<void> {
  try {
    switch (channel) {
      case "security_channel":
        await sendSecurityChannel(payload);
        break;
      case "ops_channel":
        await sendOpsChannel(payload);
        break;
      case "diagnostic_channel":
        await sendDiagnosticChannel(payload);
        break;
      case "webhook": {
        const host = (payload.webhook_host as string) || "";
        if (!isWebhookHostAllowed(host)) {
          // Webhook not allowlisted: drop silently to avoid SSRF/exfiltration.
          break;
        }
        await sendWebhook(host, payload);
        break;
      }
      case "digest":
        await sendDigest(payload);
        break;
    }
  } catch {
    // Notification failures never block the incident path.
  }
}

async function sendSecurityChannel(payload: Record<string, unknown>): Promise<void> {
  const { query } = await import("@/lib/postgres");
  await query(
    `INSERT INTO public.alerts (severity, title, message, timestamp, resource_type, detail)
     VALUES ('high', $1, $2, NOW(), 'notification', $3::text)`,
    [
      `SECURITY: ${payload.title ?? payload.rule_name ?? "incident"}`,
      payload.description ?? JSON.stringify(payload),
      JSON.stringify({ channel: "security_channel", ...payload, sent_at: new Date().toISOString() }),
    ],
  ).catch(() => undefined);
}

async function sendOpsChannel(payload: Record<string, unknown>): Promise<void> {
  const { query } = await import("@/lib/postgres");
  await query(
    `INSERT INTO public.alerts (severity, title, message, timestamp, resource_type, detail)
     VALUES ('medium', $1, $2, NOW(), 'notification', $3::text)`,
    [
      `OPS: ${payload.title ?? payload.rule_name ?? "incident"}`,
      payload.description ?? JSON.stringify(payload),
      JSON.stringify({ channel: "ops_channel", ...payload, sent_at: new Date().toISOString() }),
    ],
  ).catch(() => undefined);
}

async function sendDiagnosticChannel(payload: Record<string, unknown>): Promise<void> {
  const { query } = await import("@/lib/postgres");
  await query(
    `INSERT INTO public.alerts (severity, title, message, timestamp, resource_type, detail)
     VALUES ('low', $1, $2, NOW(), 'notification', $3::text)`,
    [
      `DIAG: ${payload.title ?? payload.rule_name ?? "incident"}`,
      payload.description ?? JSON.stringify(payload),
      JSON.stringify({ channel: "diagnostic_channel", ...payload, sent_at: new Date().toISOString() }),
    ],
  ).catch(() => undefined);
}

async function sendDigest(payload: Record<string, unknown>): Promise<void> {
  // Digest is accumulated and flushed periodically; here we just persist it.
  const { query } = await import("@/lib/postgres");
  await query(
    `INSERT INTO public.alerts (severity, title, message, timestamp, resource_type, detail)
     VALUES ('low', $1, $2, NOW(), 'notification', $3::text)`,
    [
      `DIGEST: ${payload.title ?? payload.rule_name ?? "incident"}`,
      payload.description ?? JSON.stringify(payload),
      JSON.stringify({ channel: "digest", ...payload, sent_at: new Date().toISOString() }),
    ],
  ).catch(() => undefined);
}

async function sendWebhook(host: string, payload: Record<string, unknown>): Promise<void> {
  // Best-effort webhook POST to allowlisted host. No arbitrary URLs.
  const url = new URL(`/webhook/intelligence`, `https://${host}`);
  await fetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(3000),
  }).catch(() => undefined);
}
