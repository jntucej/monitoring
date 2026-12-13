import { NextRequest } from "next/server";
import { LinkIdentitySchema } from "@/lib/identity/schemas";
import { userService } from "@/lib/identity/services";
import { ok, validationError, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body;
  try {
    body = LinkIdentitySchema.parse(await req.json());
  } catch (e) {
    return validationError("invalid link payload", (e as { issues?: unknown }).issues);
  }
  const identity = await userService.linkIdentity(id, body, "system");
  if (!identity) return notFound("user not found");
  return ok(identity);
}
