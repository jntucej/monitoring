-- 006_catalog_face_time_policies.sql
-- Catalog table for face-time policies (companion to 003_face_time_and_reconciliation.sql).
-- The API at GET /api/config/catalog reads from here with hardcoded fallback defaults.
-- This migration makes the table canonical for the cron sweep + workers.

CREATE TABLE IF NOT EXISTS public.catalog_face_time_policies (
  record jsonb PRIMARY KEY,
  is_active boolean NOT NULL DEFAULT true
);

-- Seed the 5 canonical candidate-type policies (mirrors the API fallback defaults).
INSERT INTO public.catalog_face_time_policies (record, is_active) VALUES
  ('{"candidateType":"STUDENT","expectedDailyMins":480,"expectedWeeklyMins":2400,"arrivalCutoffTime":"09:00","graceMins":10,"minShiftAdherencePct":100,"bunkingGraceMins":10,"proxyDetectionEnabled":true,"allowMiddayExitWithoutPass":false}'::jsonb, true),
  ('{"candidateType":"FACULTY","staffCategory":"FACULTY","expectedDailyMins":480,"expectedWeeklyMins":2400,"arrivalCutoffTime":"09:00","graceMins":10,"minShiftAdherencePct":90,"bunkingGraceMins":10,"proxyDetectionEnabled":true,"allowMiddayExitWithoutPass":false}'::jsonb, true),
  ('{"candidateType":"STAFF","staffCategory":"ADMIN_OFFICE","expectedDailyMins":480,"expectedWeeklyMins":2400,"arrivalCutoffTime":"10:00","graceMins":15,"minShiftAdherencePct":90,"bunkingGraceMins":15,"proxyDetectionEnabled":true,"allowMiddayExitWithoutPass":false}'::jsonb, true),
  ('{"candidateType":"WORKER","staffCategory":"ESTATE","expectedDailyMins":480,"expectedWeeklyMins":2400,"arrivalCutoffTime":"09:00","graceMins":15,"minShiftAdherencePct":85,"bunkingGraceMins":15,"proxyDetectionEnabled":true,"allowMiddayExitWithoutPass":false}'::jsonb, true),
  ('{"candidateType":"OPERATOR","staffCategory":"SECURITY","expectedDailyMins":480,"expectedWeeklyMins":2400,"arrivalCutoffTime":"21:00","graceMins":15,"minShiftAdherencePct":100,"bunkingGraceMins":15,"proxyDetectionEnabled":true,"allowMiddayExitWithoutPass":false}'::jsonb, true)
ON CONFLICT (record) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_cftp_active ON public.catalog_face_time_policies(is_active);

-- Seed terminal heartbeats for demo (H0201 hardware out of scope; these are placeholders).
INSERT INTO public.terminal_heartbeats (device_id, gate_id, status, offline_buffer_depth) VALUES
  ('H0201-MAIN', 'gate-main', 'ONLINE', 0),
  ('H0201-HOSTEL', 'gate-hostel', 'ONLINE', 3),
  ('H0201-WEST', 'gate-west', 'DEGRADED', 12),
  ('H0201-EAST', 'gate-east', 'OFFLINE', 45)
ON CONFLICT (device_id) DO NOTHING;
