// The employer's view of a candidate's corroborated skills.
//
// The copy here is doing fairness work, not just decoration. AMSCE's
// confidence score measures how much evidence this platform has
// gathered, which is NOT the same as how truthful the candidate is — but
// a recruiter skimming a list will conflate the two unless the interface
// stops them. So this component leads with the evidence that exists
// ("verified certificate", "demonstrated in interview") and describes
// sparse evidence as sparse evidence, never as doubt about the person.
//
// Concretely: a skill with little backing reads "1 of 4 sources", not
// "Low confidence". The distinction matters because most gaps are
// candidates who simply haven't taken a mock interview yet.
//
// The redesign kept all of that and dropped the colour ramp on the skill
// score: a figure that turned from green through amber to gray as it
// fell was reading as a verdict on the candidate, which is precisely
// what the copy above spends three paragraphs denying.

import { useState } from "react";
import { ShieldCheck, ChevronDown, Award, Info, Clock } from "lucide-react";
import { CandidateSkillEvidence, CandidateCertificate } from "@/lib/amsce/candidateEvidence";
import { CAREER_PATHS, CareerPathKey } from "@/data/careerPaths";
import { oldestAssessment } from "@/lib/amsce/confidenceStaleness";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ds/Primitives";
import { EvidenceSquare } from "@/components/ds/EvidenceMarker";
import { EvidenceTier, pluralize } from "@/lib/design/presentation";

/**
 * Each trust level in the design system's own three markers.
 *
 * `disputed` has no marker, because there is no evidence to mark — it
 * carries the attention colour and says plainly what happened.
 */
const TRUST_PRESENTATION: Record<
  CandidateCertificate["trustLevel"],
  { label: string; tier?: EvidenceTier; classes: string }
> = {
  verified: {
    label: "Issuer verified",
    tier: "verified",
    classes: "bg-surface-subtle text-ink",
  },
  corroborated: {
    label: "Document checked",
    tier: "corroborated",
    classes: "bg-surface-subtle text-ink",
  },
  self_reported: {
    label: "Self-reported",
    tier: "self-reported",
    classes: "bg-surface-subtle text-muted-foreground",
  },
  disputed: {
    label: "Could not confirm",
    classes: "bg-attention-bg text-attention",
  },
};

/**
 * How many of this skill's evidence sources actually have something.
 *
 * Square-cornered on purpose: the design system keeps every evidence
 * marker at zero radius so evidence never looks like a pill or a tag.
 */
function EvidenceBar({ withEvidence, total }: { withEvidence: number; total: number }) {
  return (
    <span
      className="inline-flex items-center gap-1"
      title={`${withEvidence} of ${total} evidence sources`}
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={cn("block w-1.5 h-3", i < withEvidence ? "bg-portal" : "bg-hairline")}
        />
      ))}
      <span className="ml-1 font-mono text-mono-score tabular-nums text-muted-foreground">
        {withEvidence}/{total}
      </span>
    </span>
  );
}

function SkillRow({ evidence }: { evidence: CandidateSkillEvidence }) {
  const [open, setOpen] = useState(false);
  const hasSupport = evidence.supportingEvidence.length > 0;

  return (
    <div className="py-sm border-b border-hairline last:border-0">
      <div className="flex items-center gap-md">
        <div className="flex-1 min-w-0">
          <p className="text-title-md text-ink truncate" title={evidence.skill}>{evidence.skill}</p>
          <div className="flex items-center gap-sm mt-1 flex-wrap">
            <EvidenceBar withEvidence={evidence.sourcesWithEvidence} total={evidence.totalSources} />
            <span className="text-body-sm text-muted-foreground">
              {/* The count used to be dropped on the floor: this read
                  "sources corroborating" with no number in front of it,
                  beside a bar whose fill was the only clue how many. */}
              {evidence.sourcesWithEvidence === 0
                ? "nothing backing this up yet"
                : `${evidence.sourcesWithEvidence} of ${evidence.totalSources} back this up`}
            </span>
          </div>
        </div>

        <div className="text-right shrink-0">
          <p className="font-mono text-mono-score tabular-nums text-ink leading-none">
            {evidence.skillScore.toFixed(1)}
            <span className="text-muted-foreground">/5</span>
          </p>
          {evidence.selfRating !== null && (
            <p className="mt-0.5 text-body-sm text-muted-foreground">
              self-rated {evidence.selfRating}
            </p>
          )}
        </div>

        {hasSupport && (
          <button
            type="button"
            onClick={() => setOpen(o => !o)}
            aria-expanded={open}
            aria-label={`Supporting evidence for ${evidence.skill}`}
            className={cn(
              "shrink-0 text-muted-foreground hover:text-ink rounded-full p-1",
              "transition-colors duration-state-change",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]",
            )}
          >
            <ChevronDown aria-hidden="true" className={cn("h-4 w-4 transition-transform duration-state-change", open && "rotate-180")} />
          </button>
        )}
      </div>

      {open && hasSupport && (
        <ul className="mt-sm space-y-1 border-l-2 border-portal pl-md">
          {evidence.supportingEvidence.map((line, i) => (
            <li key={i} className="text-body-sm text-muted-foreground">{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function VerifiedEvidence({
  skills, certificates,
}: {
  skills: CandidateSkillEvidence[];
  certificates: CandidateCertificate[];
}) {
  const [showAll, setShowAll] = useState(false);

  if (skills.length === 0 && certificates.length === 0) return null;

  // Lead with what's actually corroborated — that's what a recruiter is
  // scanning for. Unevidenced skills stay available but don't crowd it out.
  const corroborated = skills.filter(s => s.sourcesWithEvidence > 0);
  const unevidenced = skills.filter(s => s.sourcesWithEvidence === 0);
  const visible = showAll ? [...corroborated, ...unevidenced] : corroborated.slice(0, 8);

  const pathLabel = (key: string) =>
    CAREER_PATHS[key as CareerPathKey]?.label ?? key;

  // Scores are cached and only recomputed when the candidate revisits, so
  // an employer can be reading a months-old assessment. Disclose the age
  // rather than silently adjusting the number — the evidence timestamps
  // have already been discounted once, and discounting again by elapsed
  // time would double-count the same ageing.
  const staleness = oldestAssessment(skills.map(s => s.lastComputedAt));

  return (
    <Card className="space-y-md">
      <div>
        <h2 className="text-title-lg text-ink flex items-center gap-2">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 text-portal-text" />
          Evidence summary
        </h2>
        <p className="mt-1 text-body-sm text-muted-foreground flex items-start gap-1.5">
          <Info aria-hidden="true" className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          This is what we could check ourselves, rather than take on the candidate's
          word. A thin row usually just means they haven't done that work here yet —
          it isn't a mark against them.
        </p>
      </div>

      {skills.length > 0 && staleness.level !== "fresh" && (
        <p className={cn(
          "flex items-start gap-1.5 rounded-input px-3 py-2 text-body-sm",
          staleness.level === "stale"
            ? "bg-attention-bg text-attention"
            : "bg-surface-subtle text-muted-foreground",
        )}>
          <Clock aria-hidden="true" className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          Last assessed {staleness.label}, so this may be out of date.
        </p>
      )}

      {certificates.length > 0 && (
        <div>
          <p className="mb-sm text-label-md text-ink flex items-center gap-1.5">
            <Award aria-hidden="true" className="h-3.5 w-3.5" /> Certifications
          </p>
          <ul className="space-y-sm">
            {certificates.map((c, i) => {
              const p = TRUST_PRESENTATION[c.trustLevel];
              return (
                <li key={i} className="flex items-center justify-between gap-sm">
                  <div className="min-w-0">
                    <p className="text-body-md text-ink truncate" title={c.name}>{c.name}</p>
                    {c.issuer && <p className="text-body-sm text-muted-foreground truncate">{c.issuer}</p>}
                  </div>
                  <span className={cn(
                    "shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-label-md",
                    p.classes,
                  )}>
                    {p.tier && <EvidenceSquare tier={p.tier} />}
                    {p.label}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {visible.length > 0 && (
        <div>
          <p className="text-label-md text-ink">
            Assessed skills
            {skills[0] && (
              <span className="text-muted-foreground"> · {pathLabel(skills[0].careerPath)}</span>
            )}
          </p>
          <div>
            {visible.map(s => <SkillRow key={`${s.careerPath}-${s.skill}`} evidence={s} />)}
          </div>
        </div>
      )}

      {corroborated.length === 0 && unevidenced.length > 0 && !showAll && (
        <p className="text-body-sm text-muted-foreground">
          This candidate has rated themselves on {pluralize(unevidenced.length, "skill")}, but
          hasn't done anything here we can check those ratings against yet.
        </p>
      )}

      {(corroborated.length > 8 || unevidenced.length > 0) && (
        <button
          type="button"
          onClick={() => setShowAll(a => !a)}
          className={cn(
            "text-label-md text-ink underline underline-offset-4 rounded-cta",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
          )}
        >
          {showAll ? "Show less" : `Show all ${pluralize(skills.length, "assessed skill")}`}
        </button>
      )}
    </Card>
  );
}
