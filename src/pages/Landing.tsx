// Landing page.
//
// Neutral by design: black anchor, both accents side by side, no
// data-portal. Orange and azure each appear where they mean something —
// on the two role calls to action, and on the two columns that explain
// what each role gets — because choosing a side is the only thing this
// page asks anyone to do.
//
// ── NOTHING ON THIS PAGE IS INVENTED ─────────────────────────────────
//
// The reference design has a stats band ("3,500+ candidates matched",
// "95% hiring accuracy") and a wall of testimonials. This product has
// no user numbers worth quoting and no customers to quote, and a
// landing page that opens with a fabricated number is a strange way to
// introduce a product whose entire argument is that claims should be
// backed by evidence.
//
// So the page argues with what the code actually does. The weights in
// "What a score is made of" are `WEIGHT` from src/lib/fitScore.ts. The
// backing ladder is `BACKING_CREDIT` from the same file. Both are
// imported rather than retyped, so neither can quietly drift away from
// the scorer the way a hand-copied footnote did on the Reports page.

import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { SkillMatchLogo } from "@/components/SkillMatchLogo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/AuthProvider";
import { EvidenceSquare } from "@/components/ds/EvidenceMarker";
import { MatchDiagram } from "@/components/landing/MatchDiagram";
import { EVIDENCE_LABELS, EVIDENCE_DESCRIPTIONS, EvidenceTier } from "@/lib/design/presentation";
import { FIT_WEIGHTS, BACKING_LADDER } from "@/lib/fitScore";
import { cn } from "@/lib/utils";

const TIERS: EvidenceTier[] = ["verified", "corroborated", "self-reported"];

/** What each role actually gets. Every line is a screen that exists. */
const SIDES = [
  {
    role: "student" as const,
    eyebrow: "For people looking",
    title: "Show what you can do, not what you typed",
    rule: "border-t-student",
    points: [
      "Import a resume you already have — your skills are read from what you have actually done.",
      "Every skill carries its evidence, so a verified certificate never looks the same as a bare claim.",
      "Practise against real interview questions and get a score with the reasoning behind it.",
      "See exactly what is missing for the role you want, in the order worth doing it.",
      "Check your resume against the rules an applicant tracking system parses by.",
    ],
    cta: "Create a candidate account",
    href: "/register?role=student",
  },
  {
    role: "employer" as const,
    eyebrow: "For people hiring",
    title: "Rank on proof, and see where it came from",
    rule: "border-t-employer",
    points: [
      "Post a role with the skills it genuinely needs, not a keyword list.",
      "Candidates arrive ranked by fit, with the full breakdown behind every number.",
      "Open any score and see which evidence sits behind each skill.",
      "Record structured reviews your team can actually compare later.",
      "Check whether the score agrees with who you go on to hire — and stop trusting it if it does not.",
    ],
    cta: "Create an employer account",
    href: "/register?role=employer",
  },
];

/** How the product works, in the order it happens. */
const STEPS = [
  {
    number: "01",
    title: "Profile",
    body: "Import an existing resume or build one here. Skills are read from what you have actually done, not from a checklist.",
  },
  {
    number: "02",
    title: "Match",
    body: "Every skill carries its evidence. A claim backed by a verified certificate is not treated the same as one backed by nothing.",
  },
  {
    number: "03",
    title: "Hire",
    body: "Employers rank candidates by evidence rather than keywords, and see exactly which proof sits behind each score.",
  },
];

/** A section heading with its mono eyebrow, used four times below. */
function SectionHead({
  eyebrow, title, lede, className,
}: {
  eyebrow: string; title: string; lede?: string; className?: string;
}) {
  return (
    <div className={cn("flex flex-col lg:flex-row lg:items-end lg:justify-between gap-md", className)}>
      <div className="min-w-0">
        <p className="font-mono text-mono-score uppercase tracking-[0.08em] text-muted-foreground">
          {eyebrow}
        </p>
        <h2 className="mt-sm text-headline-lg-mobile sm:text-section-title text-ink max-w-[24ch] [text-wrap:balance]">
          {title}
        </h2>
      </div>
      {lede && (
        <p className="text-body-md text-muted-foreground lg:text-right max-w-[46ch]">
          {lede}
        </p>
      )}
    </div>
  );
}

const Landing = () => {
  const navigate = useNavigate();
  const { user, userRole, loading } = useAuth();

  // Already signed in: go straight to the right portal.
  useEffect(() => {
    if (!loading && user) {
      navigate(userRole === "employer" ? "/hr/dashboard" : "/dashboard", { replace: true });
    }
  }, [user, userRole, loading, navigate]);

  return (
    <div className="min-h-dvh bg-surface flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-toast focus:px-4 focus:py-2 focus:rounded-full focus:bg-ink focus:text-surface focus:text-label-lg"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-hairline bg-surface/85 backdrop-blur-md">
        <div className="max-w-[1180px] mx-auto px-md md:px-lg h-topbar flex items-center justify-between gap-md">
          <SkillMatchLogo size="md" />
          <div className="flex items-center gap-sm shrink-0">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/login">Login</Link>
            </Button>
            <Button size="sm" asChild>
              <Link to="/register">Get Started</Link>
            </Button>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        {/* ── Hero ──────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden px-md md:px-lg pt-2xl pb-xl md:pt-[112px] md:pb-[88px]">
          {/* The dot field used to be a flat rectangle that stopped at a
              hard horizontal edge halfway down the page, which read as
              a rendering seam. Masked to an ellipse, it dissolves into
              the page instead of ending. Decorative, so it sits behind
              the text and never under it. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage: "radial-gradient(#CFCFCF 1px, transparent 1px)",
              backgroundSize: "24px 24px",
              WebkitMaskImage: "radial-gradient(ellipse 78% 68% at 50% 36%, #000 25%, transparent 78%)",
              maskImage: "radial-gradient(ellipse 78% 68% at 50% 36%, #000 25%, transparent 78%)",
            }}
          />

          <div className="relative max-w-[1180px] mx-auto text-center">
            <p className="font-mono text-mono-score uppercase tracking-[0.1em] text-muted-foreground">
              Evidence-based skill matching
            </p>

            <h1 className="mt-md text-display-lg-mobile md:text-display-lg text-ink max-w-[16ch] mx-auto [text-wrap:balance]">
              Match Skills. Accelerate Careers.
            </h1>

            <p className="mt-lg text-body-lg text-muted-foreground max-w-[54ch] mx-auto">
              Anyone can list a skill. SkillMatch AI shows what is standing behind
              it — so candidates are read on what they have done, and employers can
              see where every score came from.
            </p>

            <div className="mt-xl flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-sm">
              <Button variant="student" size="xl" className="w-full sm:w-auto" asChild>
                <Link to="/register?role=student">I'm a Job Seeker</Link>
              </Button>
              <Button variant="employer" size="xl" className="w-full sm:w-auto" asChild>
                <Link to="/register?role=employer">I'm Hiring</Link>
              </Button>
            </div>

            <p className="mt-md text-body-sm text-muted-foreground">
              Free to join. Pick the side you are on — you can read the rest first.
            </p>

            {/* The signature detail of the product, introduced in the
                first screenful rather than buried at the bottom. */}
            <ul className="mt-xl flex flex-wrap items-center justify-center gap-x-xl gap-y-sm">
              {TIERS.map(tier => (
                <li key={tier} className="inline-flex items-center gap-2">
                  <EvidenceSquare tier={tier} />
                  <span className="text-label-md text-ink">{EVIDENCE_LABELS[tier]}</span>
                  <span className="text-body-sm text-muted-foreground hidden sm:inline">
                    {EVIDENCE_DESCRIPTIONS[tier]}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ── The diagram ───────────────────────────────────────────
            The reference puts decorative line art in this slot. A
            product arguing that numbers should show their working has
            no business opening with ornament, so the band is a worked
            example of the scoring instead. */}
        <section className="px-md md:px-lg pb-2xl">
          <div className="max-w-[1180px] mx-auto">
            <MatchDiagram />
          </div>
        </section>

        {/* ── Two sides ─────────────────────────────────────────────── */}
        <section className="px-md md:px-lg py-2xl border-t border-hairline">
          <div className="max-w-[1180px] mx-auto">
            <SectionHead
              eyebrow="Two sides, one record"
              title="The same evidence, read from both directions"
              lede="A candidate builds one profile. An employer reads that profile against one posting. Neither side is shown a number the other cannot account for."
            />

            <div className="mt-xl grid grid-cols-1 lg:grid-cols-2 gap-md">
              {SIDES.map(side => (
                <div
                  key={side.role}
                  className={cn(
                    "rounded-sidebar border border-hairline border-t-[3px] bg-canvas p-lg md:p-xl min-w-0",
                    side.rule,
                  )}
                >
                  <p className="font-mono text-mono-score uppercase tracking-[0.08em] text-muted-foreground">
                    {side.eyebrow}
                  </p>
                  <h3 className="mt-sm text-title-lg sm:text-headline-lg-mobile text-ink max-w-[26ch] [text-wrap:balance]">
                    {side.title}
                  </h3>

                  <ul className="mt-lg space-y-md">
                    {side.points.map(point => (
                      <li key={point} className="flex gap-sm text-body-md text-muted-foreground">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "mt-[9px] h-1.5 w-1.5 rounded-full shrink-0",
                            side.role === "student" ? "bg-student" : "bg-employer",
                          )}
                        />
                        <span className="min-w-0">{point}</span>
                      </li>
                    ))}
                  </ul>

                  <Link
                    to={side.href}
                    className={cn(
                      "mt-lg inline-flex items-center gap-1.5 text-label-lg text-ink",
                      "underline underline-offset-4 rounded-full",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
                      side.role === "student"
                        ? "focus-visible:ring-student"
                        : "focus-visible:ring-employer",
                    )}
                  >
                    {side.cta}
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── What a score is made of ───────────────────────────────── */}
        <section className="px-md md:px-lg py-2xl border-t border-hairline bg-canvas">
          <div className="max-w-[1180px] mx-auto">
            <SectionHead
              eyebrow="No black box"
              title="What a score is actually made of"
              lede="Every fit score on this platform is these three numbers added together. Not a model anyone has to take on trust — an arithmetic you can check."
            />

            <div className="mt-xl grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-lg items-start">
              {/* The 100 points, to scale. */}
              <div className="rounded-sidebar border border-hairline bg-surface p-lg md:p-xl min-w-0">
                <div className="flex h-3 w-full overflow-hidden rounded-full" aria-hidden="true">
                  {FIT_WEIGHTS.map((w, i) => (
                    <span
                      key={w.label}
                      style={{ width: `${w.max}%` }}
                      className={cn(
                        "h-full",
                        i === 0 ? "bg-ink" : i === 1 ? "bg-dark-gray" : "bg-light-gray",
                      )}
                    />
                  ))}
                </div>

                <dl className="mt-lg space-y-md">
                  {FIT_WEIGHTS.map((w, i) => (
                    <div key={w.label} className="flex items-baseline gap-sm">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "h-2.5 w-2.5 rounded-full shrink-0 translate-y-[1px]",
                          i === 0 ? "bg-ink" : i === 1 ? "bg-dark-gray" : "bg-light-gray",
                        )}
                      />
                      <dt className="flex-1 min-w-0 text-body-md text-ink">{w.label}</dt>
                      <dd className="font-mono text-mono-score tabular-nums text-muted-foreground shrink-0">
                        {w.max} pts
                      </dd>
                    </div>
                  ))}
                </dl>

                <p className="mt-lg pt-md border-t border-hairline text-body-sm text-muted-foreground">
                  Nothing is awarded for filling in profile fields, and nothing is
                  awarded for the number of rows in a section. A longer profile is
                  not a better one.
                </p>
              </div>

              {/* The backing ladder — the part that makes "proof" a
                  number rather than a slogan. */}
              <div className="rounded-sidebar border border-hairline bg-surface p-lg md:p-xl min-w-0">
                <h3 className="text-title-lg text-ink">
                  And what one skill is worth
                </h3>
                <p className="mt-sm text-body-md text-muted-foreground">
                  A required skill counts for its full weight only when something
                  stands behind it. The same word on two profiles is not worth the
                  same.
                </p>

                <ul className="mt-lg space-y-sm">
                  {BACKING_LADDER.map(step => (
                    <li key={step.backing} className="flex items-center gap-md">
                      <span className="flex-1 min-w-0 text-body-md text-ink">
                        {step.label}
                      </span>
                      <span className="w-20 h-1.5 rounded-full bg-surface-subtle overflow-hidden shrink-0">
                        <span
                          aria-hidden="true"
                          className="block h-full rounded-full bg-ink"
                          style={{ width: `${step.credit * 100}%` }}
                        />
                      </span>
                      <span className="w-12 text-right font-mono text-mono-score tabular-nums text-muted-foreground shrink-0">
                        {step.credit.toFixed(2)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── How it works ──────────────────────────────────────────── */}
        <section className="px-md md:px-lg py-2xl border-t border-hairline">
          <div className="max-w-[1180px] mx-auto">
            <SectionHead
              eyebrow="What do we do?"
              title="Matching built on proof"
              lede="Anyone can list a skill. The difference is whether anything stands behind it."
            />

            <ol className="mt-xl grid grid-cols-1 md:grid-cols-3 gap-px bg-hairline rounded-sidebar overflow-hidden border border-hairline">
              {STEPS.map(step => (
                <li key={step.number} className="bg-surface p-lg md:p-xl min-w-0">
                  <p className="font-mono text-mono-kpi tabular-nums text-light-gray">
                    {step.number}
                  </p>
                  <h3 className="mt-md text-title-lg text-ink">{step.title}</h3>
                  <p className="mt-sm text-body-md text-muted-foreground">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Closing ───────────────────────────────────────────────── */}
        <section className="px-md md:px-lg pb-2xl">
          <div className="max-w-[1180px] mx-auto rounded-sidebar bg-ink px-lg py-2xl md:px-2xl text-center">
            <h2 className="text-headline-lg-mobile sm:text-headline-lg text-surface max-w-[20ch] mx-auto [text-wrap:balance]">
              Start with what you have already done
            </h2>
            <p className="mt-md text-body-lg text-light-gray max-w-[52ch] mx-auto">
              Upload a resume, or post a role. Either way it takes a few minutes,
              and nothing is scored until there is something to score.
            </p>

            <div className="mt-xl flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-sm">
              <Button variant="student" size="xl" className="w-full sm:w-auto" asChild>
                <Link to="/register?role=student">I'm a Job Seeker</Link>
              </Button>
              <Button variant="employer" size="xl" className="w-full sm:w-auto" asChild>
                <Link to="/register?role=employer">I'm Hiring</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-hairline px-md md:px-lg py-xl">
        <div className="max-w-[1180px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-md">
          <div className="flex flex-col sm:flex-row items-center gap-sm sm:gap-md text-center sm:text-left">
            <SkillMatchLogo size="sm" />
            <p className="text-body-sm text-muted-foreground">
              © 2026 SkillMatch AI · Bridging skills and opportunity
            </p>
          </div>
          <p className="text-body-sm text-muted-foreground">
            Already have an account?{" "}
            <Link
              to="/login"
              className="text-ink underline underline-offset-4 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
            >
              Sign in
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
