// src/app/api/sysadmin/brainstorm/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// Server-side persistence for the CEJ Studio Brainstorm Canvas.
//
// GET  /api/sysadmin/brainstorm — load the saved studio board (or `null` when
//   nothing has been saved yet — never a fabricated starter board).
// PUT  /api/sysadmin/brainstorm — save the whole board (nodes/edges/activity).
//
// Gated sysadmin+admin. The GET is read-only; PUT goes through the standard
// withApiChain CSRF + rate-limit + Zod body validation path.
// A DB failure is surfaced as an error response, never degraded to an empty
// board (which would silently overwrite the saved canvas on the next save).
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest } from "next/server";
import { z } from "zod";
import type { QueryResultRow } from "pg";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { recordMutationAudit } from "@/middleware/entityAuthorization";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";
import {
  recordStudioSseEvent,
  persistStudioEvent,
} from "@/lib/studio/studioEvents";

const BOARD_KEY = "cejos-studio-default";
const DEFAULT_TITLE = "CEJ Studio Board";

const BoardNodeSchema = z
  .object({
    id: z.string().min(1).max(120),
    type: z.string().min(1).max(40).optional(),
    position: z
      .object({ x: z.number(), y: z.number() })
      .passthrough()
      .optional(),
    data: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

const BoardEdgeSchema = z
  .object({
    id: z.string().min(1).max(120),
    source: z.string().min(1).max(120),
    target: z.string().min(1).max(120),
  })
  .passthrough();

const ActivitySchema = z
  .object({
    id: z.string().min(1).max(120),
    time: z.string().max(40),
    text: z.string().max(500),
  })
  .passthrough();

const PutBoardSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  nodes: z.array(BoardNodeSchema).max(500),
  edges: z.array(BoardEdgeSchema).max(1000),
  activity: z.array(ActivitySchema).max(40).optional(),
  /**
   * Optimistic-concurrency token. The client sends the `version` it last read.
   * The upsert only applies when the stored version matches. `-1` is the
   * explicit "force overwrite" sentinel (used only from the Overwrite UI).
   */
  expectedVersion: z.number().int().min(-1).default(0),
});

type PutBoardBody = z.infer<typeof PutBoardSchema>;

interface BoardRow extends QueryResultRow {
  board_key: string;
  title: string;
  version: number;
  nodes: unknown;
  edges: unknown;
  activity: unknown;
  updated_by: string | null;
  updated_at: string;
}

function parseJsonArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function serializeRow(row: BoardRow) {
  return {
    boardKey: row.board_key,
    title: row.title,
    version: typeof row.version === "number" ? row.version : 0,
    nodes: parseJsonArray(row.nodes),
    edges: parseJsonArray(row.edges),
    activity: parseJsonArray(row.activity),
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  };
}

const BOARD_SELECT = `
  SELECT board_key, title, version, nodes, edges, activity,
         updated_by::text AS updated_by, updated_at::text AS updated_at
    FROM public.brainstorm_boards
   WHERE board_key = $1
`;

async function implGet(_req: NextRequest, _ctx: ApiChainContext<unknown, AuthContext>) {
  try {
    const res = await query<BoardRow>(BOARD_SELECT, [BOARD_KEY]);
    const row = res.rows[0];
    return ok({ board: row ? serializeRow(row) : null });
  } catch (err) {
    log.error({ msg: "sysadmin.brainstorm.load.failed", err: String(err) });
    return fail(
      "BOARD_UNAVAILABLE",
      "The saved brainstorm board could not be loaded. Nothing was overwritten.",
      503
    );
  }
}

async function implPut(
  _req: NextRequest,
  ctx: ApiChainContext<PutBoardBody, AuthContext>
) {
  const body = ctx.body;
  const title = body.title ?? DEFAULT_TITLE;
  const activity = body.activity ?? [];
  const expectedVersion = body.expectedVersion;
  const force = expectedVersion === -1;

  try {
    // Optimistic concurrency: the upsert only applies when the stored version
    // equals `expectedVersion`. A concurrent save that already advanced the
    // version makes the WHERE match zero rows → we surface 409 instead of
    // silently clobbering the newer board. `force` (-1) skips the guard and is
    // reserved for an explicit user-confirmed overwrite.
    const res = await query<BoardRow>(
      `INSERT INTO public.brainstorm_boards
         (board_key, title, version, nodes, edges, activity, updated_by, updated_at)
       VALUES ($1, $2, 1, $3::jsonb, $4::jsonb, $5::jsonb, $6, NOW())
       ON CONFLICT (board_key) DO UPDATE
         SET title      = EXCLUDED.title,
             version    = public.brainstorm_boards.version + 1,
             nodes      = EXCLUDED.nodes,
             edges      = EXCLUDED.edges,
             activity   = EXCLUDED.activity,
             updated_by = EXCLUDED.updated_by,
             updated_at = NOW()
         WHERE ($7::boolean) OR (public.brainstorm_boards.version = $8::int)
       RETURNING board_key, title, version, nodes, edges, activity,
                 updated_by::text AS updated_by, updated_at::text AS updated_at`,
      [
        BOARD_KEY,
        title,
        JSON.stringify(body.nodes),
        JSON.stringify(body.edges),
        JSON.stringify(activity),
        ctx.auth.userId,
        force,
        expectedVersion,
      ]
    );
    const row = res.rows[0];

    if (!row) {
      // Stale write rejected. Read the current server version so the client
      // can offer an accurate Reload / Overwrite decision.
      const current = await query<BoardRow>(BOARD_SELECT, [BOARD_KEY]);
      const serverVersion = current.rows[0]
        ? (typeof current.rows[0].version === "number"
            ? current.rows[0].version
            : 0)
        : 0;
      return fail(
        "BOARD_CONFLICT",
        "The board was updated by another administrator. Reload to see the latest version, or overwrite with your changes.",
        409,
        { serverVersion }
      );
    }

    await recordMutationAudit({
      actorId: ctx.auth.userId,
      roleContext: ctx.auth.role,
      action: "brainstorm.board.save",
      resource: "brainstorm_boards",
      resourceId: BOARD_KEY,
      afterState: {
        title,
        version: typeof row.version === "number" ? row.version : 0,
        nodeCount: body.nodes.length,
        edgeCount: body.edges.length,
        activityCount: activity.length,
        forced: force,
      },
    });

    // Cross-workspace event (Workstream C): a board save is a notification
    // that the board read model changed — it does NOT grant any action.
    const newVersion = typeof row.version === "number" ? row.version : 0;
    const event = {
      id: crypto.randomUUID(),
      type: "brainstorm.board.updated",
      schemaVersion: 1,
      timestamp: new Date().toISOString(),
      source: `sysadmin:${ctx.auth.userId}`,
      entityId: BOARD_KEY,
      correlationId: String(ctx.auth.userId),
      payload: { version: newVersion, nodeCount: body.nodes.length, forced: force },
      provenance: "brainstorm.put",
    };
    recordStudioSseEvent(event as never);
    // Idempotent persistence (dedup on event id) — fire-and-forget; a failure
    // here must not roll back the successful board save.
    void persistStudioEvent(event as never, event.id).catch(() => {});

    return ok({ board: serializeRow(row) });
  } catch (err) {
    log.error({ msg: "sysadmin.brainstorm.save.failed", err: String(err) });
    return fail(
      "BOARD_SAVE_FAILED",
      "The brainstorm board could not be saved. Please retry.",
      503
    );
  }
}

export const GET = withApiChain(implGet, {
  route: "/api/sysadmin/brainstorm",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "sysadmin_brainstorm_get", maxRequests: 120 },
});

export const PUT = withApiChain(implPut, {
  route: "/api/sysadmin/brainstorm",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  bodySchema: PutBoardSchema,
  maxBodyBytes: 2 * 1024 * 1024,
  rateLimit: { keyPrefix: "sysadmin_brainstorm_put", maxRequests: 120 },
});
