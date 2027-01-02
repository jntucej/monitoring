import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/postgres";
import { sha256Base64Url, readOAuthBody } from "@/lib/mcp/oauth/oauth";

export async function POST(req: NextRequest) {
  const body = await readOAuthBody(req);
  const token = body.token ?? "";
  const tokenTypeHint = body.token_type_hint ?? "refresh";

  if (!token) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  const hash = sha256Base64Url(token);
  await query(
    `UPDATE public.external_mcp_oauth_tokens
        SET revoked_at = now()
      WHERE token_hash = $1 AND token_type = $2`,
    [hash, tokenTypeHint],
  );

  return NextResponse.json({}, { status: 200 });
}