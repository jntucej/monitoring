import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { providerService } from "@/lib/identity/services";
import { ok, notFound, bad } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handlePOST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await providerService.get(id);
  if (!p) return notFound("provider not found");

  // No configured endpoint → nothing to probe.
  const target = p.issuerUrl || (p.kind === "google" ? "https://accounts.google.com" : null);
  if (!target) {
    return bad(
      "NOT_CONFIGURED",
      `Provider '${p.kind}' has no issuer URL configured. Set the issuer in the SSO console before testing.`,
      409,
    );
  }

  // Real connectivity probe: fetch the OIDC discovery document (or Google's
  // JWKS endpoint) and measure round-trip time. Never fabricates a result.
  const started = Date.now();
  try {
    const url = p.kind === "google"
      ? "https://www.googleapis.com/oauth2/v3/certs"
      : `${target.replace(/\/$/, "")}/.well-known/openid-configuration`;

    const res = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      return bad(
        "UPSTREAM_ERROR",
        `Provider endpoint responded ${res.status} (${res.statusText}). Check the issuer URL and network path.`,
        502,
        { status: res.status, latencyMs },
      );
    }
    return ok({ connected: true, provider: p.kind, latencyMs });
  } catch (e) {
    const latencyMs = Date.now() - started;
    const reason = e instanceof Error ? e.message : "network error";
    return bad(
      "UNREACHABLE",
      `Provider endpoint unreachable after ${latencyMs} ms: ${reason}`,
      503,
      { latencyMs, reason },
    );
  }
}

export const POST = withIamMutation("diagnostics", handlePOST);
