import { NextRequest, NextResponse } from "next/server";
import { oauthIssuer } from "@/lib/mcp/oauth/oauth";

const SUPPORTED_SCOPES = [
  "student:academic:read",
  "academic:read",
  "faculty:read",
  "profile:read",
];

export function GET(req: NextRequest) {
  const issuer = oauthIssuer();
  return NextResponse.json({
    resource: `${issuer}/api/mcp`,
    authorization_servers: [issuer],
    scopes_supported: SUPPORTED_SCOPES,
    bearer_methods_supported: ["header"],
  });
}
