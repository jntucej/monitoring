// src/app/api/admin/sessions/route.ts
// GET /api/admin/sessions — active session roster + aggregate infographics.
//
// Response shape is backward compatible:
//   { success: true, data: ActiveSession[], meta: {...} }
// Consumers that only read `data` (admin/access, profile, modules overview)
// keep working; the sysadmin Active Sessions console reads `meta` for the KPI
// strip and the role / device / browser / OS / age charts.
//
// Latitude/longitude are resolved lazily by /api/admin/sessions/geo so this
// list stays fast and never blocks on an external provider.

import { NextRequest, NextResponse } from "next/server";

import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { extractClientIp } from "@/lib/rate-limit";

interface SessionRow {
  id: string;
  user_id: string;
  refresh_hash: string | null;
  expires_at: string;
  last_seen_at: string | null;
  created_at: string | null;
  ip_address: string | null;
  user_agent: string | null;
  name: string;
  email: string;
  role: string;
  status: string;
  location: unknown;
}

interface EnrichedSession {
  sessionId: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  status: string;
  sessionTokenTruncated: string;
  lastActive: string;
  createdAt: string | null;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  browser: string;
  os: string;
  device: string;
  location: unknown;
  ageMinutes: number;
  expiresInMinutes: number;
}

function parseUserAgent(ua: string | null | undefined): {
  browser: string;
  os: string;
  device: string;
} {
  const s = (ua ?? "").toLowerCase();
  const browser =
    s.includes("edg/") ? "Edge"
    : s.includes("opr/") || s.includes("opera") ? "Opera"
    : s.includes("firefox") ? "Firefox"
    : s.includes("chrome/") || s.includes("crios") ? "Chrome"
    : s.includes("safari/") ? "Safari"
    : s.includes("curl") || s.includes("wget") ? "CLI"
    : ua ? "Other" : "Unknown";

  const os =
    s.includes("windows") ? "Windows"
    : s.includes("android") ? "Android"
    : s.includes("iphone") || s.includes("ipad") || s.includes("ios") ? "iOS"
    : s.includes("mac os") || s.includes("macintosh") ? "macOS"
    : s.includes("linux") ? "Linux"
    : ua ? "Other" : "Unknown";

  const device =
    /ipad|tablet/.test(s) ? "Tablet"
    : /mobile|android|iphone|ipod/.test(s) ? "Mobile"
    : ua ? "Desktop" : "Unknown";

  return { browser, os, device };
}

function bucketBy<T extends string>(values: T[]): Record<string, number> {
  return values.reduce<Record<string, number>>((acc, v) => {
    acc[v] = (acc[v] ?? 0) + 1;
    return acc;
  }, {});
}

function ageBucket(minutes: number): string {
  if (minutes < 60) return "< 1h";
  if (minutes < 6 * 60) return "1–6h";
  if (minutes < 24 * 60) return "6–24h";
  if (minutes < 7 * 24 * 60) return "1–7d";
  return "> 7d";
}

function expiryBucket(minutes: number): string {
  if (minutes <= 0) return "Expired";
  if (minutes < 60) return "< 1h";
  if (minutes < 24 * 60) return "1–24h";
  if (minutes < 7 * 24 * 60) return "1–7d";
  return "> 7d";
}

async function handleGet(req: NextRequest) {
  try {
    const { rows: sessions } = await query<SessionRow>(
      `SELECT s.id, s.user_id, s.refresh_hash, s.expires_at, s.last_seen_at,
              s.created_at,
              COALESCE(
                NULLIF(s.ip_address, ''),
                (
                  SELECT al.ip_address
                    FROM audit_logs al
                   WHERE al.user_id = s.user_id
                     AND al.ip_address IS NOT NULL
                   ORDER BY al.timestamp DESC
                   LIMIT 1
                )
              ) AS ip_address,
              COALESCE(
                NULLIF(s.user_agent, ''),
                (
                  SELECT al.user_agent
                    FROM audit_logs al
                   WHERE al.user_id = s.user_id
                     AND al.user_agent IS NOT NULL
                   ORDER BY al.timestamp DESC
                   LIMIT 1
                )
              ) AS user_agent,
              u.name, u.email, u.role, u.status,
              (to_jsonb(s) -> 'location') AS location
         FROM sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.revoked_at IS NULL
          AND s.expires_at > NOW()
        ORDER BY s.last_seen_at DESC NULLS LAST
        LIMIT 500`,
    );

    const now = Date.now();
    const enriched: EnrichedSession[] = sessions.map((s) => {
      const ua = parseUserAgent(s.user_agent);
      const created = s.created_at ? new Date(s.created_at).getTime() : now;
      const expires = new Date(s.expires_at).getTime();
      return {
        sessionId: s.id,
        userId: s.user_id,
        name: s.name,
        email: s.email,
        role: s.role,
        status: s.status,
        sessionTokenTruncated: s.refresh_hash
          ? `${s.refresh_hash.slice(0, 10)}...${s.refresh_hash.slice(-6)}`
          : "ACTIVE",
        lastActive: s.last_seen_at || s.expires_at,
        createdAt: s.created_at,
        expiresAt: s.expires_at,
        ipAddress: s.ip_address,
        userAgent: s.user_agent,
        browser: ua.browser,
        os: ua.os,
        device: ua.device,
        location: s.location ?? null,
        ageMinutes: Math.max(0, Math.round((now - created) / 60000)),
        expiresInMinutes: Math.round((expires - now) / 60000),
      };
    });

    const uniqueUsers = new Set(enriched.map((s) => s.userId)).size;
    const locationsResolved = enriched.filter(
      (s) =>
        s.location != null &&
        typeof s.location === "object" &&
        (s.location as { lat?: unknown }).lat != null,
    ).length;
    const expiringSoon = enriched.filter(
      (s) => s.expiresInMinutes > 0 && s.expiresInMinutes <= 24 * 60,
    ).length;
    const ipCounts = enriched.reduce<Record<string, number>>((acc, s) => {
      const ip = s.ipAddress ?? "unknown";
      acc[ip] = (acc[ip] ?? 0) + 1;
      return acc;
    }, {});
    const topIps = Object.entries(ipCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([ip, count]) => ({ ip, count }));

    // Last-seen distribution over the previous 24 hours, oldest → newest.
    const hours = Array.from({ length: 24 }, () => 0);
    for (const s of enriched) {
      const t = new Date(s.lastActive).getTime();
      const diffH = Math.floor((now - t) / 3_600_000);
      if (diffH >= 0 && diffH < 24) hours[23 - diffH] += 1;
    }

    const meta = {
      total: enriched.length,
      uniqueUsers,
      multiSessionUsers: uniqueUsers > 0 ? Math.max(0, enriched.length - uniqueUsers) : 0,
      roles: Object.keys(bucketBy(enriched.map((s) => s.role))).length,
      byRole: bucketBy(enriched.map((s) => s.role || "unknown")),
      byStatus: bucketBy(enriched.map((s) => s.status || "unknown")),
      byDevice: bucketBy(enriched.map((s) => s.device)),
      byBrowser: bucketBy(enriched.map((s) => s.browser)),
      byOs: bucketBy(enriched.map((s) => s.os)),
      byAge: bucketBy(enriched.map((s) => ageBucket(s.ageMinutes))),
      byExpiry: bucketBy(enriched.map((s) => expiryBucket(s.expiresInMinutes))),
      expiringSoon,
      locationsResolved,
      topIps,
      lastSeenLast24h: hours,
      generatedAt: new Date().toISOString(),
      requesterIp: extractClientIp(req),
    };

    return NextResponse.json({ success: true, data: enriched, meta });
  } catch (err) {
    console.error("admin/sessions GET error:", err);
    // Keep the legacy contract: a read failure returns an empty roster rather
    // than blanking the console. `meta` mirrors the empty state.
    return NextResponse.json({
      success: true,
      data: [],
      meta: {
        total: 0,
        uniqueUsers: 0,
        multiSessionUsers: 0,
        roles: 0,
        byRole: {},
        byStatus: {},
        byDevice: {},
        byBrowser: {},
        byOs: {},
        byAge: {},
        byExpiry: {},
        expiringSoon: 0,
        locationsResolved: 0,
        topIps: [],
        lastSeenLast24h: Array.from({ length: 24 }, () => 0),
        generatedAt: new Date().toISOString(),
        requesterIp: null,
      },
    });
  }
}

export const GET = withAuthorization(handleGet, { requiredRole: ["admin", "sysadmin"] });
