// Shared shapes for the sysadmin Active Sessions console.

export interface ActiveSession {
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
  location: SessionGeo | null;
  ageMinutes: number;
  expiresInMinutes: number;
}

export interface SessionGeo {
  resolved: boolean;
  ip: string;
  city: string | null;
  region: string | null;
  country: string | null;
  countryCode: string | null;
  lat: number | null;
  lng: number | null;
  isp: string | null;
  timezone: string | null;
  source: string;
  private: boolean;
  resolvedAt: string;
}

export interface SessionMeta {
  total: number;
  uniqueUsers: number;
  multiSessionUsers: number;
  roles: number;
  byRole: Record<string, number>;
  byStatus: Record<string, number>;
  byDevice: Record<string, number>;
  byBrowser: Record<string, number>;
  byOs: Record<string, number>;
  byAge: Record<string, number>;
  byExpiry: Record<string, number>;
  expiringSoon: number;
  locationsResolved: number;
  topIps: Array<{ ip: string; count: number }>;
  lastSeenLast24h: number[];
  generatedAt: string;
  requesterIp: string | null;
}

export interface SessionsResponse {
  success: boolean;
  data: ActiveSession[];
  meta: SessionMeta;
}

/** One client-IP row from GET /api/admin/sessions/locations. */
export interface SessionFootprint {
  ip_address: string;
  sessions: number;
  users: number;
  last_seen: string | null;
  first_seen: string | null;
  sample_users: string[] | null;
  user_agent: string | null;
  location: SessionGeo | null;
}

export interface SessionFootprintsResponse {
  success: boolean;
  data: {
    locations: SessionFootprint[];
    summary: {
      uniqueIps: number;
      unknownIps: number;
      resolved: number;
      unresolved: number;
      totalSessions: number;
      totalUsers: number;
      generatedAt: string;
    };
  };
}
