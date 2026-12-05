// POST /api/admin/platform/feature-flags — add a new feature flag.
// Appends to the `feature_flags` JSONB array in system_settings.
// Admin/sysadmin only.

import { type NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handlePost(req: NextRequest, _ctx: { auth: AuthContext }) {
  const body = (await req.json().catch(() => ({}))) as {
    key?: string;
    name?: string;
    description?: string;
    enabled?: boolean;
    value?: unknown;
  };
  const key = (body.key ?? body.name)?.trim();
  if (!key) return fail("VALIDATION_ERROR", "key or name is required.", 400);

  try {
    // Read existing array (or init empty).
    const res = await query<{ value: unknown }>(
      `SELECT value FROM public.system_settings WHERE id = 'feature_flags' LIMIT 1`,
    );
    let arr: unknown[] = [];
    if (res.rows[0]?.value) {
      const raw = res.rows[0].value;
      if (Array.isArray(raw)) arr = raw;
      else if (raw && typeof raw === "object" && "items" in (raw as Record<string, unknown>)) {
        arr = (raw as Record<string, unknown>).items as unknown[];
      } else if (raw && typeof raw === "object" && "flags" in (raw as Record<string, unknown>)) {
        // Convert flags map to array
        const flags = (raw as Record<string, unknown>).flags as Record<string, unknown>;
        arr = Object.entries(flags).map(([k, v]) =>
          typeof v === "object" && v !== null ? { id: k, ...(v as Record<string, unknown>) } : { id: k, enabled: Boolean(v) }
        );
      }
    }

    // Check for duplicate key
    if (arr.some((item) => {
      const rec = item as Record<string, unknown>;
      return rec.id === key || rec.key === key || rec.name === key;
    })) {
      return fail("DUPLICATE", `Flag "${key}" already exists.`, 409);
    }

    // Append new flag
    arr.push({
      id: key,
      key,
      name: body.name?.trim() || key,
      description: body.description?.trim() || "",
      enabled: body.enabled ?? true,
      value: body.value ?? null,
    });

    // Upsert
    await query(
      `INSERT INTO public.system_settings (id, value) VALUES ('feature_flags', $1)
       ON CONFLICT (id) DO UPDATE SET value = $1, updated_at = NOW()`,
      [JSON.stringify(arr)],
    );

    return ok({ id: key, created: true }, 201);
  } catch (err) {
    console.error("feature-flags POST error:", err);
    return fail("INTERNAL_ERROR", "Failed to create feature flag.", 500);
  }
}

export const POST = withApiChain(handlePost, {
  route: "/api/admin/platform/feature-flags",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { windowMs: 60000, maxRequests: 30 },
});