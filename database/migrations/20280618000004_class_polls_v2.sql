-- 20280618000004_class_polls_v2.sql
-- Poll v2:
--   1. Poll *types* (class-period interest / event interest / other) — the
--      CR picks a type when creating; the type is surfaced in the panel and
--      the CSV export.
--   2. Internal-only voter identity on ANONYMOUS polls: students never see
--      who voted what on an anonymous poll, but admin/HOD/faculty see the
--      full per-voter breakdown (the "anonymous says from outside, we know
--      internally" guarantee).
--   3. CSV export: no schema change — the /api/class-polls/[id]/csv lane
--      aggregates class_poll_votes (+ class_poll_anonymous_votes) into a
--      download.
--
-- The poll definition is metadata.poll on the chat message; we just add an
-- optional "type" key there. No new columns required for the type — but we
-- DO normalize it into a dedicated column on the votes table? No: the type
-- belongs to the POLL, not the vote, so it stays in metadata.poll.type.
--
-- This migration only adds the two tables' "type" awareness via a comment
-- and ensures the anonymous-votes table exists (idempotent). No CHECK
-- changes needed (poll message_type/ref_kind added in 20280618000003).

-- Ensure the per-vote anonymity table exists (created in 000003; guard here
-- so a fresh DB applying only this file still works).
CREATE TABLE IF NOT EXISTS public.class_poll_anonymous_votes (
  poll_message_id UUID NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  anonymous BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (poll_message_id, user_id)
);

COMMENT ON TABLE public.class_poll_votes IS
  'One ballot per (poll, voter). option_idx indexes into metadata.poll.options. '
  'Voter identity (user_id) is stored so staff can audit who-voted-what '
  'internally; it is never exposed to students on anonymous polls.';

COMMENT ON TABLE public.class_poll_anonymous_votes IS
  'Per-vote anonymity flag: a voter may keep an individual ballot anonymous '
  'even on a normal poll. Such ballots still count toward the tally; they are '
  'excluded from the per-voter breakdown visible to non-staff.';
