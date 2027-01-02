import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

const DEFAULTS = {
  responseStyle: "concise",
  showToolDetails: false,
};

async function getPreferences(userId: string) {
  const { rows } = await query<{
    response_style: string;
    show_tool_details: boolean;
  }>(
    `SELECT response_style, show_tool_details
       FROM public.external_mcp_agent_preferences
      WHERE user_id = $1::uuid`,
    [userId],
  );
  return rows[0]
    ? {
        responseStyle: rows[0].response_style,
        showToolDetails: rows[0].show_tool_details,
      }
    : DEFAULTS;
}

async function handler(
  req: NextRequest,
  ctx: { auth: import("@/lib/authContext").AuthContext },
) {
  return ok({ preferences: await getPreferences(ctx.auth.userId) });
}

async function updateHandler(
  req: NextRequest,
  ctx: { auth: import("@/lib/authContext").AuthContext },
) {
  const body = await req.json().catch(() => ({}));
  const responseStyle = String(
    body?.responseStyle ?? body?.response_style ?? DEFAULTS.responseStyle,
  );
  const rawShowToolDetails = body?.showToolDetails ?? body?.show_tool_details;
  if (
    rawShowToolDetails !== undefined &&
    typeof rawShowToolDetails !== "boolean" &&
    rawShowToolDetails !== "true" &&
    rawShowToolDetails !== "false"
  ) {
    return fail("VALIDATION_ERROR", "showToolDetails must be a boolean", 400);
  }
  const showToolDetails =
    typeof rawShowToolDetails === "boolean"
      ? rawShowToolDetails
      : rawShowToolDetails === "true"
        ? true
        : DEFAULTS.showToolDetails;

  if (!["concise", "detailed"].includes(responseStyle)) {
    return fail(
      "VALIDATION_ERROR",
      "responseStyle must be concise or detailed",
      400,
    );
  }

  await query(
    `INSERT INTO public.external_mcp_agent_preferences
      (user_id, response_style, show_tool_details)
     VALUES ($1::uuid, $2, $3)
     ON CONFLICT (user_id) DO UPDATE
       SET response_style = EXCLUDED.response_style,
           show_tool_details = EXCLUDED.show_tool_details,
           updated_at = now()`,
    [ctx.auth.userId, responseStyle, showToolDetails],
  );

  return ok({ preferences: { responseStyle, showToolDetails } });
}

export const GET = withAuthorization(handler);
export const PUT = withMutationGuard(withAuthorization(updateHandler));
