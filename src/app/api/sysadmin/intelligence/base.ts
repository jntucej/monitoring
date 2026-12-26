"use client";

/**
 * Document Intelligence BFF base URL (single source of truth).
 *
 * Resolution order (first set wins):
 *   1. UNIVERSITYOS_DI_BASE  - explicit override (local dev / tests)
 *   2. DI_SERVICE_URL        - compose-injected URL of the gate_di_service
 *                              sidecar (the in-repo FastAPI web_app.py)
 *   3. default               - http://gate_di_service:8000
 *
 * The DI service exposes /api/v1/intelligence/*
 * (universityos/services/web_app.py mounts the DI router at that prefix).
 */
export function diBase(): string {
  return (
    process.env.UNIVERSITYOS_DI_BASE ||
    process.env.DI_SERVICE_URL ||
    "http://gate_di_service:8000"
  );
}

/**
 * Forward the caller's session token to the DI service so it can resolve the
 * principal. In production this is the app's bearer token; the sidecar
 * verifies it via the shared DI_SESSION_TOKEN env (never returned to the
 * browser, never logged).
 */
export function diSessionToken(): string | undefined {
  return process.env.DI_SESSION_TOKEN;
}
