// The one gradient surface per screen.
//
// Student: black → #C10801 → #F16001 → #D9C3AB, a red-to-orange fade out
// of black. Employer: black → #004A6B → #00638E → #8CB9CC, the azure
// equivalent. Both come from --portal-feature, so this component never
// names a colour and works in either portal unchanged.
//
// Text sits on the LEFT, which is the dark end of the 135° gradient.
// That is not a layout preference — white text over the pale tail of
// either ramp (#D9C3AB, #8CB9CC) falls below 4.5:1 and becomes hard to
// read. Keeping the copy on the dark side is what makes it legible.
//
// The supporting line is optional on purpose. It is meant to be
// generated from real data, and when there is no data to generate it
// from the card renders without it rather than with something invented.

import { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function FeaturedCard({
  chip,
  headline,
  supporting,
  action,
  className,
}: {
  /** Small label above the headline, e.g. "AI Toolkit · Live data". */
  chip: string;
  headline: string;
  /** Omitted entirely when the data behind it is missing. */
  supporting?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-card p-lg md:p-xl bg-portal-feature",
        className,
      )}
    >
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-lg">
        {/* max-w keeps the copy on the dark end of the ramp. */}
        <div className="min-w-0 max-w-[52ch]">
          <p className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/15 text-label-md text-white">
            {chip}
          </p>
          <h2 className="mt-md text-section-title text-white [overflow-wrap:anywhere]">
            {headline}
          </h2>
          {supporting && (
            <p className="mt-sm text-body-md text-white/80">{supporting}</p>
          )}
        </div>

        {action && <div className="shrink-0">{action}</div>}
      </div>
    </section>
  );
}
