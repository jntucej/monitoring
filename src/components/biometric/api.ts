"use client";

import { getAuthHeaders } from "@/lib/utils";

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
  error?: string;
  message?: string;
}

/** JSON fetch for sysadmin biometric routes; unwraps `{ success, data }`. */
export async function biometricApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    ...init,
    headers: {
      ...getAuthHeaders(),
      ...(init.headers ?? {}),
    },
  });
  let body: ApiEnvelope<T> | null = null;
  try {
    body = (await res.json()) as ApiEnvelope<T>;
  } catch {
    body = null;
  }
  if (!res.ok || !body || body.success === false) {
    const message = body?.message || body?.error || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return body.data as T;
}

export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
}

export function statusTone(status: string): string {
  switch (status) {
    case "ACTIVE":
    case "AUTHORIZED":
    case "ACKNOWLEDGED":
    case "ONLINE":
      return "bg-action-primary/10 text-action-primary";
    case "REVIEW":
    case "QUEUED":
    case "SENT":
    case "PENDING":
    case "DEGRADED":
      return "bg-action-warning/10 text-action-warning";
    case "DENIED":
    case "FAILED":
    case "REJECTED":
    case "ERROR":
    case "REVOKED":
    case "DISABLED":
    case "OFFLINE":
    case "EXPIRED":
      return "bg-action-danger/10 text-action-danger";
    default:
      return "bg-bg-elevated text-text-muted";
  }
}
