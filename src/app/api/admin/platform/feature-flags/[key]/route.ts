import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { RATE_LIMITS } from "@/config/app-constants";
import type { RateLimitConfig } from "@/lib/rate-limit";
import { query } from "@/lib/postgres";
import { logAuditEvent } from "@/lib/audit";

/**
 * PATCH /api/admin/platform/feature-flags/[key]
 *
 * Body: { enabled?: boolean, percent?: number, audience?: string, label?: string }
 *
 * Updates a single feature flag inside system_settings.feature_flags.items.
 * The flags live as a JSON array under the `feature_flags` key; we read,
 * mutate the target item (or append if new), and write the whole array back.
 * Audit-logged via FEATURE_FLAG_UPDATED.
 */

const KEY = "feature_flags";

interface FlagItem {
  id: string;
  key: string;
  label?: string;
  enabled?: boolean;
  percent?: number;
  audience?: string;
  updated_at?: string;
}

async function handlePatch(req: NextRequest, ctx: { requestId: string }): Promise<NextResponse> {
  const seg = req.nextUrl.pathname.split("/").filter(Boolean);
  const flagKey = seg[seg.length - 1];
  if (!flagKey) return NextResponse.json({ success: false, error: { code: "VALIDATION_ERROR", message: "flag key required" } }, { status: 400 });

  const body = (await req.json().catch(() => ({}))) as Partial<FlagItem> & { percent?: number };
  if (body.percent !== undefined && (body.percent < 0 || body.percent > 100)) {
    return NextResponse.json({ success: false, error: { code: "VALIDATION_ERROR", message: "percent must be 0-100" } }, { status: 400 });
  }

  // Read current flags
  const cur = await query<{ value: unknown }>(
    `SELECT value FROM public.system_settings WHERE id = $1 LIMIT 1`,
    [KEY],
  );
  const existing = (cur.rows[0]?.value as { items?: FlagItem[] } | string | null) ?? {};
  let items: FlagItem[] = Array.isArray((existing as { items?: FlagItem[] })?.items)
    ? ((existing as { items: FlagItem[] }).items)
    : [];

  const now = new Date().toISOString();
  const idx = items.findIndex((i) => i.key === flagKey || i.id === flagKey);
  if (idx >= 0) {
    const merged: FlagItem = {
      ...items[idx],
      enabled: body.enabled ?? items[idx].enabled ?? false,
      percent: body.percent ?? items[idx].percent ?? 0,
      audience: body.audience ?? items[idx].audience ?? "all",
      label: body.label ?? items[idx].label ?? flagKey,
      updated_at: now,
    };
    items[idx] = merged;
  } else {
    items.push({
      id: flagKey,
      key: flagKey,
      label: body.label ?? flagKey,
      enabled: body.enabled ?? true,
      percent: body.percent ?? 100,
      audience: body.audience ?? "all",
      updated_at: now,
    });
  }

  try {
    await query(
      `INSERT INTO public.system_settings (id, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [KEY, JSON.stringify({ items })],
    );
  } catch (err: unknown) {
    // RLS / schema gap on this host: system_settings has a SELECT-only
    // policy for the app role, no INSERT/UPDATE. Degrade to 503 instead of
    // an unhandled 500 — the flag state is unchanged (rolled back).
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("row-level security") || msg.includes("42501")) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "RLS_WRITE_BLOCKED",
            message: "Feature flag could not be persisted (row-level security write blocked).",
          },
        },
        { status: 503 }
      );
    }
    throw err;
  }

  await logAuditEvent({
    action: "FEATURE_FLAG_UPDATED" as never,
    userId: "",
    userName: "sysadmin",
    userRole: "sysadmin",
    details: { flag_key: flagKey, ...body },
    timestamp: now,
  }).catch(() => {});

  return NextResponse.json({ success: true, data: { key: flagKey, items } });
}

const limit: RateLimitConfig = { ...RATE_LIMITS.mutation, keyPrefix: "ff_update" };

export const PATCH = withApiChain(handlePatch as never, {
  route: "/api/admin/platform/feature-flags/[key]",
  auth: "user",
  requiredRole: ["sysadmin"],
  rateLimit: limit,
});
