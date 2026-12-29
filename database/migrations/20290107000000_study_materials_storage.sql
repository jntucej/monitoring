-- ============================================================================
-- Study materials: file storage for faculty-published files.
--
-- The /faculty/materials form accepts a file upload in addition to a link.
-- Uploaded bytes go through the resource-library storage abstraction
-- (S3 if configured, else the /app/data/resources volume) via
-- saveResource(); this column keeps the location so the download route
-- (/api/faculty/study-materials/file) can stream it back.
--
-- storage jsonb shape (null for link-only rows):
--   { path, kind: 'volume'|'s3', contentType, extension, sizeBytes, sha256, originalName }
-- ============================================================================
ALTER TABLE public.study_materials
  ADD COLUMN IF NOT EXISTS storage jsonb;
