import { withIamAuth } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { repos } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const events = await repos.audit.list();
  const e = events.find((x) => x.id === id);
  if (!e) return notFound("event not found");
  return ok(e);
}

export const GET = withIamAuth("view_audit", handleGET);
