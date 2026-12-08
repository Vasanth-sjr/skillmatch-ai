// Shared frame for sign-in and registration.
//
// A 50/50 split above 1024px; below that the left panel is hidden and
// the form becomes a single centred column. Neutral styling — no
// data-portal — because this is where someone chooses a role, not
// somewhere they already have one.
//
// ── WHAT THE LEFT PANEL USED TO SAY ───────────────────────────────────
//
// "3,500+ Candidates Matched · 95% Hiring Accuracy · 150+ Companies".
// None of those numbers were real; there is no source for any of them in
// the database or anywhere else. They are gone. The panel now carries
// the evidence legend, which is both true and the one idea a new user
// most needs before they sign up.

import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { SkillMatchLogo } from "@/components/SkillMatchLogo";
import { EvidenceSquare } from "@/components/ds/EvidenceMarker";
import { EVIDENCE_LABELS, EVIDENCE_DESCRIPTIONS, EvidenceTier } from "@/lib/design/presentation";

const TIERS: EvidenceTier[] = ["verified", "corroborated", "self-reported"];

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-surface flex">
      {/* ── Left: brand and what the product is for ─────────────────── */}
      <aside
        className="hidden lg:flex lg:w-1/2 bg-canvas border-r border-hairline items-center justify-center p-xl"
        aria-label="About SkillMatch AI"
      >
        <div className="max-w-[440px]">
          <Link
            to="/"
            className="inline-flex rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
          >
            <SkillMatchLogo size="lg" />
          </Link>

          <p className="mt-xl text-section-title text-ink">
            Matching built on proof
          </p>
          <p className="mt-md text-body-lg text-muted-foreground">
            Anyone can list a skill. SkillMatch AI records what stands behind
            each one, so a claim and a credential are never read the same way.
          </p>

          <dl className="mt-xl space-y-md">
            {TIERS.map(tier => (
              <div key={tier} className="flex items-start gap-3">
                <span className="mt-1.5 shrink-0">
                  <EvidenceSquare tier={tier} />
                </span>
                <div className="min-w-0">
                  <dt className="text-label-lg text-ink">{EVIDENCE_LABELS[tier]}</dt>
                  <dd className="text-body-md text-muted-foreground">
                    {EVIDENCE_DESCRIPTIONS[tier]}
                  </dd>
                </div>
              </div>
            ))}
          </dl>
        </div>
      </aside>

      {/* ── Right: the form ─────────────────────────────────────────── */}
      <main className="flex-1 min-w-0 flex items-center justify-center p-md sm:p-xl">
        <div className="w-full max-w-[448px]">
          <Link
            to="/"
            className="lg:hidden inline-flex mb-xl rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
          >
            <SkillMatchLogo size="md" />
          </Link>

          <h1 className="text-page-title-mobile sm:text-page-title text-ink">{title}</h1>
          <p className="mt-sm text-body-md text-muted-foreground">{subtitle}</p>

          <div className="mt-xl">{children}</div>

          {footer && (
            <div className="mt-lg text-center text-body-md text-muted-foreground">
              {footer}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

/**
 * A labelled field with inline validation.
 *
 * The error is wired with aria-describedby and rendered in the attention
 * colour rather than red — the palette has no red, and an unfilled field
 * is not a danger.
 */
export function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-label-md text-ink">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-body-sm text-attention">
          {error}
        </p>
      )}
    </div>
  );
}
