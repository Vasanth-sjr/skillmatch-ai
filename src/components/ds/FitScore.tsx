// One fit score component, used everywhere a fit score appears.
//
// The live audit found the same application showing "90% match" to the
// student and 65 to the employer. Whatever caused that upstream, the
// presentation layer should not be able to contribute to it: there is
// one component, it takes a number, and it bands that number one way.
//
// It renders the tier LABEL beside the number rather than relying on a
// colour ramp. Tiers that differ only by shade are unreadable to a
// colour-blind user and invisible in a printed report.

import { cn } from "@/lib/utils";
import { fitTier, formatScore, FitTier } from "@/lib/design/presentation";

/**
 * A tonal step of the portal accent per tier, plus gray for weak.
 *
 * Deliberately not a red-amber-green ramp: the palette has no red and no
 * green, and "weak fit" is not an error — it is a fact about a match.
 */
const TIER_STYLES: Record<FitTier, string> = {
  strong: "bg-portal text-on-portal",
  good: "bg-portal-tint text-ink",
  partial: "bg-surface-subtle text-ink",
  weak: "bg-surface-subtle text-muted-foreground",
};

export function FitScore({
  value,
  variant = "inline",
  className,
}: {
  value: number;
  /**
   * `inline` for table cells and dense rows — number, label, no fill.
   * `pill` where the score is the point of the element.
   */
  variant?: "inline" | "pill";
  className?: string;
}) {
  const { tier, label } = fitTier(value);
  const score = formatScore(value);
  const spoken = `Fit score ${score} out of 100, ${label}`;

  if (variant === "pill") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full",
          "font-mono text-mono-score tabular-nums",
          TIER_STYLES[tier],
          className,
        )}
        title={spoken}
      >
        <span aria-hidden="true">{score}</span>
        <span aria-hidden="true">{label}</span>
        <span className="sr-only">{spoken}</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-mono text-mono-score tabular-nums text-ink",
        className,
      )}
      title={spoken}
    >
      {/* A small square keyed to the tier, so the band is legible at a
          glance without the number having to be read. */}
      <span
        aria-hidden="true"
        className={cn(
          "inline-block w-2.5 h-2.5 shrink-0",
          tier === "strong" && "bg-ink",
          tier === "good" && "bg-portal",
          tier === "partial" && "bg-portal-tint border border-hairline",
          tier === "weak" && "border border-light-gray",
        )}
      />
      <span aria-hidden="true">{score} {label}</span>
      <span className="sr-only">{spoken}</span>
    </span>
  );
}
