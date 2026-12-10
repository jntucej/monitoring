-- 20271223000001_chat_stickers.sql
-- Adds sticker support to group chat as a new chat_messages message_type.
-- Stickers are a curated emoji-alias set (no binary uploads): a sticker is
-- rendered as an enlarged emoji with a caption. This extends the existing
-- chat_messages.check constraint rather than adding a new table, so the
-- group-chat data model (RLS, receipts, recall) is unchanged.
BEGIN;

ALTER TABLE public.chat_messages
  DROP CONSTRAINT IF EXISTS chat_messages_message_type_check,
  ADD CONSTRAINT chat_messages_message_type_check
  CHECK (message_type = ANY
    (ARRAY['text'::text, 'circular_card'::text, 'approval_card'::text,
           'status_card'::text, 'sticker'::text]));

-- Sticker catalog (code -> emoji + label). A sticker message stores
--   message_type='sticker', body=label, metadata->{code}
-- The catalog is versioned in app code (src/components/chat/stickers.ts);
-- this table is optional and seed-driven so ops can add without a deploy.
CREATE TABLE IF NOT EXISTS public.chat_sticker_catalog (
  code   TEXT PRIMARY KEY,
  label  TEXT NOT NULL,
  emoji  TEXT NOT NULL,
  sort   INT  NOT NULL DEFAULT 0
);

INSERT INTO public.chat_sticker_catalog (code, label, emoji, sort) VALUES
  ('wave',   'Wave',       '👋', 1),
  ('thumbs', 'Thumbs up',  '👍', 2),
  ('clap',   'Clap',       '👏', 3),
  ('joy',    'Joy',        '😄', 4),
  ('laugh',  'Laugh',      '😂', 5),
  ('heart',  'Heart',      '❤️', 6),
  ('fire',   'Fire',       '🔥', 7),
  ('star',   'Star',       '⭐', 8),
  ('party',  'Party',      '🎉', 9),
  ('eyes',   'Eyes',       '👀', 10),
  ('pray',   'Pray',       '🙏', 11),
  ('cool',   'Cool',       '😎', 12),
  ('sad',    'Sad',        '😔', 13),
  ('ok',     'OK',         '👌', 14),
  ('muscle', 'Strong',     '💪', 15),
  ('idea',   'Idea',       '💡', 16)
ON CONFLICT (code) DO NOTHING;

-- Allow the @bot bridge in group chat to trace its calls on the 'bot' lane.
ALTER TABLE public.agent_traces
  DROP CONSTRAINT IF EXISTS agent_traces_lane_check,
  ADD CONSTRAINT agent_traces_lane_check
  CHECK (lane = ANY
    (ARRAY['chat'::text, 'tool'::text, 'ocr'::text, 'classifier'::text, 'bot'::text]));

COMMIT;
