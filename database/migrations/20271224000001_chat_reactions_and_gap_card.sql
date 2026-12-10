-- 20271224000001_chat_reactions_and_gap_card.sql
-- Group chat reactions (WhatsApp-style, unlimited, student-only) + the
-- Knowledge Gap Card message type. All driven by real Postgres; no mock.
BEGIN;

-- 1) New message type: knowledge_gap_card (a clustered @agent abstention that
--    gets an authority reply pinned & promoted to confirmed_knowledge).
ALTER TABLE public.chat_messages
  DROP CONSTRAINT IF EXISTS chat_messages_message_type_check,
  ADD CONSTRAINT chat_messages_message_type_check
  CHECK (message_type = ANY
    (ARRAY['text'::text, 'circular_card'::text, 'approval_card'::text,
           'status_card'::text, 'sticker'::text, 'knowledge_gap_card'::text]));

-- 2) Unlimited reactions: one row per (message, user, emoji). The UNIQUE
--    constraint makes "toggle" = insert-or-delete of that triple. No
--    per-message emoji cap (WhatsApp-style); student-only enforced in the API.
CREATE TABLE IF NOT EXISTS public.chat_message_reactions (
  message_id UUID NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  emoji      TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (message_id, user_id, emoji)
);
CREATE INDEX IF NOT EXISTS idx_chat_reactions_msg ON public.chat_message_reactions (message_id);

COMMIT;
