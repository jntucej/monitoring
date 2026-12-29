-- Migration: announcement_attachments
-- Adds rich content support: links, files, multimedia attachments.
-- attachments is a JSONB array of { type, url, label, mimeType, size }

BEGIN;

ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS rich_content JSONB NOT NULL DEFAULT '{}'::jsonb;

-- rich_content stores structured content blocks:
-- { blocks: [{ type: "text"|"heading"|"link"|"image"|"pdf"|"video", ... }] }

COMMIT;
