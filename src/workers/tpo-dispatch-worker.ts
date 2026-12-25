import { query } from "@/lib/postgres";
import { buildAdapter } from "@/lib/tpo/notifications/channels";

const BACKOFF_MS = [30_000, 120_000, 600_000, 1_800_000]; // exponential backoff
const MAX_ATTEMPTS = 5;

// Structured per-channel delivery using adapters. Tracks SENT vs DELIVERED,
// schedules RETRY_SCHEDULED with backoff, and dead-letters after max attempts.
export async function dispatchRecipient(r: { id: string; campaign_id: string; student_id: string; channel: string; attempts: number }) {
  await query(`UPDATE public.tpo_notification_recipients SET status = 'PROCESSING', attempts = attempts + 1 WHERE id = $1`, [r.id]);

  try {
    const ctx = await query<{
      drive_id: string; job_title: string; company_name: string;
      application_url: string | null; deadline: string | null; package_min: number | null; package_max: number | null; currency: string | null;
    }>(
      `SELECT d.id AS drive_id, d.job_title, c.name AS company_name, d.application_url,
              d.application_deadline::text AS deadline, d.package_min, d.package_max, d.currency
         FROM public.tpo_notification_campaigns c
         JOIN public.tpo_placement_drives d ON d.id = c.drive_id
         JOIN public.tpo_companies c2 ON c2.id = d.company_id
        WHERE c.id = $1`, [r.campaign_id]
    );
    const drive = ctx.rows[0];

    const adapter = buildAdapter(r.channel);
    if (!adapter) {
      await query(`UPDATE public.tpo_notification_recipients SET status='FAILED', last_error='CHANNEL_NOT_SUPPORTED' WHERE id=$1`, [r.id]);
      return;
    }

    const payload = {
      title: `New Placement Opportunity: ${drive.company_name}`,
      body: `${drive.job_title} at ${drive.company_name}. Apply: ${drive.application_url ?? ""}`,
      drive_id: drive.drive_id,
      application_url: drive.application_url,
      deadline: drive.deadline,
      package: drive.package_min && drive.package_max
        ? `${drive.package_min}-${drive.package_max} ${drive.currency ?? "INR"}`
        : undefined,
    };

    const result = await adapter.send(r.student_id, payload);
    if (result.accepted) {
      // SENT = accepted by provider; DELIVERED only if provider confirms.
      await query(
        `UPDATE public.tpo_notification_recipients
            SET status = COALESCE($2,'SENT'), sent_at = COALESCE(sent_at, NOW()), delivered_at = $3, provider_message_id = $4
          WHERE id = $1`,
        [r.id, result.delivered ? "DELIVERED" : "SENT", result.delivered ? new Date() : null, result.providerMessageId ?? null]
      );
    } else if (r.attempts < MAX_ATTEMPTS) {
      const delay = BACKOFF_MS[Math.min(r.attempts - 1, BACKOFF_MS.length - 1)];
      await query(
        `UPDATE public.tpo_notification_recipients
            SET status = 'RETRY_SCHEDULED', last_error = $2,
                next_attempt_at = NOW() + ($3 || ' seconds')::interval
          WHERE id = $1`,
        [r.id, result.error ?? "send failed", delay]
      );
    } else {
      await query(`UPDATE public.tpo_notification_recipients SET status='FAILED', last_error=$2 WHERE id=$1`, [r.id, result.error ?? "max attempts exceeded"]);
    }
  } catch (e) {
    await query(`UPDATE public.tpo_notification_recipients SET status='FAILED', last_error=$1 WHERE id=$2`, [String(e), r.id]);
  }
}

export async function tpoDispatchTick() {
  // Rate limiting: process a bounded batch per tick
  const batch = await query<{ id: string; campaign_id: string; student_id: string; channel: string; attempts: number }>(
    `SELECT id, campaign_id, student_id, channel, attempts FROM public.tpo_notification_recipients
      WHERE (status = 'QUEUED' OR (status='RETRY_SCHEDULED' AND next_attempt_at <= NOW()))
      ORDER BY id LIMIT 50`
  );
  for (const r of batch.rows) await dispatchRecipient(r);
}

if (typeof setInterval !== "undefined" && process.env.TPO_DISPATCH_ENABLED === "true") {
  setInterval(() => { tpoDispatchTick().catch(e => console.error("[tpo-dispatch]", e)); }, 30_000);
}
