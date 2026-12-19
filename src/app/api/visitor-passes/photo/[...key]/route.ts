import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { s3GetObject, isS3Configured } from "@/lib/s3-storage";
import { promises as fs } from "fs";
import type { AuthContext } from "@/lib/authContext";

function getKey(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const photoIdx = segments.indexOf("photo");
  return photoIdx >= 0 ? segments.slice(photoIdx + 1).join("/") : "";
}

async function handleGet(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  const key = getKey(req);
  if (!key) return new Response("Not found", { status: 404 });

  // Verify the pass exists and the operator can view it.
  const { rows: passes } = await query<{ id: string; location_id: string; visitor_photo_url: string }>(
    "SELECT id, location_id, visitor_photo_url FROM public.visitor_passes WHERE visitor_photo_url = $1 LIMIT 1",
    [key.startsWith("s3://") ? key : key],
  );
  if (!passes[0]) return new Response("Not found", { status: 404 });

  if (auth.role !== "sysadmin" && auth.role !== "admin") {
    const { rows: users } = await query<{ location_id: string }>(
      "SELECT location_id FROM public.users WHERE id = $1",
      [auth.userId],
    );
    if (!users[0] || users[0].location_id !== passes[0].location_id) {
      return new Response("Forbidden", { status: 403 });
    }
  }

  let buffer: Buffer;
  let contentType = "application/octet-stream";

  if (isS3Configured() && key.startsWith("s3://")) {
    const s3Key = key.split("/").slice(3).join("/");
    const obj = await s3GetObject(s3Key);
    if (!obj) return new Response("Not found", { status: 404 });
    buffer = obj;
    const ext = s3Key.split(".").pop() ?? "";
    contentType = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  } else {
    try {
      buffer = Buffer.from(await fs.readFile(key));
      const ext = key.split(".").pop() ?? "";
      contentType = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
    } catch {
      return new Response("Not found", { status: 404 });
    }
  }

  const uint8 = new Uint8Array(buffer.length);
  uint8.set(buffer);
  const body = new Blob([uint8], { type: contentType });
  return new Response(body, {
    headers: { "Cache-Control": "public, max-age=86400" },
  });
}

export const GET = withAuthorization(handleGet);
