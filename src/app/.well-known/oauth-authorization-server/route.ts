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
    issuer,
    authorization_endpoint: `${issuer}/api/oauth/authorize`,
    token_endpoint: `${issuer}/api/oauth/token`,
    registration_endpoint: `${issuer}/api/oauth/register`,
    revocation_endpoint: `${issuer}/api/oauth/revoke`,
    response_types_supported: ["code"],
    code_challenge_methods_supported: ["S256"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: SUPPORTED_SCOPES,
  });
}
