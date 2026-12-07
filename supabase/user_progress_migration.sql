-- SkillMatch AI — move three features off localStorage
-- Run this in the Supabase SQL Editor.
--
-- Interview self-ratings, career-roadmap progress and the resume draft
-- were all stored in the browser. That meant progress vanished on a
-- different device or a cleared cache, and none of it was visible to the
-- rest of the platform — the interview ratings in particular sat beside
-- AMSCE evidence the server already holds, in a place the server could
-- not read.

-- ── Interview self-ratings ───────────────────────────────────────────
-- How the candidate judged their OWN answer (nailed it / good / needs
-- practice). Distinct from interview_answer_analysis, which holds the
-- computed term density, and from interview_answers, which holds the
-- text. One standing rating per question: re-rating replaces it.
CREATE TABLE IF NOT EXISTS public.interview_question_ratings (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id      UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  career_path  TEXT NOT NULL,
  question_id  TEXT NOT NULL,
  rating       TEXT NOT NULL CHECK (rating IN ('need_practice', 'good', 'nailed')),
  rated_at     TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, question_id)
);

ALTER TABLE public.interview_question_ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_manage_own_question_ratings" ON public.interview_question_ratings
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_question_ratings_user_path
  ON public.interview_question_ratings (user_id, career_path);

-- ── Career roadmap progress ──────────────────────────────────────────
-- Skills the user has ticked off on their roadmap. A row exists only for
-- a checked skill; unchecking deletes it.
CREATE TABLE IF NOT EXISTS public.roadmap_progress (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id      UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  career_path  TEXT NOT NULL,
  skill        TEXT NOT NULL,
  checked_at   TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, career_path, skill)
);

ALTER TABLE public.roadmap_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_manage_own_roadmap_progress" ON public.roadmap_progress
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_roadmap_progress_user_path
  ON public.roadmap_progress (user_id, career_path);

-- ── Resume draft ─────────────────────────────────────────────────────
-- The resume builder's working document. Stored whole as JSONB because
-- it is edited and read as one object and never queried field-by-field.
CREATE TABLE IF NOT EXISTS public.resume_drafts (
  user_id     UUID REFERENCES public.profiles(id) ON DELETE CASCADE PRIMARY KEY,
  data        JSONB NOT NULL DEFAULT '{}',
  updated_at  TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.resume_drafts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_manage_own_resume_draft" ON public.resume_drafts
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
