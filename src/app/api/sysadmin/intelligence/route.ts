import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { diBase, diSessionToken } from "./base";

/**
 * /api/sysadmin/intelligence — BFF proxy to the UniversityOS Document
 * Intelligence Engine (universityos/services/document_intelligence).
 *
 * Read-only by design: every endpoint in this route is a GET that the
 * sysadmin UI calls to surface real document-intelligence state (document
 * lifecycle, validation findings, change-sets, approvals, execution
 * results, audit history, module/schema registry). No writes, no mock
 * records — every value is a live SELECT/GET against the running service.
 *
 * The UniversityOS FastAPI service is wired into this product as an
 * in-repo layer (universityos/); this BFF keeps the browser on the
 * canonical origin and enforces the sysadmin role in one place.
 */

async function diGet(path: string, token?: string): Promise<{ status: number; body: unknown }> {
  const url = `${diBase()}${path}`;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (diSessionToken()) headers.Authorization = `Bearer ${diSessionToken()}`;
  try {
    const res = await fetch(url, { cache: "no-store", headers });
    const body = await res.json().catch(() => ({}));
    return { status: res.status, body };
  } catch (e) {
    return { status: 502, body: { error: { code: "DI_UNREACHABLE", message: String((e as Error).message || e) } } };
  }
}

function translateDi(body: unknown): { ok: boolean; status: number; data?: unknown; code?: string; message?: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b && typeof b === "object" && "error" in b) {
    const err = b.error as { code?: string; message?: string };
    return { ok: false, status: 502, code: err.code ?? "DI_ERROR", message: err.message ?? "document-intelligence error" };
  }
  return { ok: true, status: 200, data: body };
}

// ── GET ?resource=... ────────────────────────────────────────────────────
const RESOURCES: Record<string, { path: string; note: string }> = {
  documents: { path: "/documents", note: "document list (overview + explorer)" },
  document: { path: "/documents/{id}", note: "document lifecycle" },
  status: { path: "/documents/{id}/status", note: "real processing progress" },
  pages: { path: "/documents/{id}/pages", note: "extracted pages/artifacts" },
  history: { path: "/documents/{id}/history", note: "document audit trail" },
  evidence: { path: "/documents/{id}/evidence", note: "evidence links" },
  validation: { path: "/documents/{id}/validation", note: "validation findings" },
  events: { path: "/documents/{id}/events", note: "processing events" },
  evidenceViewer: { path: "/documents/{id}/evidence-viewer", note: "OCR + evidence" },
  changeSets: { path: "/change-sets", note: "change-set list" },
  changeSet: { path: "/change-sets/{id}", note: "proposed change-set" },
  diff: { path: "/change-sets/{id}/diff", note: "before/after diff" },
  approvals: { path: "/approvals", note: "approval inbox" },
  execution: { path: "/executions/{id}", note: "execution confirmation" },
  executionResults: { path: "/executions/{id}/results", note: "verified results" },
  modules: { path: "/modules", note: "module + schema registry" },
  policies: { path: "/policies", note: "approval/execution policies" },
  providers: { path: "/providers", note: "provider config" },
  audit: { path: "/audit", note: "audit history" },
  metrics: { path: "/metrics", note: "section-17 metrics" },
};

async function implGet(
  req: NextRequest,
  _ctx: ApiChainContext<unknown, AuthContext>,
): Promise<Response> {
  const resource = req.nextUrl.searchParams.get("resource") ?? "document";
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const spec = RESOURCES[resource];
  if (!spec) return fail("VALIDATION", `unknown resource '${resource}'`, 400);
  if (!id && spec.path.includes("{id}")) return fail("VALIDATION", "resource requires ?id=", 400);
  const urlPath = spec.path.replace("{id}", encodeURIComponent(id));
  const { status, body } = await diGet(urlPath);
  if (status >= 400) {
    const t = translateDi(body);
    return fail(t.code ?? "DI_ERROR", t.message ?? `DI ${status}`, status === 404 ? 404 : 502);
  }
  return ok({ resource, note: spec.note, data: body });
}

export const GET = withApiChain(implGet, {
  route: "/api/sysadmin/intelligence",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "intelligence_read", maxRequests: 60 },
});
