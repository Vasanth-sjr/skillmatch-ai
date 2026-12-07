// The evidence marker: a 10px square that says how well a claim is backed.
//
// This is the signature detail of the design language, and the one place
// where a visual shortcut would do real damage. Three rules hold it
// together:
//
//   1. It is ALWAYS paired with a text label. A filled square beside a
//      half-filled square beside an outlined square is a code nobody can
//      read, and for a colour-blind or screen-reader user it carries no
//      information at all. The marker decorates the word; it never
//      replaces it.
//   2. It stays a 0-radius square while everything around it is a pill.
//      That contrast is deliberate — it is how the eye finds it.
//   3. It never claims more than the data supports. `evidenceTier` maps
//      flags the app already stores; nothing here infers a tier.

import { cn } from "@/lib/utils";
import {
  EvidenceTier, EVIDENCE_LABELS, EVIDENCE_DESCRIPTIONS,
} from "@/lib/design/presentation";

/**
 * The square alone.
 *
 * Exported for the few dense layouts that render their own label beside
 * it. It is `aria-hidden` because the label carries the meaning — a
 * screen reader announcing "image, square" adds nothing.
 */
export function EvidenceSquare({ tier, className }: { tier: EvidenceTier; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block w-2.5 h-2.5 shrink-0",
        tier === "verified" && "bg-ink",
        tier === "corroborated" && "border border-portal",
        tier === "self-reported" && "border-[1.5px] border-ink",
        className,
      )}
      // The half-fill cannot be expressed in Tailwind utilities, and it
      // reads the portal accent so one component serves both portals.
      style={
        tier === "corroborated"
          ? { background: "linear-gradient(90deg, var(--portal-accent) 50%, transparent 50%)" }
          : undefined
      }
    />
  );
}

/** Marker plus its label. This is what pages should use. */
export function EvidenceMarker({
  tier,
  count,
  className,
}: {
  tier: EvidenceTier;
  /** Optional count, rendered in mono as data. */
  count?: number;
  className?: string;
}) {
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 text-body-sm text-muted-foreground", className)}
      title={EVIDENCE_DESCRIPTIONS[tier]}
    >
      <EvidenceSquare tier={tier} />
      {typeof count === "number" && (
        <span className="font-mono text-mono-score text-ink">{count}</span>
      )}
      {EVIDENCE_LABELS[tier]}
    </span>
  );
}

const TIERS: EvidenceTier[] = ["verified", "corroborated", "self-reported"];

/**
 * The legend, shown on every page that uses markers.
 *
 * Without it the three states are undocumented shapes. With it they are
 * a claim the product can be held to.
 */
export function EvidenceLegend({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-lg flex-wrap text-body-sm text-muted-foreground", className)}>
      <span className="text-label-md text-ink">Evidence markers:</span>
      {TIERS.map(tier => (
        <span key={tier} className="inline-flex items-center gap-1.5">
          <EvidenceSquare tier={tier} />
          {EVIDENCE_LABELS[tier]}
        </span>
      ))}
    </div>
  );
}

/**
 * The compact `9V · 5C · 4S` form for dense table rows.
 *
 * Abbreviations are only legible to someone who already knows the
 * system, so the full wording is always available: `title` for a mouse,
 * `aria-label` for a screen reader, and the abbreviations themselves
 * marked `aria-hidden` so the two are never read out together.
 */
export function EvidenceSummary({
  verified,
  corroborated,
  selfReported,
  className,
}: {
  verified: number;
  corroborated: number;
  selfReported: number;
  className?: string;
}) {
  const spoken = `${verified} verified, ${corroborated} corroborated, ${selfReported} self-reported`;

  return (
    <span
      className={cn("inline-flex items-center gap-1.5 font-mono text-mono-score text-ink", className)}
      title={spoken}
      aria-label={spoken}
    >
      <span aria-hidden="true" className="inline-flex items-center gap-1.5">
        <EvidenceSquare tier="verified" />
        {verified}V
        <span className="text-muted-foreground">·</span>
        <EvidenceSquare tier="corroborated" />
        {corroborated}C
        <span className="text-muted-foreground">·</span>
        <EvidenceSquare tier="self-reported" />
        {selfReported}S
      </span>
    </span>
  );
}
