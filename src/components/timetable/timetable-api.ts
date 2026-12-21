import { getAuthHeaders } from "@/lib/utils";
import type { LintDiagnostic } from "./types";

/**
 * Timetable Studio mutation client. Normalizes the API error envelope
 * (`{ success: false, error: { code, message, diagnostics } }`) into a typed
 * error so the UI can surface 409 TIMETABLE_CONFLICT diagnostics inline.
 */
export class TimetableApiError extends Error {
  code: string;
  status: number;
  diagnostics: LintDiagnostic[];

  constructor(message: string, code: string, status: number, diagnostics: LintDiagnostic[] = []) {
    super(message);
    this.name = "TimetableApiError";
    this.code = code;
    this.status = status;
    this.diagnostics = diagnostics;
  }
}

interface ApiEnvelope {
  success?: boolean;
  data?: unknown;
  error?: string | { code?: string; message?: string; diagnostics?: LintDiagnostic[] };
}

export async function timetableRequest<T>(
  url: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: Record<string, unknown>,
): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: getAuthHeaders(),
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as ApiEnvelope;

  if (!res.ok || json.success === false) {
    const err = json.error;
    const message =
      typeof err === "string"
        ? err
        : err?.message ?? `Request failed with HTTP ${res.status}`;
    const code = typeof err === "object" && err?.code ? err.code : "RequestError";
    const diagnostics = typeof err === "object" && Array.isArray(err?.diagnostics) ? err.diagnostics : [];
    throw new TimetableApiError(message, code, res.status, diagnostics);
  }

  return json.data as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Request failed";
}

export function errorDiagnostics(error: unknown): LintDiagnostic[] {
  return error instanceof TimetableApiError ? error.diagnostics : [];
}
