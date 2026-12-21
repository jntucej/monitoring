import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * GET /api/sysadmin/workspace-presets
 *
 * Returns the user's persisted workspace presets for the Mission Control
 * bento canvas. Three canonical presets (normal_ops, exam_day,
 * incident_triage) are upserted on first access; additional user-created
 * presets are returned alongside them.
 *
 * POST /api/sysadmin/workspace-presets
 *
 * Upserts or creates a workspace preset. Body:
 *   { presetKey: string, presetLabel: string, widgetOrder: string[],
 *     hiddenWidgets: string[], highlightedWidget: string | null, isDefault: boolean }
 */

export interface WorkspacePreset {
  id: string;
  presetKey: string;
  presetLabel: string;
  widgetOrder: string[];
  hiddenWidgets: string[];
  highlightedWidget: string | null;
  isDefault: boolean;
  updatedAt: string;
}

const CANONICAL_PRESETS: Array<{
  presetKey: string;
  presetLabel: string;
  widgetOrder: string[];
  highlightedWidget: string;
}> = [
  {
    presetKey: "normal_ops",
    presetLabel: "Normal Ops",
    widgetOrder: ["dlq", "llm", "fleet", "quorum", "gates", "retention"],
    highlightedWidget: "",
  },
  {
    presetKey: "exam_day",
    presetLabel: "Exam Day War Room",
    widgetOrder: ["gates", "fleet", "dlq", "llm", "quorum", "retention"],
    highlightedWidget: "gates",
  },
  {
    presetKey: "incident_triage",
    presetLabel: "Incident Triage",
    widgetOrder: ["dlq", "llm", "fleet", "quorum", "gates", "retention"],
    highlightedWidget: "dlq",
  },
];

async function implGet(_req: NextRequest, ctx: ApiChainContext<unknown, AuthContext>) {
  const auth = ctx.auth;
  if (auth.role !== "sysadmin") {
    return fail("FORBIDDEN", "Workspace presets require the sysadmin role.", 403);
  }

  // Seed canonical presets for this user if they don't exist yet.
  for (const c of CANONICAL_PRESETS) {
    await query(
      `INSERT INTO public.sysadmin_workspace_presets
         (user_id, preset_key, preset_label, widget_order, hidden_widgets, highlighted_widget, is_default)
       VALUES ($1, $2, $3, $4::jsonb, '{}', $5, FALSE)
       ON CONFLICT (user_id, preset_key) DO NOTHING`,
      [auth.userId, c.presetKey, c.presetLabel, JSON.stringify(c.widgetOrder), c.highlightedWidget],
    ).catch(() => {});
  }

  const r = await query<{
    id: string;
    preset_key: string;
    preset_label: string;
    widget_order: string[];
    hidden_widgets: string[];
    highlighted_widget: string | null;
    is_default: boolean;
    updated_at: string;
  }>(
    `SELECT id::text, preset_key, preset_label,
            COALESCE(widget_order, '[]'::jsonb) ->> 0 IS NOT NULL AS _has_order,
            COALESCE(hidden_widgets, '{}'::jsonb) ->> 0 IS NOT NULL AS _has_hidden,
            highlighted_widget, is_default, updated_at::text
       FROM public.sysadmin_workspace_presets
      WHERE user_id = $1
      ORDER BY is_default DESC, preset_key ASC`,
    [auth.userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });

  // Re-read raw JSONB columns (the query above only checks existence;
  // we fetch the actual arrays in a second lightweight pass).
  const raw = await query<{
    id: string;
    preset_key: string;
    preset_label: string;
    widget_order: string[];
    hidden_widgets: string[];
    highlighted_widget: string | null;
    is_default: boolean;
    updated_at: string;
  }>(
    `SELECT id::text, preset_key, preset_label,
            widget_order, hidden_widgets, highlighted_widget, is_default, updated_at::text
       FROM public.sysadmin_workspace_presets
      WHERE user_id = $1
      ORDER BY is_default DESC, preset_key ASC`,
    [auth.userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Array<{
    id: string;
    preset_key: string;
    preset_label: string;
    widget_order: string[];
    hidden_widgets: string[];
    highlighted_widget: string | null;
    is_default: boolean;
    updated_at: string;
  }> }; });

  const presets: WorkspacePreset[] = raw.rows.map((x) => ({
    id: x.id,
    presetKey: x.preset_key,
    presetLabel: x.preset_label,
    widgetOrder: Array.isArray(x.widget_order) ? x.widget_order : [],
    hiddenWidgets: Array.isArray(x.hidden_widgets) ? x.hidden_widgets : [],
    highlightedWidget: x.highlighted_widget,
    isDefault: x.is_default,
    updatedAt: x.updated_at,
  }));

  return ok({ presets, total: presets.length });
}

export interface WorkspacePresetBody {
  presetKey: string;
  presetLabel: string;
  widgetOrder: string[];
  hiddenWidgets?: string[];
  highlightedWidget?: string | null;
  isDefault?: boolean;
}

async function implPost(req: NextRequest, ctx: ApiChainContext<WorkspacePresetBody, AuthContext>) {
  const auth = ctx.auth;
  if (auth.role !== "sysadmin") {
    return fail("FORBIDDEN", "Workspace preset upsert requires the sysadmin role.", 403);
  }
  const body = (await req.json().catch(() => ({}))) as WorkspacePresetBody;
  if (!body.presetKey || !body.presetLabel || !Array.isArray(body.widgetOrder)) {
    return fail("INVALID_BODY", "presetKey, presetLabel, and widgetOrder[] are required.", 400);
  }

  const r = await query<{ id: string }>(
    `INSERT INTO public.sysadmin_workspace_presets
       (user_id, preset_key, preset_label, widget_order, hidden_widgets, highlighted_widget, is_default, updated_at)
     VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7, NOW())
     ON CONFLICT (user_id, preset_key)
     DO UPDATE SET
       preset_label = EXCLUDED.preset_label,
       widget_order = EXCLUDED.widget_order,
       hidden_widgets = EXCLUDED.hidden_widgets,
       highlighted_widget = COALESCE(EXCLUDED.highlighted_widget, public.sysadmin_workspace_presets.highlighted_widget),
       is_default = EXCLUDED.is_default,
       updated_at = NOW()
     RETURNING id`,
    [
      auth.userId,
      body.presetKey,
      body.presetLabel,
      JSON.stringify(body.widgetOrder),
      JSON.stringify(body.hiddenWidgets ?? []),
      body.highlightedWidget ?? null,
      body.isDefault ?? false,
    ],
  ).catch((e) => {
    return fail("DB_ERROR", String(e), 500);
  });

  return ok({ upserted: 1, presetKey: body.presetKey });
}

export const GET = withApiChain(implGet, {
  route: "/api/sysadmin/workspace-presets",
  auth: "user",
  requiredRole: "sysadmin",
});

export const POST = withApiChain(implPost, {
  route: "/api/sysadmin/workspace-presets",
  auth: "user",
  requiredRole: "sysadmin",
});
