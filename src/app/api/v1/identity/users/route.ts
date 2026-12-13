import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import type { IamActor, IamRouteContext } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { UserQuerySchema, CreateUserSchema } from "@/lib/identity/schemas";
import { userService } from "@/lib/identity/services";
import { ok, created, validationError, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET(req: NextRequest) {
  const qs = req.nextUrl.searchParams;
  const parsed = UserQuerySchema.parse({
    q: qs.get("q") ?? undefined,
    role: qs.get("role") ?? undefined,
    department: qs.get("department") ?? undefined,
    status: qs.get("status") ?? undefined,
    page: qs.get("page") ?? "1",
    limit: qs.get("limit") ?? "50",
    sort: qs.get("sort") ?? "name",
    order: qs.get("order") ?? "asc",
  });
  const result = await userService.list(parsed);
  return ok(result, 200);
}

async function handlePOST(req: NextRequest, _ctx: IamRouteContext<Record<string, never>>, actor: IamActor) {
  let body;
  try {
    body = CreateUserSchema.parse(await req.json());
  } catch (e) {
    return validationError("invalid user payload", (e as { issues?: unknown }).issues);
  }
  const user = await userService.create(body, actor.userId);
  return created(user);
}

export const GET = withIamAuth("view_users", handleGET);
export const POST = withIamMutation("provision_users", handlePOST);
