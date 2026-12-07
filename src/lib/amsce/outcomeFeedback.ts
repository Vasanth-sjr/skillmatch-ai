// AMSCE — Hiring Outcome Feedback (Phase 8)
//
// ── WHY THIS DOES NOT AUTO-TUNE WEIGHTS ───────────────────────────────
//
// The obvious version of a "learning feedback loop" adjusts module
// weights automatically from hiring outcomes: if candidates with strong
// certificate evidence get hired more often, weight certificates higher.
// This module deliberately does NOT do that, for three reasons.
//
// 1. Statistics. Weight tuning on a few dozen outcomes fits noise. A
//    small employer's hiring history cannot support the inference, and
//    the resulting weights would look authoritative while being
//    arbitrary.
//
// 2. Bias. Hiring outcomes encode whatever preferences the hiring
//    process already had, including unlawful ones. A loop that optimises
//    module weights to predict past hiring decisions will faithfully
//    reproduce those preferences and launder them through a scoring
//    mechanism that appears objective. This is the single most dangerous
//    thing this system could be built to do.
//
// 3. Explainability. AMSCE is deterministic and rule-based by design —
//    that's what makes each score traceable and what keeps the mechanism
//    describable rather than opaque. Weights silently drifting from
//    outcome data would forfeit exactly that property.
//
// So what this module does instead is MEASURE and REPORT: does higher
// confidence actually correspond to better outcomes? That question is
// answerable, useful, and safe. Acting on the answer stays a human
// decision, made deliberately, with the sample size visible.

import { supabase } from "@/integrations/supabase/client";
import { CandidateSkillEvidence } from "./candidateEvidence";

export type HiringOutcome = "shortlisted" | "rejected" | "hired";

export interface CalibrationReport {
  /** Outcomes recorded, total. */
  sampleSize: number;
  meanConfidenceHired: number | null;
  meanConfidenceRejected: number | null;
  /** Positive means higher confidence went with better outcomes. */
  separation: number | null;
  /** Whether the sample is large enough to mean anything. */
  interpretable: boolean;
  /**
   * True when the query itself failed.
   *
   * Without this the page could not tell "nothing has happened yet"
   * apart from "we could not reach the database", and it rendered the
   * second as a quiet grey note under a row of dashes — which reads as
   * a finding rather than a fault.
   */
  failed: boolean;
  /**
   * True when the feature's table has never been created, as opposed to
   * a query that failed. Nothing the reader can act on, so the panel
   * hides rather than reporting it.
   */
  unavailable: boolean;
  note: string;
}

// Below this, differences between groups are noise. Chosen to be
// deliberately conservative: reporting "candidates with high confidence
// are hired more" off six data points would be worse than saying nothing.
const MIN_INTERPRETABLE_SAMPLE = 30;

/**
 * Records an outcome together with a frozen snapshot of what the engine
 * said at the time.
 *
 * Fire-and-forget by design — a failure here must never block an
 * employer from moving an application forward. The feedback data is
 * valuable, but it is not worth breaking the hiring workflow over.
 */
export async function recordHiringOutcome(
  applicationId: string,
  candidateId: string,
  employerId: string,
  outcome: HiringOutcome,
  evidence: CandidateSkillEvidence[],
): Promise<void> {
  const corroborated = evidence.filter(e => e.sourcesWithEvidence > 0);
  const meanConfidence = corroborated.length
    ? corroborated.reduce((sum, e) => sum + e.confidenceScore, 0) / corroborated.length
    : null;

  const snapshot = evidence.map(e => ({
    skill: e.skill,
    skillScore: e.skillScore,
    confidenceScore: e.confidenceScore,
    sourcesWithEvidence: e.sourcesWithEvidence,
  }));

  const { error } = await (supabase as any)
    .from("hiring_outcome_feedback")
    .upsert({
      application_id: applicationId,
      candidate_id: candidateId,
      employer_id: employerId,
      outcome,
      confidence_snapshot: snapshot,
      mean_confidence: meanConfidence === null ? null : Math.round(meanConfidence * 100) / 100,
      corroborated_skills: corroborated.length,
      decided_at: new Date().toISOString(),
    }, { onConflict: "application_id,outcome" });

  if (error) console.error("Couldn't record hiring outcome:", error);
}

/**
 * Whether an error means the feature was never installed.
 *
 * `hiring_outcome_feedback` ships as a migration an operator runs by
 * hand. Until they do, every query against it fails — and an employer
 * was being shown an amber "reload the page to try again" box on every
 * visit for a table that will never appear by reloading. That is a
 * deployment step, not something the reader did or can fix, so the
 * panel hides itself and the console carries the message for whoever
 * is running the deployment.
 */
function isMissingTable(error: any): boolean {
  const code = String(error?.code ?? "");
  const message = String(error?.message ?? "").toLowerCase();
  return code === "42P01"                       // Postgres: undefined_table
    || code === "PGRST205"                      // PostgREST: not in schema cache
    || message.includes("does not exist")
    || message.includes("schema cache");
}

/**
 * Does higher AMSCE confidence correspond to better hiring outcomes?
 *
 * Reports the comparison and, crucially, whether the sample supports
 * reading anything into it. `interpretable: false` is a real answer, not
 * a placeholder — most deployments will sit there for a long time, and
 * saying so is more useful than a number that invites over-reading.
 */
export async function buildCalibrationReport(employerId: string): Promise<CalibrationReport> {
  const { data, error } = await (supabase as any)
    .from("hiring_outcome_feedback")
    .select("outcome, mean_confidence")
    .eq("employer_id", employerId)
    .not("mean_confidence", "is", null);

  if (error) {
    if (isMissingTable(error)) {
      console.warn(
        "[calibration] hiring_outcome_feedback is missing. Run " +
        "supabase/amsce_outcome_feedback_migration.sql to enable the " +
        "score-calibration panel.",
      );
      return { ...emptyReport("Outcome tracking isn't set up for this workspace."), unavailable: true };
    }
    console.error("Couldn't build calibration report:", error);
    return emptyReport("We couldn't read your hiring record just now. Reload the page to try again.", true);
  }

  const rows = data ?? [];
  const mean = (outcome: HiringOutcome) => {
    const vals = rows
      .filter((r: any) => r.outcome === outcome)
      .map((r: any) => Number(r.mean_confidence));
    return vals.length ? vals.reduce((a: number, b: number) => a + b, 0) / vals.length : null;
  };

  const hired = mean("hired");
  const rejected = mean("rejected");
  const interpretable = rows.length >= MIN_INTERPRETABLE_SAMPLE;

  return {
    sampleSize: rows.length,
    meanConfidenceHired: hired,
    meanConfidenceRejected: rejected,
    separation: hired !== null && rejected !== null ? hired - rejected : null,
    interpretable,
    failed: false,
    unavailable: false,
    // Written for a recruiter, not for the person who built the
    // scorer: it says what was compared and what to do about it.
    note: interpretable
      ? "This compares the score we gave each candidate against who you actually hired or turned down."
      : `You've recorded ${rows.length} decision${rows.length === 1 ? "" : "s"} so far. We need about ${MIN_INTERPRETABLE_SAMPLE} before this comparison says anything real, so treat it as a work in progress.`,
  };
}

// ── Human verdict vs machine evidence ────────────────────────────────
//
// Hiring outcomes are the strongest validation signal, but most
// employers will have only a handful for a long time — the calibration
// report above sits at "not interpretable" for months. Recorded reviews
// arrive far sooner and are GRADED rather than binary, which makes them
// a usable second check on whether the evidence scores track what people
// actually concluded.
//
// This is still a comparison and not a tuning input. Nothing here feeds
// back into module weights, for the reasons set out at the top of this
// file.

export type Recommendation = "strong_hire" | "hire" | "maybe" | "no_hire";

export interface VerdictComparison {
  recommendation: Recommendation;
  reviewCount: number;
  /** Mean AMSCE confidence across the reviewed candidates' skills. */
  meanConfidence: number | null;
}

export interface VerdictReport {
  rows: VerdictComparison[];
  totalReviews: number;
  /** True when higher recommendations carry higher mean confidence. */
  ordersCorrectly: boolean | null;
  interpretable: boolean;
  /** True when the query itself failed. See CalibrationReport.failed. */
  failed: boolean;
  /** True when the table has never been created. */
  unavailable: boolean;
  note: string;
}

const RECOMMENDATION_ORDER: Recommendation[] = ["strong_hire", "hire", "maybe", "no_hire"];
const MIN_INTERPRETABLE_REVIEWS = 10;

export async function buildVerdictReport(employerId: string): Promise<VerdictReport> {
  const { data: reviews, error } = await (supabase as any)
    .from("candidate_reviews")
    .select("candidate_id, recommendation")
    .eq("employer_id", employerId);

  if (error) {
    if (isMissingTable(error)) {
      console.warn(
        "[calibration] candidate_reviews is missing. Run " +
        "supabase/candidate_reviews_migration.sql to enable review comparison.",
      );
      return { ...emptyVerdictReport("Reviews aren't set up for this workspace."), unavailable: true };
    }
    console.error("Couldn't load reviews for comparison:", error);
    return emptyVerdictReport("We couldn't read your reviews just now. Reload the page to try again.", true);
  }

  const candidateIds = Array.from(new Set((reviews ?? []).map((r: any) => r.candidate_id)));
  if (candidateIds.length === 0) return emptyVerdictReport("No reviews recorded yet.");

  const { data: scores, error: scoreError } = await (supabase as any)
    .from("skill_confidence_scores")
    .select("user_id, confidence_score")
    .in("user_id", candidateIds);

  if (scoreError) console.error("Couldn't load confidence scores:", scoreError);

  // Mean confidence per candidate, then grouped by the verdict they got.
  const byCandidate: Record<string, number[]> = {};
  for (const row of scores ?? []) {
    (byCandidate[row.user_id] ??= []).push(Number(row.confidence_score));
  }
  const candidateMean = (id: string): number | null => {
    const vals = byCandidate[id];
    if (!vals?.length) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  };

  const rows: VerdictComparison[] = RECOMMENDATION_ORDER.map(rec => {
    const forRec = (reviews ?? []).filter((r: any) => r.recommendation === rec);
    const means = forRec
      .map((r: any) => candidateMean(r.candidate_id))
      .filter((m: number | null): m is number => m !== null);

    return {
      recommendation: rec,
      reviewCount: forRec.length,
      meanConfidence: means.length
        ? means.reduce((a: number, b: number) => a + b, 0) / means.length
        : null,
    };
  });

  const measured = rows.filter(r => r.meanConfidence !== null);
  const totalReviews = (reviews ?? []).length;
  const interpretable = totalReviews >= MIN_INTERPRETABLE_REVIEWS && measured.length >= 2;

  // Does confidence fall as the verdict worsens? Only meaningful once
  // at least two verdict groups have scores behind them.
  let ordersCorrectly: boolean | null = null;
  if (measured.length >= 2) {
    ordersCorrectly = measured.every((r, i) =>
      i === 0 || (measured[i - 1].meanConfidence ?? 0) >= (r.meanConfidence ?? 0));
  }

  return {
    rows,
    totalReviews,
    ordersCorrectly,
    interpretable,
    failed: false,
    unavailable: false,
    note: interpretable
      ? "This compares what your reviewers decided against the evidence we gathered separately."
      : `Your team has recorded ${totalReviews} review${totalReviews === 1 ? "" : "s"}. We need at least ${MIN_INTERPRETABLE_REVIEWS} before there's a pattern worth reading.`,
  };
}

function emptyVerdictReport(note: string, failed = false): VerdictReport {
  return {
    rows: RECOMMENDATION_ORDER.map(r => ({ recommendation: r, reviewCount: 0, meanConfidence: null })),
    totalReviews: 0,
    ordersCorrectly: null,
    interpretable: false,
    failed,
    unavailable: false,
    note,
  };
}

function emptyReport(note: string, failed = false): CalibrationReport {
  return {
    sampleSize: 0,
    meanConfidenceHired: null,
    meanConfidenceRejected: null,
    separation: null,
    interpretable: false,
    failed,
    unavailable: false,
    note,
  };
}
