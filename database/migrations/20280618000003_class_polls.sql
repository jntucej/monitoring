-- 20280618000003_class_polls.sql
-- Poll capability for class coordinators (CR / ICR).
--
-- Design: polls are chat messages in the class room (chat_groups rows with
-- slug class-room-*), message_type='status_card', ref_kind='poll'. The poll
-- definition lives in chat_messages.metadata.poll = { question, options[],
-- anonymous, status, closesAt }.
--
-- Votes are first-class rows in class_poll_votes (not JSON blobs in
-- metadata) so the tally is an aggregate, one row per voter, idempotent per
-- (poll, voter). Anonymous polls keep user_id so the CR can COUNT members
-- who voted, but the voter→option link is revealed only to the poll
-- creator (and the voter's own vote, marked myVote) — the overview shows
-- only counts + percentages.
--
-- ALTERs are idempotent (ADD VALUE to CHECK is a no-op if present).

ALTER TABLE public.chat_messages
  DROP CONSTRAINT IF EXISTS chat_messages_message_type_check;
ALTER TABLE public.chat_messages
  ADD CONSTRAINT chat_messages_message_type_check
  CHECK (message_type = ANY (ARRAY['text','circular_card','approval_card','status_card','sticker','knowledge_gap_card','poll']));

ALTER TABLE public.chat_messages
  DROP CONSTRAINT IF EXISTS chat_messages_ref_kind_check;
ALTER TABLE public.chat_messages
  ADD CONSTRAINT chat_messages_ref_kind_check
  CHECK (ref_kind = ANY (ARRAY['circular','workflow_instance','class_message','shift_handover','poll']));

CREATE TABLE IF NOT EXISTS public.class_poll_votes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_message_id UUID NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  option_idx    INT  NOT NULL CHECK (option_idx >= 0),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (poll_message_id, user_id)
);

CREATE INDEX IF NOT EXISTS class_poll_votes_poll_idx
  ON public.class_poll_votes (poll_message_id);

-- Per-vote anonymity flag: even on a *normal* poll a voter may keep their
-- individual ballot anonymous. Anonymous ballots still count toward the
-- tally; they are just excluded from the per-voter breakdown of normal polls.
CREATE TABLE IF NOT EXISTS public.class_poll_anonymous_votes (
  poll_message_id UUID NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  anonymous BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (poll_message_id, user_id)
);
