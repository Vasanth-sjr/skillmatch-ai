-- SkillMatch AI — candidate reviews
-- Run this in the Supabase SQL Editor.
--
-- Replaces a page that rendered hardcoded sample reviews. An employer
-- records a structured verdict on a candidate who applied to one of
-- their postings, which is also the human counterpart to the automated
-- evidence AMSCE produces.

CREATE TABLE IF NOT EXISTS public.candidate_reviews (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  employer_id     UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  candidate_id    UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  application_id  UUID REFERENCES public.applications(id) ON DELETE SET NULL,

  overall_rating    SMALLINT NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
  technical_skills  SMALLINT CHECK (technical_skills BETWEEN 1 AND 5),
  communication     SMALLINT CHECK (communication BETWEEN 1 AND 5),
  experience_fit    SMALLINT CHECK (experience_fit BETWEEN 1 AND 5),

  recommendation  TEXT NOT NULL CHECK (recommendation IN ('strong_hire','hire','maybe','no_hire')),
  comments        TEXT,

  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now(),

  -- One standing review per employer per candidate; revisiting a verdict
  -- updates it rather than stacking contradictory records.
  UNIQUE(employer_id, candidate_id)
);

ALTER TABLE public.candidate_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "employers_manage_own_reviews" ON public.candidate_reviews
  FOR ALL USING (auth.uid() = employer_id) WITH CHECK (auth.uid() = employer_id);

-- Deliberately NOT readable by the candidate, unlike hiring_outcome_feedback.
-- That table records a decision the candidate is entitled to see. This one
-- holds a reviewer's candid deliberation, and exposing it would push
-- reviewers toward writing for an audience rather than recording what they
-- actually thought.

CREATE INDEX IF NOT EXISTS idx_candidate_reviews_employer
  ON public.candidate_reviews (employer_id, created_at DESC);
