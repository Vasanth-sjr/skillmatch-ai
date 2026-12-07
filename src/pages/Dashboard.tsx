// Student dashboard.
//
// Everything on this page is derived from the signed-in student's own
// rows. Where a figure cannot be derived, the element is omitted rather
// than filled — the activity chart shows its empty state instead of a
// plausible-looking twelve weeks, and the target-path card is absent
// until a career goal exists.

import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { StudentLayout } from "@/components/dashboard/StudentLayout";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { CAREER_PATHS, CareerPathKey, SALARY_DISCLAIMER } from "@/data/careerPaths";
import { Download, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PageHeader, Card, StatBlock, ProgressBar, Inset,
} from "@/components/ds/Primitives";
import { FeaturedCard } from "@/components/ds/FeaturedCard";
import { ActivityChart } from "@/components/ds/ActivityChart";
import { StatusPill } from "@/components/ds/StatusPill";
import { EvidenceLegend } from "@/components/ds/EvidenceMarker";
import { EmptyState, SkeletonBlock, LoadingRegion } from "@/components/ds/States";
import { pluralize } from "@/lib/design/presentation";

interface ApplicationRow {
  id: string;
  status: string;
  applied_at: string;
  job: {
    id: string;
    title: string;
    career_domain: string | null;
    job_type: string;
    location: string | null;
    employer: { company_name: string | null; full_name: string | null } | null;
  } | null;
}

function shortDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** Which parts of the profile are filled in. Shown, not just scored. */
function profileChecks(profile: any) {
  return [
    { label: "Name", done: !!profile?.full_name },
    { label: "Headline", done: !!profile?.headline },
    { label: "Bio", done: !!profile?.bio },
    { label: "Career goal", done: !!profile?.career_goal },
    { label: "Skills", done: (profile?.skills?.length ?? 0) >= 3 },
    { label: "Experience", done: (profile?.experience?.length ?? 0) >= 1 },
    { label: "Education", done: (profile?.education?.length ?? 0) >= 1 },
    { label: "Projects", done: (profile?.projects?.length ?? 0) >= 1 },
    { label: "Certifications", done: (profile?.certifications?.length ?? 0) >= 1 },
    { label: "Links", done: !!(profile?.linkedin_url || profile?.github_url || profile?.portfolio_url) },
  ];
}

export default function Dashboard() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [matchedJobsCount, setMatchedJobsCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      setLoading(true);
      const [{ data: apps }, { count: matched }] = await Promise.all([
        (supabase as any)
          .from("applications")
          .select(`id, status, applied_at,
            job:job_postings!job_id(id, title, career_domain, job_type, location,
              employer:profiles!employer_id(company_name, full_name))`)
          .eq("applicant_id", user.id)
          .order("applied_at", { ascending: false })
          .limit(20),

        profile?.career_goal
          ? (supabase as any)
              .from("job_postings")
              .select("id", { count: "exact", head: true })
              .eq("career_domain", profile.career_goal)
              .eq("is_active", true)
          : Promise.resolve({ count: 0 }),
      ]);

      if (apps) setApplications(apps);
      setMatchedJobsCount(matched ?? 0);
      setLoading(false);
    };
    load();
  }, [user, profile?.career_goal]);

  const goalPath = profile?.career_goal ? CAREER_PATHS[profile.career_goal as CareerPathKey] : null;
  const checks = profileChecks(profile);
  const doneCount = checks.filter(c => c.done).length;
  const profileStrength = Math.round((doneCount / checks.length) * 100);
  const missing = checks.filter(c => !c.done).map(c => c.label);

  const totalApps = applications.length;
  const shortlisted = applications.filter(
    a => a.status === "shortlisted" || a.status === "hired",
  ).length;

  // The only dated student events this app stores are applications.
  // The chart says so rather than implying it tracks more.
  const activity = useMemo(
    () => applications.map(a => ({ date: a.applied_at })),
    [applications],
  );

  /**
   * Exports what this student actually has.
   *
   * The previous version wrote a fixed string — "Courses Enrolled,12",
   * "Skill Match Accuracy,87%" — regardless of the account. None of
   * those numbers existed anywhere in the database.
   */
  const downloadReport = () => {
    const rows: string[][] = [
      ["SkillMatch AI — your data"],
      ["Generated", new Date().toISOString().slice(0, 10)],
      [],
      ["Metric", "Value"],
      ["Applications sent", String(totalApps)],
      ["Shortlisted or hired", String(shortlisted)],
      ["Skills listed", String(profile?.skills?.length ?? 0)],
      ["Profile completeness", `${profileStrength}%`],
      ["Career goal", goalPath?.label ?? "not set"],
      [],
      ["Application", "Company", "Status", "Applied"],
      ...applications.map(a => [
        a.job?.title ?? "Unknown role",
        a.job?.employer?.company_name ?? a.job?.employer?.full_name ?? "Unknown",
        a.status,
        a.applied_at?.slice(0, 10) ?? "",
      ]),
    ];

    const csv = rows
      .map(r => r.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `skillmatch-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <StudentLayout>
      <PageHeader
        title="Career Overview"
        subtitle="Your applications, skills and next steps, all in one place."
        actions={
          <Button variant="outline" size="sm" onClick={downloadReport}>
            <Download aria-hidden="true" />
            <span className="hidden sm:inline">Download report</span>
          </Button>
        }
      />

      <div className="space-y-md">
        {/* ── The one gradient surface on this page ─────────────────── */}
        <FeaturedCard
          chip={goalPath ? goalPath.label : "No career goal set"}
          headline={goalPath ? "Your next best step" : "Set your career goal"}
          supporting={
            goalPath
              ? missing.length > 0
                ? `Add ${missing.slice(0, 2).join(" and ").toLowerCase()} to strengthen your profile.`
                : undefined
              : "Matching needs a target role before it can rank anything for you."
          }
          action={
            <Button asChild>
              <Link to={goalPath ? "/roadmap" : "/onboarding/jobseeker"}>
                {goalPath ? "Open roadmap" : "Choose a goal"}
              </Link>
            </Button>
          }
        />

        {/* ── Stat strip ────────────────────────────────────────────── */}
        <Card>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-lg">
            <StatBlock
              label="Applications sent"
              value={loading ? <SkeletonBlock className="h-8 w-12" /> : totalApps}
            />
            <StatBlock
              label="Shortlisted"
              value={loading ? <SkeletonBlock className="h-8 w-12" /> : shortlisted}
            />
            <StatBlock
              label="Jobs matching you"
              value={loading ? <SkeletonBlock className="h-8 w-12" /> : matchedJobsCount}
              delta={goalPath ? `in ${goalPath.label}` : "set a goal to see matches"}
            />
            <StatBlock
              label="Profile strength"
              value={`${profileStrength}%`}
              delta={missing.length ? `${pluralize(missing.length, "section")} left` : "complete"}
            >
              <ProgressBar value={profileStrength} label={`Profile ${profileStrength}% complete`} />
            </StatBlock>
          </div>
        </Card>

        {/* ── Activity ──────────────────────────────────────────────── */}
        {loading ? (
          <LoadingRegion label="Loading your activity">
            <Card><SkeletonBlock className="h-56 w-full" /></Card>
          </LoadingRegion>
        ) : (
          <ActivityChart
            title="Application activity"
            noun="application"
            events={activity}
            emptyMessage="Activity appears here once you start applying to roles."
            staleMessage="Your applications are all older than 12 weeks, which is the window this chart covers."
          />
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-md">
          {/* ── Recent applications ─────────────────────────────────── */}
          <Card className="lg:col-span-2">
            <div className="flex items-center justify-between gap-md mb-md">
              <h2 className="text-title-lg text-ink">Recent applications</h2>
              <Link
                to="/applications"
                className="text-label-md text-ink underline underline-offset-4 shrink-0"
              >
                View all
              </Link>
            </div>

            {loading ? (
              <LoadingRegion label="Loading applications">
                <div className="space-y-sm">
                  {[0, 1, 2].map(i => <SkeletonBlock key={i} className="h-12 w-full" />)}
                </div>
              </LoadingRegion>
            ) : applications.length === 0 ? (
              <EmptyState
                title="No applications yet"
                description="Roles you apply to will be tracked here with their status."
                action={<Button asChild><Link to="/careers">Browse careers</Link></Button>}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px]">
                  <thead>
                    <tr className="bg-surface-subtle">
                      <th scope="col" className="text-left text-label-md text-muted-foreground px-3 py-2 rounded-l-full">Role</th>
                      <th scope="col" className="text-left text-label-md text-muted-foreground px-3 py-2">Status</th>
                      <th scope="col" className="text-left text-label-md text-muted-foreground px-3 py-2 rounded-r-full">Applied</th>
                    </tr>
                  </thead>
                  <tbody>
                    {applications.slice(0, 5).map(app => {
                      const company = app.job?.employer?.company_name
                        ?? app.job?.employer?.full_name
                        ?? "Unknown company";
                      return (
                        <tr key={app.id} className="border-b border-hairline last:border-0">
                          <td className="px-3 py-3 min-w-0">
                            <p className="text-title-md text-ink truncate" title={app.job?.title}>
                              {app.job?.title ?? "Unknown role"}
                            </p>
                            <p className="font-mono text-mono-score text-muted-foreground truncate" title={company}>
                              {company}
                            </p>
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

          {/* ── Target path and next steps ──────────────────────────── */}
          <div className="space-y-md min-w-0">
            {goalPath && (
              <Card>
                <h2 className="text-title-lg text-ink">Target path</h2>
                <p className="mt-sm text-body-md text-ink">{goalPath.label}</p>
                <p className="mt-1 text-body-sm text-muted-foreground">{goalPath.tagline}</p>

                <Inset className="mt-md space-y-1.5">
                  <div className="flex items-center justify-between gap-md">
                    <span className="text-label-md text-muted-foreground">Salary range</span>
                    <span className="font-mono text-mono-score text-ink">{goalPath.salaryRange}</span>
                  </div>
                  <div className="flex items-center justify-between gap-md">
                    <span className="text-label-md text-muted-foreground">Demand</span>
                    <span className="text-label-md text-ink">{goalPath.demandLevel}</span>
                  </div>
                </Inset>

                <p className="mt-sm text-body-sm text-muted-foreground">{SALARY_DISCLAIMER}</p>
              </Card>
            )}

            {missing.length > 0 && (
              <Card>
                <h2 className="text-title-lg text-ink">Finish your profile</h2>
                <p className="mt-sm text-body-md text-muted-foreground">
                  {pluralize(missing.length, "section")} still empty.
                </p>
                <ul className="mt-md flex flex-wrap gap-1.5">
                  {missing.map(label => (
                    <li
                      key={label}
                      className="px-2.5 py-1 rounded-full bg-surface-subtle text-label-md text-ink"
                    >
                      {label}
                    </li>
                  ))}
                </ul>
                <Button variant="outline" size="sm" className="mt-md w-full" onClick={() => navigate("/profile")}>
                  Update profile <ArrowRight aria-hidden="true" />
                </Button>
              </Card>
            )}
          </div>
        </div>

        <footer className="pt-md border-t border-hairline">
          <EvidenceLegend />
        </footer>
      </div>
    </StudentLayout>
  );
}
