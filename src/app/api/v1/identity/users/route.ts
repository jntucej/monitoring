import { NextRequest } from "next/server";
import { UserQuerySchema, CreateUserSchema } from "@/lib/identity/schemas";
import { userService } from "@/lib/identity/services";
import { ok, created, validationError, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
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

export async function POST(req: NextRequest) {
  let body;
  try {
    body = CreateUserSchema.parse(await req.json());
  } catch (e) {
    return validationError("invalid user payload", (e as { issues?: unknown }).issues);
  }
  const user = await userService.create(body, "system");
  return created(user);
}
