// Does the fit score agree with who this employer actually hires?
//
// The panel is as much a disclosure as a metric. It states plainly that
// weights are never adjusted automatically, and it refuses to draw a
// conclusion from a small sample rather than showing a number that
// invites over-reading. "Not enough decisions yet" is the honest answer
// for most employers most of the time, and presenting it as an answer —
// rather than as an empty state to be filled — is the point.
//
// ── WRITTEN FOR A RECRUITER ──────────────────────────────────────────
//
// The first version of this panel was written in the vocabulary of the
// people who built the scorer: "AMSCE confidence", "separation",
// "interpretable", "reviewer verdict vs evidence". A hiring manager
// opening Reports has no way in to any of that, and a panel nobody can
// read is not transparency — it only looks like it. Same numbers, same
// refusals, said in words the reader already owns.
//
// Two further rules hold here:
//   1. A failed query is shown as a failure. It used to return a grey
//      note under a row of dashes, which reads as a finding.
//   2. When the sample is too small to mean anything, the bar chart is
//      folded away behind a disclosure instead of being drawn. A 26%
//      bar built on one review gets read as 26%, whatever the caption
//      underneath it says.

import { useEffect, useState } from "react";
import { AlertCircle, ChevronDown } from "lucide-react";
import {
  buildCalibrationReport, CalibrationReport,
  buildVerdictReport, VerdictReport,
} from "@/lib/amsce/outcomeFeedback";
import { cn } from "@/lib/utils";
import { Card, Inset, ProgressBar } from "@/components/ds/Primitives";
import { SkeletonBlock, LoadingRegion } from "@/components/ds/States";

/** A collapsed block of detail. Open it if you want it; ignore it otherwise. */
function Disclosure({ summary, children }: { summary: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary
        className={cn(
          "flex items-center gap-1.5 cursor-pointer list-none text-label-md text-ink",
          "rounded-full focus-visible:outline-none focus-visible:ring-2",
          "focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
          "[&::-webkit-details-marker]:hidden",
        )}
      >
        <ChevronDown
          aria-hidden="true"
          className="h-4 w-4 shrink-0 transition-transform duration-state-change group-open:rotate-180"
        />
        {summary}
      </summary>
      <div className="mt-sm pl-[22px]">{children}</div>
    </details>
  );
}

export function CalibrationPanel({ employerId }: { employerId: string | undefined }) {
  const [report, setReport] = useState<CalibrationReport | null>(null);
  const [verdicts, setVerdicts] = useState<VerdictReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!employerId) return;
    setLoading(true);
    Promise.all([buildCalibrationReport(employerId), buildVerdictReport(employerId)])
      .then(([c, v]) => { setReport(c); setVerdicts(v); })
      .finally(() => setLoading(false));
  }, [employerId]);

  if (loading) {
    return (
      <LoadingRegion label="Checking the score against your decisions">
        <Card><SkeletonBlock className="h-24 w-full" /></Card>
      </LoadingRegion>
    );
  }

  if (!report) return null;

  const hasVerdicts = !!verdicts
    && !verdicts.failed
    && !verdicts.unavailable
    && verdicts.totalReviews > 0;

  // Outcome tracking was never installed and there are no reviews
  // either, so this card has nothing to say. Drawing a panel to
  // announce that a feature is switched off is worse than not drawing
  // it: the reader cannot switch it on, and it crowds out the figures
  // above that they came here for. The console carries the message for
  // whoever runs the deployment.
  if (report.unavailable && !hasVerdicts) return null;

  const pct = (v: number | null) => v === null ? "—" : `${Math.round(v * 100)}%`;

  return (
    <Card className="space-y-md">
      <div>
        <h2 className="text-title-lg text-ink">
          {report.unavailable
            ? "How the score compares with your team's calls"
            : "Is the fit score matching your decisions?"}
        </h2>
        <p className="mt-1 text-body-md text-muted-foreground">
          {report.unavailable
            ? "Where your reviewers landed on a candidate, set against the evidence we gathered separately."
            : "We keep the score we gave each candidate alongside what you decided about them. This is where you can check whether the two agree — and stop relying on the score if they don't."}
        </p>
      </div>

      {report.unavailable ? null : report.failed ? (
        <div
          role="status"
          className="rounded-input border border-attention-border bg-attention-bg p-md flex items-start gap-sm"
        >
          <AlertCircle aria-hidden="true" className="h-4 w-4 text-attention shrink-0 mt-0.5" />
          <p className="text-body-md text-attention">{report.note}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-sm">
            <Stat label="Decisions recorded" value={String(report.sampleSize)} />
            <Stat label="Average score — people you hired" value={pct(report.meanConfidenceHired)} />
            <Stat label="Average score — people you turned down" value={pct(report.meanConfidenceRejected)} />
          </div>

          {report.interpretable && report.separation !== null && (
            <p className={cn(
              "text-body-md",
              report.separation > 0 ? "text-ink" : "text-attention",
            )}>
              {report.separation > 0
                ? `The people you hired scored ${Math.round(report.separation * 100)} points higher on average, so the score is pointing the same way you are.`
                : "The score didn't tell your hires apart from the people you turned down. Go by your own read of the candidate, not this number."}
            </p>
          )}

          <p className="text-body-sm text-muted-foreground">{report.note}</p>
        </>
      )}

      {/* Reviewer verdicts against the evidence gathered independently.
          Hiring outcomes are the stronger signal but most employers will
          have only a handful for months; graded reviews accumulate far
          sooner and give the same question an earlier answer. */}
      {hasVerdicts && verdicts && (
        <div className={cn("space-y-sm", !report.unavailable && "pt-md border-t border-hairline")}>
          {!report.unavailable && (
            <h3 className="text-title-md text-ink">Your reviewers against the evidence</h3>
          )}

          {verdicts.interpretable ? (
            <>
              <p className="text-body-sm text-muted-foreground">{verdicts.note}</p>
              <VerdictRows verdicts={verdicts} />
              {verdicts.ordersCorrectly !== null && (
                <p className={cn(
                  "text-body-md",
                  verdicts.ordersCorrectly ? "text-ink" : "text-attention",
                )}>
                  {verdicts.ordersCorrectly
                    ? "The candidates your reviewers rated highest also had the most evidence behind them."
                    : "The evidence doesn't follow your reviewers' ranking. Worth a look at what the reviews are weighing."}
                </p>
              )}
            </>
          ) : (
            // Too thin to chart. Said in a sentence, with the numbers
            // still reachable for anyone who wants to check our work.
            <>
              <p className="text-body-md text-muted-foreground">{verdicts.note}</p>
              <Disclosure summary="Show the numbers anyway">
                <VerdictRows verdicts={verdicts} />
              </Disclosure>
            </>
          )}
        </div>
      )}

      <div className="pt-md border-t border-hairline">
        <Disclosure summary="Why we never tune the score to your past hires">
          <p className="text-body-sm text-muted-foreground">
            Nothing on this page changes how candidates are scored. Past hiring
            decisions carry whatever preferences a process already had, so a score
            trained to predict them would repeat those preferences while looking
            like an objective number. If the weights should change, that stays a
            decision a person makes on purpose.
          </p>
        </Disclosure>
      </div>
    </Card>
  );
}

function VerdictRows({ verdicts }: { verdicts: VerdictReport }) {
  return (
    <ul className="space-y-sm">
      {verdicts.rows.filter(r => r.reviewCount > 0).map(r => {
        const name = r.recommendation.replace("_", " ");
        return (
          <li key={r.recommendation} className="flex items-center gap-sm">
            <span className="text-body-sm text-ink w-24 shrink-0 capitalize">{name}</span>
            <span className="font-mono text-mono-score text-muted-foreground w-20 shrink-0 tabular-nums">
              {r.reviewCount} {r.reviewCount === 1 ? "review" : "reviews"}
            </span>
            <ProgressBar
              className="flex-1 min-w-[60px]"
              label={`Average evidence score for candidates marked ${name}`}
              value={(r.meanConfidence ?? 0) * 100}
            />
            <span className="font-mono text-mono-score text-muted-foreground w-10 text-right shrink-0 tabular-nums">
              {r.meanConfidence === null ? "—" : `${Math.round(r.meanConfidence * 100)}%`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Inset>
      <p className="font-mono text-mono-kpi-mobile tabular-nums text-ink">{value}</p>
      <p className="mt-0.5 text-body-sm text-muted-foreground">{label}</p>
    </Inset>
  );
}
