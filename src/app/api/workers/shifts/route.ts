import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { getIstDateString } from "@/server/policy/dates";

function istMinutesOfDay(ts: string | number | Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ts));
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

async function handleGet(_req: NextRequest) {
  try {
    const service = getSupabaseServiceClient();
    // Campus operating day boundary (IST midnight), not server local midnight.
    const todayStart = new Date(`${getIstDateString()}T00:00:00+05:30`);

    const [workersRes, logsRes] = await Promise.all([
      // Only ACTIVE worker accounts are on the shift roster. Suspended/
      // locked/disabled/deprovisioned accounts remain visible in the
      // canonical people counts, not as active shift-tracker roster rows.
      service.from('users').select('*').eq('role', 'worker').eq('status', 'ACTIVE'),
      service.from('movement_logs').select('*').gte('timestamp', todayStart.toISOString())
    ]);

    type WorkerRow = {
      id: string;
      name?: string | null;
      full_name?: string | null;
      unique_id?: string | null;
      department_id?: string | null;
    };
    type LogRow = {
      user_id: string;
      direction: string;
      timestamp: string;
      location_id?: string | null;
    };
    type ShiftEntry = {
      status: string;
      checkIn: string | null;
      shiftAdherence: string;
    };
    const workers = (workersRes.data as unknown) as WorkerRow[];
    const logs = (logsRes.data as unknown) as LogRow[];

    const shifts: ShiftEntry[] = workers.map((w) => {
      const wLogs = logs.filter((l) => l.user_id === w.id);
      const firstIn = wLogs.find((l) => l.direction === "IN");
      const lastOut = [...wLogs].reverse().find((l) => l.direction === "OUT");

      const isOnShift = !!firstIn && !lastOut;
      // Scheduled shift starts 08:00 IST.
      const isLate = !!firstIn && istMinutesOfDay(firstIn.timestamp) > 8 * 60;

      let hoursLogged = 0;
      if (firstIn) {
        const outTime = lastOut ? new Date(lastOut.timestamp).getTime() : new Date().getTime();
        hoursLogged = Math.max(0, outTime - new Date(firstIn.timestamp).getTime()) / (1000 * 60 * 60);
      }

      return {
        id: `shift-${w.id}`,
        workerName: w.name || w.full_name || "Unknown Worker",
        workerId: w.unique_id,
        contractor: w.department_id || "Internal", // Fallback to department or internal
        scheduledShift: "08:00 - 16:00",
        checkIn: firstIn ? new Date(firstIn.timestamp).toLocaleTimeString("en-US", { hour: '2-digit', minute: '2-digit', timeZone: "Asia/Kolkata" }) : null,
        checkOut: lastOut ? new Date(lastOut.timestamp).toLocaleTimeString("en-US", { hour: '2-digit', minute: '2-digit', timeZone: "Asia/Kolkata" }) : null,
        status: isOnShift ? "on_shift" : "off_shift",
        gate: firstIn?.location_id || "Main Gate",
        shiftAdherence: isLate ? "late" : "on_time",
        hoursLogged: parseFloat(hoursLogged.toFixed(1)),
      };
    });

    // Canonical split: totalActive = ACTIVE worker roster; onShift = currently
    // checked in; offShift = active roster not on shift. Adherence is computed
    // only over workers who actually checked in (absent workers are not
    // silently counted as adherent).
    const totalActive = shifts.length;
    const onShift = shifts.filter((s) => s.status === "on_shift").length;
    const checkedIn = shifts.filter((s) => s.checkIn).length;
    const lateArrivals = shifts.filter(
      (s) => s.checkIn && s.shiftAdherence === "late"
    ).length;
    const offShift = totalActive - onShift;
    const onTimeArrivals = checkedIn - lateArrivals;
    const shiftAdherenceRate =
      checkedIn > 0 ? Math.round((onTimeArrivals / checkedIn) * 100) : 0;

    return NextResponse.json({
      success: true,
      shifts,
      summary: {
        totalActive,
        onShift,
        lateArrivals,
        offShift,
        shiftAdherenceRate,
      },
    });
  } catch (error) {
    console.error("Error in worker shifts route:", error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to load worker shifts' } },
      { status: 500 }
    );
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/workers/shifts",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "caretaker", "supervisor"],
  rateLimit: { keyPrefix: "worker_shifts", maxRequests: 60 },
});