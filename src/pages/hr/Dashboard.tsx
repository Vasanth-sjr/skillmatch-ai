// Employer dashboard.
//
// Every figure comes from this employer's own postings and the
// applications against them. Nothing is estimated and nothing is
// averaged across the platform.

import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { DashboardLayout } from "@/components/hr/DashboardLayout";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, Card, StatBlock } from "@/components/ds/Primitives";
import { FeaturedCard } from "@/components/ds/FeaturedCard";
import { ActivityChart } from "@/components/ds/ActivityChart";
import { PipelineBar } from "@/components/ds/PipelineBar";
import { StatusPill } from "@/components/ds/StatusPill";
import { EvidenceLegend } from "@/components/ds/EvidenceMarker";
import { EmptyState, SkeletonBlock, LoadingRegion } from "@/components/ds/States";
import { pluralize, initials } from "@/lib/design/presentation";

interface ApplicationSummary {
  id: string;
  status: string;
  applied_at: string;
  job_title: string;
  applicant_name: string | null;
  applicant_email: string | null;
}

interface JobRow {
  id: string;
  title: string;
  is_active: boolean;
  applications: {
    id: string; status: string; applied_at: string;
    applicant: { id: string; full_name: string | null; email: string | null; career_goal: string | null } | null;
  }[];
}

function shortDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function HRDashboard() {
  const { user, profile } = useAuth();

  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      setLoading(true);
      const { data } = await (supabase as any)
        .from("job_postings")
        .select(`
          id, title, is_active, created_at,
          applications:applications(
            id, status, applied_at,
            applicant:profiles!applicant_id(id, full_name, email, career_goal)
          )
        `)
        .eq("employer_id", user.id)
        .order("created_at", { ascending: false });

      if (data) setJobs(data);
      setLoading(false);
    };
    load();
  }, [user]);

  const companyName = profile?.company_name || profile?.full_name || "Your company";

  const activeJobs = jobs.filter(j => j.is_active).length;

  const allApps: ApplicationSummary[] = useMemo(() => jobs.flatMap(j =>
    (j.applications || []).map(a => ({
      id: a.id,
      status: a.status,
      applied_at: a.applied_at,
      job_title: j.title,
      applicant_name: a.applicant?.full_name ?? null,
      applicant_email: a.applicant?.email ?? null,
    }))
  ).sort((a, b) => new Date(b.applied_at).getTime() - new Date(a.applied_at).getTime()), [jobs]);

  const totalApps = allApps.length;
  // Only candidates actually sitting at "shortlisted".
  //
  // This used to count hires as well, so the stat read 2 while the
  // pipeline bar directly beneath it — and the same stat on Reports —
  // both read 1. One word cannot mean two things on one screen.
  const shortlisted = allApps.filter(a => a.status === "shortlisted").length;
  const hired = allApps.filter(a => a.status === "hired").length;
  const unreviewed = allApps.filter(a => a.status === "applied").length;

  const activity = useMemo(
    () => allApps.map(a => ({ date: a.applied_at })),
    [allApps],
  );

  return (
    <DashboardLayout>
      <PageHeader
        title="Hiring Overview"
        subtitle={companyName}
        actions={
          <Button size="sm" asChild>
            <Link to="/hr/jobs"><Plus aria-hidden="true" /> Post a job</Link>
          </Button>
        }
      />

      <div className="space-y-md">
        <FeaturedCard
          chip={activeJobs > 0 ? pluralize(activeJobs, "open role") : "No open roles"}
          headline={unreviewed > 0 ? "Candidates waiting on you" : "Your pipeline is up to date"}
          supporting={
            unreviewed > 0
              ? `${pluralize(unreviewed, "applicant")} not yet reviewed across your open roles.`
              : undefined
          }
          action={
            <Button asChild>
              <Link to="/hr/candidates">View candidates</Link>
            </Button>
          }
        />

        <Card>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-lg">
            <StatBlock
              label="Open roles"
              value={loading ? <SkeletonBlock className="h-8 w-12" /> : activeJobs}
              // Only worth saying when some postings are closed. It read
              // "6 postings in total" under a 6, which says nothing.
              delta={loading || jobs.length === activeJobs
                ? undefined
                : `${pluralize(jobs.length, "posting")} in total`}
            />
            <StatBlock
              label="Total applicants"
              value={loading ? <SkeletonBlock className="h-8 w-12" /> : totalApps}
            />
            <StatBlock
              label="Shortlisted"
              value={loading ? <SkeletonBlock className="h-8 w-12" /> : shortlisted}
              delta={totalApps > 0 ? `${Math.round((shortlisted / totalApps) * 100)}% of applicants` : undefined}
            />
            <StatBlock
              label="Hired"
              value={loading ? <SkeletonBlock className="h-8 w-12" /> : hired}
            />
          </div>
        </Card>

        <Card>
          {loading
            ? <LoadingRegion label="Loading pipeline"><SkeletonBlock className="h-16 w-full" /></LoadingRegion>
            : <PipelineBar statuses={allApps.map(a => a.status)} />}
        </Card>

        {loading ? (
          <LoadingRegion label="Loading applicant activity">
            <Card><SkeletonBlock className="h-56 w-full" /></Card>
          </LoadingRegion>
        ) : (
          <ActivityChart
            title="Applications received"
            noun="application"
            events={activity}
            // No streaks on the employer side. A streak is a measure of
            // your own habit, which is why it belongs on the student's
            // chart — an employer does not choose when applications
            // arrive, so "current streak 0d" reads as a reprimand for
            // something nobody did.
            showStreaks={false}
            emptyMessage="Applications appear here as candidates apply to your roles."
            staleMessage="Every application you have received is older than 12 weeks, which is the window this chart covers."
          />
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-md">
          {/* ── Recent applicants ───────────────────────────────────── */}
          <Card className="lg:col-span-2">
            <div className="flex items-center justify-between gap-md mb-md">
              <h2 className="text-title-lg text-ink">Recent applicants</h2>
              <Link to="/hr/candidates" className="text-label-md text-ink underline underline-offset-4 shrink-0">
                View all
              </Link>
            </div>

            {loading ? (
              <LoadingRegion label="Loading applicants">
                <div className="space-y-sm">
                  {[0, 1, 2].map(i => <SkeletonBlock key={i} className="h-12 w-full" />)}
                </div>
              </LoadingRegion>
            ) : allApps.length === 0 ? (
              <EmptyState
                title="No applicants yet"
                description="People who apply to your postings will appear here, ranked by evidence."
                action={<Button asChild><Link to="/hr/jobs">Post a job</Link></Button>}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px]">
                  <thead>
                    <tr className="bg-surface-subtle">
                      <th scope="col" className="text-left text-label-md text-muted-foreground px-3 py-2 rounded-l-full">Candidate</th>
                      <th scope="col" className="text-left text-label-md text-muted-foreground px-3 py-2">Role</th>
                      <th scope="col" className="text-left text-label-md text-muted-foreground px-3 py-2">Status</th>
                      <th scope="col" className="text-left text-label-md text-muted-foreground px-3 py-2 rounded-r-full">Applied</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allApps.slice(0, 5).map(app => {
                      const name = app.applicant_name ?? app.applicant_email ?? "Unnamed candidate";
                      return (
                        <tr key={app.id} className="border-b border-hairline last:border-0">
                          <td className="px-3 py-3 min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                aria-hidden="true"
                                className="shrink-0 inline-flex items-center justify-center h-8 w-8 rounded-full bg-surface-subtle text-label-md text-ink"
                              >
                                {initials(name)}
                              </span>
                              <span className="text-title-md text-ink truncate" title={name}>{name}</span>
                            </div>
                          </td>
                          <td className="px-3 py-3 min-w-0">
                            <span className="text-body-md text-muted-foreground truncate block" title={app.job_title}>
                              {app.job_title}
                            </span>
                          </td>
                          <td className="px-3 py-3"><StatusPill status={app.status} /></td>
                          <td className="px-3 py-3 font-mono text-mono-score text-muted-foreground whitespace-nowrap">
                            {shortDate(app.applied_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* ── Active postings ─────────────────────────────────────── */}
          <Card className="min-w-0">
            <h2 className="text-title-lg text-ink mb-md">Active postings</h2>

            {loading ? (
              <LoadingRegion label="Loading postings">
                <div className="space-y-sm">
                  {[0, 1].map(i => <SkeletonBlock key={i} className="h-10 w-full" />)}
                </div>
              </LoadingRegion>
            ) : jobs.filter(j => j.is_active).length === 0 ? (
              <EmptyState
                title="Nothing open"
                description="You have no active postings right now."
                action={<Button size="sm" asChild><Link to="/hr/jobs">Post a job</Link></Button>}
              />
            ) : (
              <ul className="space-y-sm">
                {jobs.filter(j => j.is_active).map(job => (
                  <li key={job.id} className="flex items-start justify-between gap-md min-w-0">
                    <Link
                      to="/hr/candidates"
                      className="text-body-md text-ink truncate hover:underline underline-offset-4"
                      title={job.title}
                    >
                      {job.title}
                    </Link>
                    {/* pluralize, because this read "1 applicants". */}
                    <span className="shrink-0 font-mono text-mono-score tabular-nums text-muted-foreground">
                      {pluralize(job.applications?.length ?? 0, "applicant")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <footer className="pt-md border-t border-hairline">
          <EvidenceLegend />
        </footer>
      </div>
    </DashboardLayout>
  );
}
