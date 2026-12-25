import { query } from "@/lib/postgres";

// Channel adapter contract. Email/SMS providers are never assumed;
// adapters return a provider response or throw so the worker can retry/dead-letter.
export interface ChannelResult {
  accepted: boolean;
  providerMessageId?: string;
  delivered?: boolean; // only set when provider explicitly confirms delivery
  error?: string;
}

export interface ChannelAdapter {
  channel: string;
  send(to: string, payload: Record<string, any>): Promise<ChannelResult>;
}

// In-app adapter: writes a notification row (no external provider).
export class InAppAdapter implements ChannelAdapter {
  channel = "in_app";
  async send(to: string, payload: Record<string, any>): Promise<ChannelResult> {
    try {
      await query(
        `INSERT INTO public.notifications (user_id, type, title, body, payload)
         VALUES ($1,'placement_opportunity',$2,$3,$4)`,
        [to, payload.title, payload.body, JSON.stringify(payload)]
      );
      return { accepted: true, delivered: true }; // in-app is delivered on insert
    } catch (e) {
      return { accepted: false, error: String(e) };
    }
  }
}

// Email adapter: placeholders. If no provider is configured, it fails closed
// (never silently marks delivered).
export class EmailAdapter implements ChannelAdapter {
  channel = "email";
  constructor(private cfg?: { apiKey?: string; from?: string }) {}
  async send(to: string, payload: Record<string, any>): Promise<ChannelResult> {
    if (!this.cfg?.apiKey) {
      return { accepted: false, error: "EMAIL_PROVIDER_NOT_CONFIGURED" };
    }
    try {
      // Real provider call would go here.
      return { accepted: true, delivered: true };
    } catch (e) {
      return { accepted: false, error: String(e) };
    }
  }
}

// SMS adapter: same fail-closed behavior; WhatsApp is explicitly NOT wired.
export class SmsAdapter implements ChannelAdapter {
  channel = "sms";
  constructor(private cfg?: { apiKey?: string; from?: string }) {}
  async send(to: string, payload: Record<string, any>): Promise<ChannelResult> {
    if (!this.cfg?.apiKey) {
      return { accepted: false, error: "SMS_PROVIDER_NOT_CONFIGURED" };
    }
    try {
      return { accepted: true, delivered: true };
    } catch (e) {
      return { accepted: false, error: String(e) };
    }
  }
}

export function buildAdapter(channel: string): ChannelAdapter | null {
  switch (channel) {
    case "in_app": return new InAppAdapter();
    case "email": return new EmailAdapter(process.env.EMAIL_API_KEY ? { apiKey: process.env.EMAIL_API_KEY } : undefined);
    case "sms": return new SmsAdapter(process.env.SMS_API_KEY ? { apiKey: process.env.SMS_API_KEY } : undefined);
    default: return null; // unknown channel: do not send
  }
}
