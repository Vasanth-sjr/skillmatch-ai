-- SkillMatch AI — how an interview answer was composed
-- Run this in the Supabase SQL Editor after interview_answer_sharing_migration.sql.
--
-- Records whether an answer was typed or pasted, how long it took, and
-- how much it was revised.
--
-- This exists INSTEAD of blocking copy and paste. Blocking does not work
-- — it is bypassed by retyping, by disabling JavaScript, or by reading
-- an answer on a second device — and it breaks clipboard access for
-- assistive technology, so it penalises honest users while stopping
-- nobody determined.
--
-- Recording is honest where prevention is theatre: a reviewer sees the
-- context and draws their own conclusion. Nothing here is evidence of
-- misconduct. Drafting in another editor and pasting is ordinary
-- behaviour, which is why the UI reports these as facts and never as an
-- accusation.

ALTER TABLE public.interview_answers
  ADD COLUMN IF NOT EXISTS paste_count     SMALLINT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS compose_seconds INTEGER,
  ADD COLUMN IF NOT EXISTS revision_count  INTEGER;

COMMENT ON COLUMN public.interview_answers.paste_count IS
  'Paste actions during composition. Context for a human reviewer, not proof of anything.';
COMMENT ON COLUMN public.interview_answers.compose_seconds IS
  'Seconds between first keystroke and submission.';
COMMENT ON COLUMN public.interview_answers.revision_count IS
  'Separate editing actions, a rough proxy for drafting effort.';
