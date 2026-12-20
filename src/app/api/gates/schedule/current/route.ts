/* eslint-disable @typescript-eslint/no-explicit-any */
 
 
import { errMsg } from "@/lib/err-msg";
import { NextResponse } from "next/server";
import { getSupabaseServiceClient } from "@/lib/dbClient";

import { withAuthorization } from "@/middleware/authorization";
async function handleGet() {
  try {
    const supabase = getSupabaseServiceClient();
    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];
    const dayOfWeek = now.getDay();
    const currentTimeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    // Holidays live in schedule_exceptions (override_mode='holiday'). A campus
    // holiday (target_id 'all') restricts every gate; gate-scoped rows only
    // matter once a gate id is known. Check both the legacy location_holidays table
    // and the canonical schedule_exceptions store.
    const { data: holidays } = await supabase.from("location_holidays").select("*").eq("date", todayStr);
    if (holidays && holidays.length > 0) {
      return NextResponse.json({
        success: true,
        data: {
          isRestricted: true,
          reason: `Holiday Restriction (${holidays[0].name})`,
          currentRule: holidays[0],
          timestamp: now.toISOString(),
        },
      });
    }

    const { data: campusHolidays } = await supabase
      .from("schedule_exceptions")
      .select("*")
      .eq("exception_date", todayStr)
      .eq("override_mode", "holiday")
      .eq("target_type", "campus");
    if (campusHolidays && campusHolidays.length > 0) {
      return NextResponse.json({
        success: true,
        data: {
          isRestricted: true,
          reason: `Holiday Restriction (${campusHolidays[0].reason})`,
          currentRule: campusHolidays[0],
          timestamp: now.toISOString(),
        },
      });
    }

    const { data: rules } = await supabase
      .from("location_access_rules")
      .select("*")
      .eq("is_active", true)
      .order("priority", { ascending: false });

    let isRestricted = false;
    let appliedRule: any = null;

    if (rules && rules.length > 0) {
      for (const rule of rules) {
        const days = Array.isArray(rule.days_of_week) ? rule.days_of_week : JSON.parse(rule.days_of_week || "[]");
        if (days.includes(dayOfWeek)) {
          if (currentTimeStr >= rule.start_time && currentTimeStr <= rule.end_time) {
            appliedRule = rule;
            if (rule.action === "restrict") isRestricted = true;
            break;
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        isRestricted,
        reason: isRestricted ? `Restricted by rule: ${appliedRule?.rule_name || "Night Curfew"}` : "Gate open per standard operating hours",
        appliedRule,
        timestamp: now.toISOString(),
      },
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: { code: "SERVER_ERROR", message: errMsg(error) } }, { status: 500 });
  }
}

export const GET = withAuthorization(handleGet);
