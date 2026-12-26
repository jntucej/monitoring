import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { diBase, diSessionToken } from "../base";

/**
 * /api/sysadmin/intelligence/actions — BFF write-side proxy to the
 * UniversityOS Document Intelligence Engine. Each action maps to a real
 * DI endpoint (no fabricated progress, no mock records). The browser
 * stays on the canonical origin; the sysadmin role is enforced here in
 * one place.
 *
 * Actions:
 *   POST { action: "upload", file: multipart }  -> DI /documents
 *   POST { action: "process", id }              -> DI /documents/{id}/process
 *   POST { action: "submit", id }               -> DI /change-sets/{id}/submit
 *   POST { action: "request-approval", id }     -> DI /change-sets/{id}/request-approval
 *   POST { action: "approve", id }              -> DI /approvals/{id}/approve
 *   POST { action: "reject", id }               -> DI /approvals/{id}/reject
 *   POST { action: "execute", id }              -> DI /change-sets/{id}/execute
 *   POST { action: "reconcile", id }            -> DI /executions/{id}/reconcile
 *   POST { action: "map", id, module }          -> DI /documents/{id}/map
 */

async function diPost(path: string, body: unknown, token?: string): Promise<{ status: number; body: unknown }> {
  const url = `${diBase()}${path}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (diSessionToken()) headers.Authorization = `Bearer ${diSessionToken()}`;
  try {
    const res = await fetch(url, { method: "POST", cache: "no-store", headers, body: JSON.stringify(body) });
    const parsed = await res.json().catch(() => ({}));
    return { status: res.status, body: parsed };
  } catch (e) {
    return { status: 502, body: { error: { code: "DI_UNREACHABLE", message: String((e as Error).message || e) } } };
  }
}

async function diMultipart(path: string, form: FormData, token?: string): Promise<{ status: number; body: unknown }> {
  const url = `${diBase()}${path}`;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (diSessionToken()) headers.Authorization = `Bearer ${diSessionToken()}`;
  try {
    const res = await fetch(url, { method: "POST", cache: "no-store", headers, body: form });
    const parsed = await res.json().catch(() => ({}));
    return { status: res.status, body: parsed };
  } catch (e) {
    return { status: 502, body: { error: { code: "DI_UNREACHABLE", message: String((e as Error).message || e) } } };
  }
}

function translateDi(status: number, body: unknown): Response {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b && typeof b === "object" && "error" in b) {
    const err = b.error as { code?: string; message?: string };
    const map: Record<string, number> = { NOT_FOUND: 404, NOT_APPROVED: 409, FORBIDDEN: 403, INVALID_STATUS: 409, EXECUTION_FAILED: 500, EXTRACTION_FAILED: 500, VALIDATION_ERROR: 400 };
    return fail(err.code ?? "DI_ERROR", err.message ?? `DI ${status}`, map[err.code ?? ""] ?? 502);
  }
  if (status >= 400) return fail("DI_ERROR", `DI returned ${status}`, status === 404 ? 404 : 502);
  return ok(b);
}

async function implPost(
  req: NextRequest,
  _ctx: ApiChainContext<unknown, AuthContext>,
): Promise<Response> {
  const ct = req.headers.get("content-type") ?? "";
  let body: Record<string, any> = {};
  let form: FormData | null = null;
  if (ct.includes("application/json")) {
    try {
      body = (await req.json().catch(() => ({}))) as Record<string, any>;
    } catch {
      body = {};
    }
  } else {
    form = await req.formData().catch(() => null);
    if (form) body = Object.fromEntries(form.getAll("action").map((v) => [String(v), true])) && {};
  }
  const a = String(body.action ?? form?.get("action") ?? "");
  const id = String(body.id ?? form?.get("id") ?? "");
  const token = (body.token as string | undefined);

  switch (a) {
    case "upload": {
      if (!form) return fail("VALIDATION", "multipart upload required", 400);
      const file = form.get("file");
      if (!file || !(file instanceof Blob)) return fail("VALIDATION", "file upload required", 400);
      const ctx = form.get("context") ? String(form.get("context")) : undefined;
      const fwd = new FormData();
      fwd.append("file", file as Blob, (file as Blob & { name?: string }).name ?? "upload");
      if (ctx) fwd.append("context", ctx);
      const { status, body: parsed } = await diMultipart("/documents", fwd, token);
      return translateDi(status, parsed);
    }
    case "process": {
      if (!id) return fail("VALIDATION", "id required", 400);
      const { status, body: parsed } = await diPost(`/documents/${encodeURIComponent(id)}/process`, {}, token);
      return translateDi(status, parsed);
    }
    case "map": {
      if (!id || !body.module) return fail("VALIDATION", "id + module required", 400);
      const { status, body: parsed } = await diPost(
        `/documents/${encodeURIComponent(id)}/map`,
        { target_module: body.module, context: body.context },
        token,
      );
      return translateDi(status, parsed);
    }
    case "submit": {
      if (!id) return fail("VALIDATION", "id required", 400);
      const { status, body: parsed } = await diPost(`/change-sets/${encodeURIComponent(id)}/submit`, {}, token);
      return translateDi(status, parsed);
    }
    case "request-approval": {
      if (!id) return fail("VALIDATION", "id required", 400);
      const { status, body: parsed } = await diPost(`/change-sets/${encodeURIComponent(id)}/request-approval`, {}, token);
      return translateDi(status, parsed);
    }
    case "approve": {
      if (!id) return fail("VALIDATION", "id required", 400);
      const { status, body: parsed } = await diPost(`/approvals/${encodeURIComponent(id)}/approve`, { reason: body.reason }, token);
      return translateDi(status, parsed);
    }
    case "reject": {
      if (!id) return fail("VALIDATION", "id required", 400);
      const { status, body: parsed } = await diPost(`/approvals/${encodeURIComponent(id)}/reject`, { reason: body.reason }, token);
      return translateDi(status, parsed);
    }
    case "execute": {
      if (!id) return fail("VALIDATION", "id required", 400);
      const { status, body: parsed } = await diPost(`/change-sets/${encodeURIComponent(id)}/execute`, {}, token);
      return translateDi(status, parsed);
    }
    case "reconcile": {
      if (!id) return fail("VALIDATION", "id required", 400);
      const { status, body: parsed } = await diPost(`/executions/${encodeURIComponent(id)}/reconcile`, {}, token);
      return translateDi(status, parsed);
    }
    default:
      return fail("VALIDATION", `unknown action '${a}'`, 400);
  }
}

export const POST = withApiChain(implPost, {
  route: "/api/sysadmin/intelligence/actions",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "intelligence_write", maxRequests: 30 },
});
