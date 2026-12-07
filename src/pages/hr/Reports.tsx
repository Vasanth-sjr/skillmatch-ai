// Employer reporting: pipeline, and candidates ranked by fit.
//
// ── THE FOOTNOTE USED TO LIE ─────────────────────────────────────────
//
// This page carried the line "Fit Score = Skills (40) + Domain (20) +
// Experience (20) + Portfolio (10) + Profile (10)" directly beneath a
// breakdown reading Sk/70, Do/15, Cr/15. The footnote described a
// weighting the scorer had stopped using; the numbers beside it were the
// real ones. Its own five-band colour legend (80/65/50/35) disagreed with
// the scorer's bands as well.
//
// Both are now derived rather than typed: the weights come from
// `FIT_WEIGHTS`, and the bands come from `fitTier` by way of `FitScore`,
// which is the single component that bands a score anywhere in the app.

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalibrationPanel } from "@/components/hr/CalibrationPanel";
import { useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/hr/DashboardLayout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { CAREER_PATHS, CareerPathKey } from "@/data/careerPaths";
import { calcFitScore } from "@/lib/fitScore";
import { cn } from "@/lib/utils";
import { ExternalLink } from "lucide-react";
import { PageHeader, Card, StatBlock, Select } from "@/components/ds/Primitives";
import { FitScore } from "@/components/ds/FitScore";
import { PipelineBar } from "@/components/ds/PipelineBar";
import { StatusPill } from "@/components/ds/StatusPill";
import {
  EmptyState, ErrorState, SkeletonBlock, LoadingRegion,
} from "@/components/ds/States";
import { fitTier, formatScore, initials, pluralize } from "@/lib/design/presentation";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ApplicationRow {
  id: string;
  status: string;
  applied_at: string;
  job: {
    id: string;
    title: string;
    required_skills: string[];
    career_domain: string | null;
  } | null;
  applicant: {
    id: string;
    full_name: string | null;
    email: string | null;
    headline: string | null;
    career_goal: string | null;
    skills: string[];
    experience: any[];
    projects: any[];
    certifications: any[];
    linkedin_url: string | null;
    github_url: string | null;
    portfolio_url: string | null;
    bio: string | null;
  } | null;
}

interface JobOption { id: string; title: string; required_skills: string[]; career_domain: string | null; }

/** The weights the scorer actually applies, stated once. */
// Named the way a hiring manager would name them. "Domain" meant
// nothing to anybody outside the team that wrote the scorer: what it
// actually checks is whether the candidate says they are aiming at the
// kind of role this posting is for.
const FIT_WEIGHTS = [
  { label: "Skills you asked for", max: 70, key: "skillsScore" },
  { label: "Career direction", max: 15, key: "domainScore" },
  { label: "Relevant certificates", max: 15, key: "credentialScore" },
] as const;

/**
 * The tier legend, read off the same function `FitScore` uses.
 *
 * Hand-written bands drift from the code. These are probed from
 * `fitTier`, so if the thresholds move the legend moves with them.
 */
function tierLegend() {
  const out: { label: string; from: number; to: number }[] = [];
  for (let score = 100; score >= 0; score--) {
    const { label } = fitTier(score);
    const last = out[out.length - 1];
    if (last && last.label === label) last.from = score;
    else out.push({ label, from: score, to: score });
  }
  return out;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Reports() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [jobs, setJobs] = useState<JobOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [selectedJob, setSelectedJob] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "shortlisted" | "applied" | "reviewing">("all");

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);

    const [appsResult, jobsResult] = await Promise.all([
      (supabase as any)
        .from("applications")
        .select(`
          id, status, applied_at,
          job:job_postings!job_id(id, title, required_skills, career_domain),
          applicant:profiles!applicant_id(
            id, full_name, email, headline, career_goal, skills, bio,
            experience, projects, certifications,
            linkedin_url, github_url, portfolio_url
          )
        `)
        .order("applied_at", { ascending: false }),

      (supabase as any)
        .from("job_postings")
        .select("id, title, required_skills, career_domain")
        .eq("employer_id", user.id)
        .order("created_at", { ascending: false }),
    ]);

    // The old loader dropped errors on the floor and rendered an empty
    // report, which reads as "you have no applicants" when the truth is
    // "the query failed".
    const failure = appsResult.error ?? jobsResult.error;
    if (failure) {
      setError(failure);
      setLoading(false);
      return;
    }

    setApplications(appsResult.data ?? []);
    setJobs(jobsResult.data ?? []);
    setLoading(false);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  const stats = useMemo(() => ({
    total: applications.length,
    shortlisted: applications.filter(a => a.status === "shortlisted").length,
    hired: applications.filter(a => a.status === "hired").length,
    postings: jobs.length,
  }), [applications, jobs]);

  const ranked = useMemo(() => {
    const filtered = applications.filter(a => {
      const matchesJob = selectedJob === "all" || a.job?.id === selectedJob;
      const matchesStatus = statusFilter === "all" || a.status === statusFilter;
      return matchesJob && matchesStatus && !!a.applicant && !!a.job;
    });

    const jobForScoring = selectedJob !== "all"
      ? jobs.find(j => j.id === selectedJob) ?? null
      : null;

    return filtered
      .map(app => {
        const job = jobForScoring ?? app.job;
        const breakdown = app.applicant && job
          ? calcFitScore(
              {
                full_name: app.applicant.full_name,
                headline: app.applicant.headline,
                bio: app.applicant.bio,
                career_goal: app.applicant.career_goal,
                skills: app.applicant.skills ?? [],
                experience: app.applicant.experience ?? [],
                projects: app.applicant.projects ?? [],
                certifications: app.applicant.certifications ?? [],
                linkedin_url: app.applicant.linkedin_url,
                github_url: app.applicant.github_url,
                portfolio_url: app.applicant.portfolio_url,
              },
              { required_skills: job.required_skills ?? [], career_domain: job.career_domain }
            )
          : null;
        return { ...app, breakdown };
      })
      .sort((a, b) => (b.breakdown?.total ?? 0) - (a.breakdown?.total ?? 0));
  }, [applications, jobs, selectedJob, statusFilter]);

  // Rows are applications; this is how many different people they are.
  const distinctCandidates = useMemo(
    () => new Set(ranked.map(a => a.applicant?.id).filter(Boolean)).size,
    [ranked],
  );

  if (error) {
    return (
      <DashboardLayout>
        <PageHeader title="Reports" subtitle="Pipeline and candidate ranking" />
        <Card>
          <ErrorState
            title="Couldn't load your reports"
            error={error}
            onRetry={() => void load()}
          />
        </Card>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <PageHeader
        title="Reports"
        subtitle="Your pipeline, and candidates ranked by fit against your postings"
      />

      <div className="space-y-md">
        {/* Order matters here. The calibration panel used to open the
            page, so the first thing a hiring manager met was a
            methodological disclosure about a score, with their own
            application counts pushed below the fold. Their numbers come
            first now; the question of how far to trust the score sits
            at the bottom, where someone who has just read a ranking is
            ready for it. */}
        <Card>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-lg">
            <StatBlock
              label="Applications"
              value={loading ? <SkeletonBlock className="h-8 w-12" /> : stats.total}
            />
            <StatBlock
              label="Shortlisted"
              value={loading ? <SkeletonBlock className="h-8 w-12" /> : stats.shortlisted}
              delta={!loading && stats.total > 0 ? `${Math.round((stats.shortlisted / stats.total) * 100)}% of applicants` : undefined}
            />
            <StatBlock
              label="Hired"
              value={loading ? <SkeletonBlock className="h-8 w-12" /> : stats.hired}
            />
            {/* Counts every posting. The old label read "Active Jobs"
                while the query never filtered on is_active. */}
            <StatBlock
              label="Postings"
              value={loading ? <SkeletonBlock className="h-8 w-12" /> : stats.postings}
            />
          </div>
        </Card>

        <Card>
          {loading
            ? <LoadingRegion label="Loading pipeline"><SkeletonBlock className="h-16 w-full" /></LoadingRegion>
            : <PipelineBar statuses={applications.map(a => a.status)} />}
        </Card>

        {/* ── Ranking ──────────────────────────────────────────────── */}
        <Card>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-md mb-md">
            {/* One row is one application, not one person: somebody who
                applied to three of your postings is three rows, scored
                against three different sets of requirements. The old
                heading and the old footer both called them candidates,
                so five rows from two people read as five people. */}
            <h2 className="text-title-lg text-ink">Applications by fit</h2>

            <div className="flex gap-sm flex-wrap">
              <Select
                label="Filter by status"
                value={statusFilter}
                onChange={v => setStatusFilter(v as typeof statusFilter)}
                options={[
                  { value: "all", label: "All statuses" },
                  { value: "applied", label: "Applied" },
                  { value: "reviewing", label: "Reviewing" },
                  { value: "shortlisted", label: "Shortlisted" },
                ]}
                size="sm"
              />
              <Select
                label="Filter by job"
                value={selectedJob}
                onChange={setSelectedJob}
                options={[
                  { value: "all", label: "All jobs" },
                  ...jobs.map(j => ({ value: j.id, label: j.title })),
                ]}
                size="sm"
                className="sm:w-48"
              />
            </div>
          </div>

          {/* The tiers, named rather than colour-coded. */}
          <div className="flex flex-wrap gap-x-lg gap-y-1 mb-md text-body-sm text-muted-foreground">
            {tierLegend().map(t => (
              <span key={t.label}>
                <span className="font-mono text-mono-score text-ink">
                  {t.from}–{t.to}
                </span>{" "}
                {t.label}
              </span>
            ))}
          </div>

          {selectedJob === "all" && ranked.length > 0 && (
            <p className="mb-md text-body-sm text-muted-foreground">
              With all jobs shown, each candidate is scored against the posting they
              applied to, so the scores in this list are not measured against the
              same requirements. Pick one job to rank them on equal terms.
            </p>
          )}

          {loading ? (
            <LoadingRegion label="Scoring candidates">
              <div className="space-y-sm">
                {[0, 1, 2, 3, 4].map(i => <SkeletonBlock key={i} className="h-16 w-full rounded-input" />)}
              </div>
            </LoadingRegion>
          ) : ranked.length === 0 ? (
            <EmptyState
              title="Nothing to rank yet"
              description={
                applications.length === 0
                  ? "Once candidates apply to your postings, they appear here ordered by fit."
                  : "No candidate matches these filters."
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px]">
                  <thead>
                    <tr className="bg-surface-subtle">
                      <th scope="col" className="text-left text-label-md text-muted-foreground px-3 py-2 rounded-l-full w-10">#</th>
                      <th scope="col" className="text-left text-label-md text-muted-foreground px-3 py-2">Candidate</th>
                      <th scope="col" className="text-left text-label-md text-muted-foreground px-3 py-2">Applied for</th>
                      <th scope="col" className="text-left text-label-md text-muted-foreground px-3 py-2">Fit</th>
                      <th scope="col" className="text-left text-label-md text-muted-foreground px-3 py-2">Breakdown</th>
                      <th scope="col" className="px-3 py-2 rounded-r-full">
                        <span className="sr-only">Profile</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranked.map((app, i) => {
                      const p = app.applicant;
                      const goalPath = p?.career_goal ? CAREER_PATHS[p.career_goal as CareerPathKey] : null;
                      const name = p?.full_name ?? p?.email ?? "Unnamed candidate";

                      return (
                        <tr key={app.id} className="border-b border-hairline last:border-0">
                          <td className="px-3 py-3 font-mono text-mono-score tabular-nums text-muted-foreground">
                            {i + 1}
                          </td>

                          <td className="px-3 py-3 min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                aria-hidden="true"
                                className="shrink-0 inline-flex items-center justify-center h-8 w-8 rounded-full bg-surface-subtle text-label-md text-ink"
                              >
                                {initials(name)}
                              </span>
                              <div className="min-w-0">
                                <p className="text-title-md text-ink truncate" title={name}>{name}</p>
                                {goalPath && (
                                  <p className="text-body-sm text-muted-foreground truncate">{goalPath.label}</p>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="px-3 py-3 min-w-0">
                            <p className="text-body-md text-muted-foreground truncate" title={app.job?.title ?? undefined}>
                              {app.job?.title ?? "—"}
                            </p>
                            <div className="mt-1"><StatusPill status={app.status} /></div>
                          </td>

                          <td className="px-3 py-3">
                            {app.breakdown
                              ? <FitScore value={app.breakdown.total} variant="pill" />
                              : <span className="text-body-sm text-muted-foreground">—</span>}
                          </td>

                          <td className="px-3 py-3 font-mono text-mono-score text-muted-foreground whitespace-nowrap">
                            {app.breakdown && (
                              <>
                                {FIT_WEIGHTS.map(w => (
                                  <div key={w.key}>
                                    {w.label} {app.breakdown![w.key]}/{w.max}
                                  </div>
                                ))}
                              </>
                            )}
                          </td>

                          <td className="px-3 py-3">
                            {p?.id && (
                              <button
                                type="button"
                                onClick={() => navigate(`/hr/candidates/${p.id}`)}
                                aria-label={`Open ${name}'s profile`}
                                className={cn(
                                  "inline-flex items-center justify-center h-8 w-8 rounded-full",
                                  "border border-hairline text-muted-foreground",
                                  "hover:border-ink hover:text-ink transition-colors duration-state-change",
                                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]",
                                )}
                              >
                                <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Derived from FIT_WEIGHTS, so it cannot drift from the
                  scorer the way the hand-typed footnote did. */}
              <p className="mt-md text-body-sm text-muted-foreground">
                Fit is out of {formatScore(100)}:{" "}
                {FIT_WEIGHTS.map(w => `${w.label} ${w.max}`).join(" + ")}. A skill the
                candidate has shown evidence for — a checked certificate, work we can
                see — counts for more than one they have only listed.
              </p>
              <p className="mt-1 text-body-sm text-muted-foreground">
                {pluralize(ranked.length, "application")} ranked
                {distinctCandidates > 0 && distinctCandidates !== ranked.length
                  ? `, from ${pluralize(distinctCandidates, "candidate")}.`
                  : "."}
              </p>
            </>
          )}
        </Card>

        <CalibrationPanel employerId={user?.id} />
      </div>
    </DashboardLayout>
  );
}
