// Presentation helpers shared by every screen.
//
// These exist so the same question is never answered two different ways
// in two different places. The live audit found a student seeing "90%
// match" for an application an employer saw scored 65, and "1 applicants"
// in one table beside "14 applicants" in another. Both are what happens
// when each page decides for itself.
//
// Every function here is pure and presentation-only. None of them changes
// how a score is computed — they decide how an already-computed value is
// worded and banded.

/** The four fit bands. Thresholds are fixed by the design system. */
export type FitTier = "strong" | "good" | "partial" | "weak";

export interface FitTierInfo {
  tier: FitTier;
  /** Human label shown beside the number. */
  label: string;
}

/**
 * Bands a 0–100 fit score.
 *
 * ≥80 Strong · 65–79 Good · 50–64 Partial · <50 Weak.
 *
 * Scores outside 0–100 are clamped rather than rejected: a band is a
 * presentation decision, and refusing to render one would blank a cell
 * over a rounding error upstream.
 */
export function fitTier(score: number): FitTierInfo {
  const value = Number.isFinite(score) ? Math.max(0, Math.min(100, score)) : 0;
  if (value >= 80) return { tier: "strong", label: "Strong" };
  if (value >= 65) return { tier: "good", label: "Good" };
  if (value >= 50) return { tier: "partial", label: "Partial" };
  return { tier: "weak", label: "Weak" };
}

/** Scores render as whole numbers everywhere. */
export function formatScore(score: number): string {
  if (!Number.isFinite(score)) return "—";
  return String(Math.round(Math.max(0, Math.min(100, score))));
}

/**
 * How well a claim is backed.
 *
 * The three states are the product's central idea, so they are derived
 * from evidence the app already holds rather than from anything new:
 *
 *   verified      an issuer or assessment confirmed it
 *   corroborated  a project or peer review backs it
 *   self-reported claimed, with nothing behind it
 *
 * Note what this deliberately does NOT do: it never promotes a claim on
 * the strength of how confidently it was written. "Expert in Kubernetes"
 * and "some Kubernetes" are both self-reported.
 */
export type EvidenceTier = "verified" | "corroborated" | "self-reported";

export interface EvidenceInput {
  /** A verified certificate or a passed assessment backs this. */
  verified?: boolean;
  /** Count of distinct sources (projects, reviews) that evidence it. */
  sourcesWithEvidence?: number;
  /** The fitScore engine's own banding, when the caller has it. */
  backing?: "none" | "claimed" | "demonstrated" | "corroborated";
}

export function evidenceTier(input: EvidenceInput): EvidenceTier {
  if (input.verified) return "verified";
  if ((input.sourcesWithEvidence ?? 0) > 0) return "corroborated";
  if (input.backing === "corroborated" || input.backing === "demonstrated") {
    return "corroborated";
  }
  return "self-reported";
}

export const EVIDENCE_LABELS: Record<EvidenceTier, string> = {
  verified: "Verified",
  corroborated: "Corroborated",
  "self-reported": "Self-reported",
};

/**
 * What each state means, shown as a legend wherever markers appear.
 *
 * A marker is a 10px square. Without this, the difference between a
 * filled and a half-filled square is a shape nobody can decode.
 */
export const EVIDENCE_DESCRIPTIONS: Record<EvidenceTier, string> = {
  verified: "Issued certificate or assessment",
  corroborated: "Backed by project or peer review",
  "self-reported": "Claimed without external proof",
};

/**
 * "1 applicant" / "2 applicants".
 *
 * The audit found "1 applicants" rendered from a bare `${n} applicants`.
 * Irregular plurals are passed explicitly rather than guessed at.
 */
export function pluralize(count: number, singular: string, plural?: string): string {
  const word = count === 1 ? singular : plural ?? `${singular}s`;
  return `${count} ${word}`;
}

/**
 * "a" or "an" for a word.
 *
 * Fixes "a Employer" from the cross-role guard screen. Decided by the
 * leading SOUND, not the letter: "an hour" takes an, "a university" takes
 * a. The exception lists are short because this only ever runs on role
 * names and nav labels, not arbitrary prose.
 */
const AN_EXCEPTIONS = /^(hour|honest|honou?r|heir)/i;
const A_EXCEPTIONS = /^(uni|use|user|usual|utili|euro|one|once)/i;

export function aOrAn(word: string): string {
  const w = (word ?? "").trim();
  if (!w) return "a";
  if (AN_EXCEPTIONS.test(w)) return "an";
  if (A_EXCEPTIONS.test(w)) return "a";
  return /^[aeiou]/i.test(w) ? "an" : "a";
}

/**
 * Initials for an avatar.
 *
 * First and last word, so "Sri Sairam Institute of Technology" gives SST
 * rather than SSIOT. Non-letters are dropped: an email used as a display
 * name should not produce "S@".
 */
export function initials(name: string): string {
  const words = (name ?? "")
    .replace(/[^\p{L}\s'-]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0][0] ?? "";
  const last = words.length > 1 ? words[words.length - 1][0] ?? "" : "";
  return (first + last).toUpperCase();
}
