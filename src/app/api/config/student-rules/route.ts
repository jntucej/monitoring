import { errMsg } from "@/lib/err-msg";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import { withRateLimit } from "@/lib/rate-limit";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

const DEFAULT_STUDENT_RULES = {
  curfew: {
    weekdayCurfew: "21:30",
    weekendCurfew: "22:00",
    morningEarliestExit: "06:00",
    lateEntryGraceMinutes: 15,
  },
  quotas: {
    maxDailyOutingsPerWeek: 4,
    maxHomeVisitsPerMonth: 2,
    maxOverdueGraceHours: 2,
  },
  approvals: {
    dayPassRequiresWarden: true,
    nightPassRequiresParentConsent: true,
    emergencyExitBypassesApproval: true,
  },
  notifications: {
    notifyParentOnExit: true,
    notifyParentOnEntry: true,
    notifyWardenOnLateReturn: true,
  },
};

async function handleGet(_req: NextRequest) {
  try {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("system_config")
      .select("*")
      .eq("key", "student_rules")
      .maybeSingle();

    const rawVal = data?.value ?? data?.data;
    if (error) {
      return NextResponse.json(
        { success: false, error: { code: "DB_ERROR", message: errMsg(error) } },
        { status: 500 },
      );
    }
    if (!rawVal) {
      return NextResponse.json({
        success: true,
        data: DEFAULT_STUDENT_RULES,
      });
    }

    const rules = typeof rawVal === "string" ? JSON.parse(rawVal) : rawVal;
    return NextResponse.json({
      success: true,
      data: { ...DEFAULT_STUDENT_RULES, ...rules },
    });
  } catch (error) {
    console.error("[API] Error fetching student rules:", error);
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: errMsg(error) } },
      { status: 500 },
    );
  }
}

async function handlePost(req: NextRequest, context?: { auth?: AuthContext }) {
  try {
    const auth = context?.auth;
    const body = await req.json();
    const supabase = getSupabaseServiceClient();

    const { error } = await supabase
      .from("system_config")
      .upsert({
        key: "student_rules",
        value: body,
        data: body,
        updated_at: new Date().toISOString(),
      }, { onConflict: "key" });

    if (error) {
      return NextResponse.json(
        { success: false, error: { code: "DB_ERROR", message: errMsg(error) } },
        { status: 500 }
      );
    }

    if (auth) {
      await addAudit({
        action: "UPDATE_STUDENT_RULES",
        userId: auth.userId,
        userName: auth.loginIdentifier || "Admin",
        role: auth.role,
        details: "Campus student entry/exit rules and curfew policies updated",
      });
    }

    return NextResponse.json({
      success: true,
      data: body,
      message: "Student rules updated successfully",
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: errMsg(error) } },
      { status: 500 }
    );
  }
}

export const GET = withRateLimit(handleGet, { maxRequests: 100, windowMs: 60_000 });
export const POST = withMutationGuard(handlePost, {requiredRole: ["admin", "sysadmin"]});

export const PUT = withMutationGuard(handlePost, {requiredRole: ["admin", "sysadmin"]});
