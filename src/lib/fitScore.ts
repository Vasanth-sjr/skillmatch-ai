import { canonical, textEvidencesTerm, canonicalTermsIn } from "@/lib/skillVocabulary";

// ── WHAT THIS MEASURES, AND WHAT IT USED TO ──────────────────────────
//
// The previous model awarded 40 of its 100 points for things that said
// nothing about whether a candidate could do the job:
//
//   completeness  10 pts  for filling in profile fields
//   portfolio     10 pts  for having >=1 project and >=1 certificate ROW
//   experience    20 pts  for having >=2 experience ROWS
//
// None of it read the content. Two internships at a chai stall scored
// exactly as high as two at Google doing the required work, and a
// candidate could lift their fit score by typing a bio. It also ignored
// AMSCE entirely, so a verified certificate counted for nothing and a
// claimed skill scored the same as a demonstrated one.
//
// Scoring is now tiered by how well each required skill is BACKED,
// mirroring the distinction AMSCE already draws:
//
//   absent                               0.00
//   claimed in the skills list           0.40
//   also appears in experience/projects  0.70
//   corroborated by AMSCE evidence       1.00
//
// That makes the verification pipeline worth something at the point of
// ranking, which is the only place an employer actually acts on it.

export interface CandidateProfile {
  full_name: string | null;
  headline: string | null;
  bio: string | null;
  career_goal: string | null;
  skills: string[];
  experience: any[];
  projects: any[];
  certifications: any[];
  linkedin_url?: string | null;
  github_url?: string | null;
  portfolio_url?: string | null;
}

export interface JobRequirements {
  required_skills: string[];
  career_domain: string | null;
}

/**
 * Per-skill AMSCE corroboration, keyed by canonical skill term.
 * Optional throughout: most candidates will not have used Skill Reviews,
 * and their fit must still be computable. Absence costs a candidate the
 * top tier but never breaks the ranking.
 */
export type EvidenceMap = Record<string, { sourcesWithEvidence: number }>;

export type SkillBacking = "none" | "claimed" | "demonstrated" | "corroborated";

export interface SkillAssessment {
  skill: string;
  backing: SkillBacking;
}

export interface FitBreakdown {
  total: number;
  skillsScore: number;      // 0–70
  domainScore: number;      // 0–15
  credentialScore: number;  // 0–15
  matchedSkills: string[];
  missingSkills: string[];
  /** How each required skill is backed, for an explainable breakdown. */
  assessments: SkillAssessment[];
  /** Count of required skills with AMSCE corroboration. */
  corroboratedCount: number;
}

const WEIGHT = { skills: 70, domain: 15, credentials: 15 };

const BACKING_CREDIT: Record<SkillBacking, number> = {
  none: 0,
  claimed: 0.4,
  demonstrated: 0.7,
  corroborated: 1.0,
};

// ── THE TWO TABLES THE UI IS ALLOWED TO SHOW ─────────────────────────
//
// Both are derived from the constants above rather than retyped, and
// both are exported so that every surface describing the score reads
// the same numbers. The audit found the Reports page printing a
// weighting this file had stopped using — Skills 40 / Domain 20 /
// Experience 20 / Portfolio 10 / Profile 10 — directly above the real
// figures, because somebody had hand-copied the footnote once and the
// scorer moved on without it. A hand-copied number is a number that
// will eventually be wrong.

/** The three components of a fit score, named for a hiring manager. */
export const FIT_WEIGHTS = [
  { label: "Skills you asked for", max: WEIGHT.skills, key: "skillsScore" },
  { label: "Career direction", max: WEIGHT.domain, key: "domainScore" },
  { label: "Relevant certificates", max: WEIGHT.credentials, key: "credentialScore" },
] as const;

/**
 * What one required skill is worth, by how well it is backed.
 *
 * Ordered strongest first, which is the order it reads in.
 */
export const BACKING_LADDER = [
  { backing: "corroborated", label: "Corroborated by evidence", credit: BACKING_CREDIT.corroborated },
  { backing: "demonstrated", label: "Shown in their experience", credit: BACKING_CREDIT.demonstrated },
  { backing: "claimed", label: "Listed, nothing further", credit: BACKING_CREDIT.claimed },
  { backing: "none", label: "Not found in the profile", credit: BACKING_CREDIT.none },
] as const;

function skillIdentity(s: string): string {
  return canonical(s);
}

/** Experience and project free text, where a skill may be demonstrated. */
function narrativeText(candidate: CandidateProfile): string {
  const parts: string[] = [];
  for (const e of candidate.experience ?? []) {
    parts.push(`${e?.title ?? ""} ${e?.description ?? ""}`);
  }
  for (const p of candidate.projects ?? []) {
    const stack = Array.isArray(p?.techStack) ? p.techStack.join(" ") : (p?.techStack ?? "");
    parts.push(`${p?.title ?? ""} ${p?.description ?? ""} ${stack}`);
  }
  return parts.join(" ");
}

export function calcFitScore(
  candidate: CandidateProfile,
  job: JobRequirements,
  evidence: EvidenceMap = {},
): FitBreakdown {
  const claimed = new Set((candidate.skills ?? []).map(skillIdentity));
  const narrative = narrativeText(candidate);
  const narrativeTerms = canonicalTermsIn(narrative);

  const required = job.required_skills ?? [];

  const assessments: SkillAssessment[] = required.map(skill => {
    const id = skillIdentity(skill);

    if (evidence[id]?.sourcesWithEvidence > 0) {
      return { skill, backing: "corroborated" };
    }
    if (claimed.has(id) && textEvidencesTerm(narrative, id, narrativeTerms)) {
      return { skill, backing: "demonstrated" };
    }
    if (claimed.has(id)) {
      return { skill, backing: "claimed" };
    }
    return { skill, backing: "none" };
  });

  const matchedSkills = assessments.filter(a => a.backing !== "none").map(a => a.skill);
  const missingSkills = assessments.filter(a => a.backing === "none").map(a => a.skill);
  const corroboratedCount = assessments.filter(a => a.backing === "corroborated").length;

  // A job with no listed requirements cannot be scored on skills. Award
  // the midpoint rather than zero, so an under-specified posting does not
  // rank every applicant as a bad fit.
  const skillsScore = required.length === 0
    ? Math.round(WEIGHT.skills / 2)
    : Math.round(
        (assessments.reduce((sum, a) => sum + BACKING_CREDIT[a.backing], 0) / required.length)
        * WEIGHT.skills,
      );

  const domainScore =
    candidate.career_goal && job.career_domain && candidate.career_goal === job.career_domain
      ? WEIGHT.domain : 0;

  // Certificates relevant to the role. Relevance, not quantity: a stack
  // of unrelated certificates says nothing about fit for this job.
  const relevantCerts = (candidate.certifications ?? []).filter((c: any) => {
    const text = `${c?.name ?? ""} ${c?.issuer ?? ""}`;
    if (!text.trim()) return false;
    const terms = canonicalTermsIn(text);
    return required.some(s => textEvidencesTerm(text, skillIdentity(s), terms));
  });
  const credentialScore = relevantCerts.length === 0
    ? 0
    : Math.min(WEIGHT.credentials, relevantCerts.length * 8);

  const total = Math.min(100, skillsScore + domainScore + credentialScore);

  return {
    total, skillsScore, domainScore, credentialScore,
    matchedSkills, missingSkills, assessments, corroboratedCount,
  };
}

export function getFitLabel(score: number): { label: string; color: string } {
  if (score >= 75) return { label: "Strong fit", color: "#10B981" };
  if (score >= 55) return { label: "Good fit",   color: "#0E7490" };
  if (score >= 35) return { label: "Partial fit", color: "#D97706" };
  return { label: "Weak fit", color: "#DC2626" };
}
