// Landing page.
//
// Neutral: black anchor, both accents side by side, no data-portal. The
// orange and azure appear once each, on the two role calls to action,
// because that is the only choice this page asks anyone to make.
//
// No fabricated proof. The design shows a stats band and testimonials;
// this product has no user numbers worth quoting and no customers to
// quote, so the page makes its case with what it actually does instead.

import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SkillMatchLogo } from "@/components/SkillMatchLogo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/AuthProvider";
import { EvidenceLegend } from "@/components/ds/EvidenceMarker";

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

      <header className="px-md md:px-xl py-md flex items-center justify-between gap-md">
        <SkillMatchLogo size="md" />
        <div className="flex items-center gap-sm shrink-0">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/login">Login</Link>
          </Button>
          <Button size="sm" asChild>
            <Link to="/register">Get Started</Link>
          </Button>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        {/* ── Hero ────────────────────────────────────────────────────
            The dot grid is decorative and sits behind the text at low
            contrast, so it never competes with it. */}
        <section
          className="relative px-md md:px-xl py-2xl md:py-[96px]"
          style={{
            backgroundImage: "radial-gradient(#E5E5E5 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        >
          <div className="max-w-[1280px] mx-auto text-center">
            {/* Two-tone: the first word recedes so the promise carries
                the weight. */}
            <h1 className="text-display-lg-mobile md:text-display-lg text-ink max-w-4xl mx-auto">
              <span className="text-muted-foreground">Match</span> Skills.
              <br className="hidden sm:block" />{" "}
              Accelerate Careers.
            </h1>

            <p className="mt-lg text-body-lg text-muted-foreground max-w-[56ch] mx-auto">
              Whether you're looking for your next opportunity or hiring top
              talent — SkillMatch AI connects the right people to the right roles.
            </p>

            <div className="mt-xl flex flex-col sm:flex-row items-center justify-center gap-sm">
              <Button variant="student" size="lg" className="w-full sm:w-auto" asChild>
                <Link to="/register?role=student">I'm a Job Seeker</Link>
              </Button>
              <Button variant="employer" size="lg" className="w-full sm:w-auto" asChild>
                <Link to="/register?role=employer">I'm Hiring</Link>
              </Button>
            </div>
          </div>
        </section>

        {/* ── What we do ─────────────────────────────────────────────── */}
        <section className="px-md md:px-xl pb-2xl">
          <div className="max-w-[1280px] mx-auto bg-canvas rounded-sidebar border border-hairline p-lg md:p-xl">
            <p className="text-label-md text-muted-foreground">( What do we do? )</p>

            <div className="mt-sm flex flex-col md:flex-row md:items-end md:justify-between gap-md">
              <h2 className="text-section-title text-ink max-w-[20ch]">
                Matching built on proof
              </h2>
              <p className="text-body-md text-muted-foreground md:text-right max-w-[44ch]">
                Anyone can list a skill. The difference is whether anything
                stands behind it.
              </p>
            </div>

            <ul className="mt-xl grid grid-cols-1 md:grid-cols-3 gap-md">
              {STEPS.map(step => (
                <li key={step.number} className="rounded-card bg-surface-subtle p-lg min-w-0">
                  <p className="font-mono text-mono-score tabular-nums text-muted-foreground">
                    {step.number}
                  </p>
                  <h3 className="mt-sm text-title-lg text-ink">{step.title}</h3>
                  <p className="mt-sm text-body-md text-muted-foreground">{step.body}</p>
                </li>
              ))}
            </ul>

            {/* The three evidence states, introduced on the page that
                explains the idea rather than only inside the product. */}
            <div className="mt-xl pt-lg border-t border-hairline">
              <EvidenceLegend />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-hairline px-md md:px-xl py-lg">
        <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-sm text-body-sm text-muted-foreground">
          <p>© 2026 SkillMatch AI · Bridging skills and opportunity</p>
          <p>
            Already have an account?{" "}
            <Link to="/login" className="text-ink underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
