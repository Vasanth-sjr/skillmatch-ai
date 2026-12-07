// Reports whether AMSCE's confidence scores actually track hiring
// outcomes for this employer.
//
// The panel is as much a disclosure as a metric. It states plainly that
// weights are never adjusted automatically, and it refuses to draw a
// conclusion from a small sample rather than showing a number that
// invites over-reading. "Not enough decisions yet" is the honest answer
// for most employers most of the time, and presenting it as an answer —
// rather than as an empty state to be filled — is the point.

import { useEffect, useState } from "react";
import { BarChart3, Info } from "lucide-react";
import {
  buildCalibrationReport, CalibrationReport,
  buildVerdictReport, VerdictReport,
} from "@/lib/amsce/outcomeFeedback";
import { cn } from "@/lib/utils";
import { Card, Inset, ProgressBar } from "@/components/ds/Primitives";
import { SkeletonBlock, LoadingRegion } from "@/components/ds/States";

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
      <LoadingRegion label="Checking score calibration">
        <Card><SkeletonBlock className="h-24 w-full" /></Card>
      </LoadingRegion>
    );
  }

  if (!report) return null;

  const pct = (v: number | null) => v === null ? "—" : `${Math.round(v * 100)}%`;

  return (
    <Card className="space-y-md">
      <div>
        <h2 className="text-title-lg text-ink flex items-center gap-2">
          <BarChart3 aria-hidden="true" className="h-4 w-4 text-portal-text" /> Score calibration
        </h2>
        <p className="mt-1 text-body-sm text-muted-foreground">
          Whether higher AMSCE confidence has gone with better outcomes in your own hiring.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-sm">
        <Stat label="Decisions" value={String(report.sampleSize)} />
        <Stat label="Avg · hired" value={pct(report.meanConfidenceHired)} />
        <Stat label="Avg · rejected" value={pct(report.meanConfidenceRejected)} />
      </div>

      {report.interpretable && report.separation !== null && (
        <p className={cn(
          "text-body-md",
          report.separation > 0 ? "text-ink" : "text-attention",
        )}>
          {report.separation > 0
            ? `Candidates you hired scored ${Math.round(report.separation * 100)} points higher on average.`
            : `Confidence did not separate your hires from your rejections here.`}
        </p>
      )}

      <p className="text-body-sm text-muted-foreground">{report.note}</p>

      {/* Reviewer verdicts vs the evidence gathered independently.
          Hiring outcomes are the stronger signal but most employers will
          have only a handful for months; graded reviews accumulate far
          sooner and give the same question an earlier answer. */}
      {verdicts && verdicts.totalReviews > 0 && (
        <div className="pt-md border-t border-hairline space-y-sm">
          <p className="text-label-md text-ink">
            Reviewer verdict vs evidence
          </p>

          <ul className="space-y-sm">
            {verdicts.rows.filter(r => r.reviewCount > 0).map(r => (
              <li key={r.recommendation} className="flex items-center gap-sm">
                <span className="text-body-sm text-ink w-24 shrink-0 capitalize">
                  {r.recommendation.replace("_", " ")}
                </span>
                <span className="font-mono text-mono-score text-muted-foreground w-12 shrink-0">
                  n={r.reviewCount}
                </span>
                <ProgressBar
                  className="flex-1"
                  label={`Mean confidence for ${r.recommendation.replace("_", " ")}`}
                  value={(r.meanConfidence ?? 0) * 100}
                />
                <span className="font-mono text-mono-score text-muted-foreground w-10 text-right shrink-0">
                  {r.meanConfidence === null ? "—" : `${Math.round(r.meanConfidence * 100)}%`}
                </span>
              </li>
            ))}
          </ul>

          {verdicts.interpretable && verdicts.ordersCorrectly !== null && (
            <p className={cn(
              "text-body-md",
              verdicts.ordersCorrectly ? "text-ink" : "text-attention",
            )}>
              {verdicts.ordersCorrectly
                ? "Evidence tracks your reviewers' conclusions."
                : "Evidence does not follow your reviewers' ordering here."}
            </p>
          )}

          <p className="text-body-sm text-muted-foreground">{verdicts.note}</p>
        </div>
      )}

      <div className="flex items-start gap-1.5 pt-md border-t border-hairline">
        <Info aria-hidden="true" className="h-3.5 w-3.5 mt-0.5 shrink-0 text-muted-foreground" />
        <p className="text-body-sm text-muted-foreground">
          Module weights are <span className="text-ink">never tuned automatically</span> from
          these outcomes. Hiring data encodes whatever preferences a process already
          had, and optimising a score to predict past decisions would reproduce them
          behind a number that looks objective. Changes stay a deliberate human call.
        </p>
      </div>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Inset>
      <p className="font-mono text-mono-score tabular-nums text-ink">{value}</p>
      <p className="mt-0.5 text-label-md text-muted-foreground">{label}</p>
    </Inset>
  );
}
