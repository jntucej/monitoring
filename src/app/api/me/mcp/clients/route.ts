import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { handleGet, handlePost } from "@/app/api/profile/mcp/clients/route";

export const GET = withAuthorization((req, ctx) => handleGet(req, ctx));
export const POST = withAuthorization((req, ctx) => handlePost(req, ctx));