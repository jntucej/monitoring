// src/lib/attendance/api.ts
// Client-side fetch helpers for the unified attendance module.
// Uses the existing authFetch (JWT + session headers) — no new auth plumbing.

import { authFetch } from "@/lib/utils";
import type {
  ActivityResponse,
  CalendarResponse,
  RosterResponse,
  SummaryResponse,
} from "@/lib/attendance/types";

async function getJson<T>(path: string): Promise<T | null> {
  const res = await authFetch(path, { cache: "no-store" });
  if (!res.ok) return null;
  const json = (await res.json().catch(() => null)) as
    | { success: boolean; data: T }
    | null;
  if (!json || json.success === false) return null;
  return json.data;
}

export function fetchAttendanceSummary(params?: {
  date?: string;
  memberType?: string;
}): Promise<SummaryResponse | null> {
  const qs = new URLSearchParams();
  if (params?.date) qs.set("date", params.date);
  if (params?.memberType) qs.set("memberType", params.memberType);
  const suffix = qs.size > 0 ? `?${qs.toString()}` : "";
  return getJson<SummaryResponse>(`/api/admin/attendance/summary${suffix}`);
}

export function fetchAttendanceCalendar(params?: {
  month?: string;
  memberType?: string;
}): Promise<CalendarResponse | null> {
  const qs = new URLSearchParams();
  if (params?.month) qs.set("month", params.month);
  if (params?.memberType) qs.set("memberType", params.memberType);
  const suffix = qs.size > 0 ? `?${qs.toString()}` : "";
  return getJson<CalendarResponse>(`/api/admin/attendance/calendar${suffix}`);
}

export function fetchAttendanceRoster(params?: {
  date?: string;
  memberType?: string;
  category?: string;
  search?: string;
  status?: string;
  department?: string;
  page?: number;
  limit?: number;
}): Promise<RosterResponse | null> {
  const qs = new URLSearchParams();
  if (params?.date) qs.set("date", params.date);
  if (params?.memberType) qs.set("memberType", params.memberType);
  if (params?.category) qs.set("category", params.category);
  if (params?.search) qs.set("search", params.search);
  if (params?.status) qs.set("status", params.status);
  if (params?.department) qs.set("department", params.department);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.size > 0 ? `?${qs.toString()}` : "";
  return getJson<RosterResponse>(`/api/admin/attendance/roster${suffix}`);
}

export function fetchAttendanceActivity(params?: {
  memberId?: string;
  year?: number;
}): Promise<ActivityResponse | null> {
  const qs = new URLSearchParams();
  if (params?.memberId) qs.set("memberId", params.memberId);
  if (params?.year) qs.set("year", String(params.year));
  const suffix = qs.size > 0 ? `?${qs.toString()}` : "";
  return getJson<ActivityResponse>(`/api/admin/attendance/activity${suffix}`);
}
