import { useEffect, useState } from "react";
import { StudentLayout } from "@/components/dashboard/StudentLayout";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import {
  Target, TrendingUp, Check, Minus,
  User, Zap,
} from "lucide-react";
import { PageHeader, Card, Inset, StatBlock, ProgressBar } from "@/components/ds/Primitives";
import { StatusPill } from "@/components/ds/StatusPill";
import { EmptyState, SkeletonBlock, LoadingRegion } from "@/components/ds/States";
import { pluralize } from "@/lib/design/presentation";

// ─── types ────────────────────────────────────────────────────────────────────

interface SkillDemand { skill: string; count: number; have: boolean }
interface AppFunnel  { status: string; count: number }

// Statuses are named by StatusPill rather than colour-coded here. The
// funnel bars encode a count, not a kind, so one colour is correct — and
// "hired" was styled purple, which is not in the palette at all.

// ─── profile completeness ────────────────────────────────────────────────────

function computeCompleteness(profile: ReturnType<typeof useAuth>["profile"]) {
  if (!profile) return { pct: 0, items: [] };
  const items = [
    { label: "Full name",     done: !!profile.full_name },
    { label: "Headline",      done: !!profile.headline },
    { label: "Bio",           done: !!profile.bio },
    { label: "Career goal",   done: !!profile.career_goal },
    { label: "Skills (5+)",   done: (profile.skills?.length || 0) >= 5 },
    { label: "Experience",    done: (profile.experience?.length || 0) > 0 },
    { label: "Education",     done: (profile.education?.length || 0) > 0 },
    { label: "GitHub URL",    done: !!profile.github_url },
    { label: "LinkedIn URL",  done: !!profile.linkedin_url },
    { label: "Portfolio URL", done: !!profile.portfolio_url },
  ];
  const pct = Math.round((items.filter(i => i.done).length / items.length) * 100);
  return { pct, items };
}

// ─── helper to normalize skill names ────────────────────────────────────────

function normSkill(s: string) {
  return s.toLowerCase().replace(/[\s.\-_]/g, "").replace(/js$/, "");
}

// ─── main component ─────────────────────────────────────────────────────────

const AIAnalysis = () => {
  const { user, profile } = useAuth();

  const [loading, setLoading]     = useState(true);
  const [jobCount, setJobCount]   = useState(0);
  const [skillDemand, setSkillDemand] = useState<SkillDemand[]>([]);
  const [appFunnel, setAppFunnel] = useState<AppFunnel[]>([]);
  const [totalApps, setTotalApps] = useState(0);

  const { pct: completeness, items: completenessItems } = computeCompleteness(profile);

  useEffect(() => {
    if (!user) return;

    const load = async () => {
      setLoading(true);
      const [jobsRes, appsRes] = await Promise.all([
        (supabase as any)
          .from("job_postings")
          .select("required_skills, career_domain")
          .eq("is_active", true),
        (supabase as any)
          .from("applications")
          .select("status")
          .eq("applicant_id", user.id),
      ]);

      // ── Skill demand ──
      const freq: Record<string, number> = {};
      const rawSkill: Record<string, string> = {}; // normalized → display
      for (const job of jobsRes.data || []) {
        for (const s of job.required_skills || []) {
          const n = normSkill(s);
          freq[n] = (freq[n] || 0) + 1;
          if (!rawSkill[n]) rawSkill[n] = s; // keep original casing
        }
      }
      const myNorms = new Set((profile?.skills || []).map(normSkill));
      const top = Object.entries(freq)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 15)
        .map(([norm, count]) => ({
          skill: rawSkill[norm],
          count,
          have: myNorms.has(norm),
        }));
      setSkillDemand(top);
      setJobCount(jobsRes.data?.length || 0);

      // ── Application funnel ──
      const statusMap: Record<string, number> = {};
      for (const app of appsRes.data || []) {
        statusMap[app.status] = (statusMap[app.status] || 0) + 1;
      }
      const funnel = Object.entries(statusMap).map(([status, count]) => ({
        status,
        count,
      }));
      setAppFunnel(funnel);
      setTotalApps(appsRes.data?.length || 0);

      setLoading(false);
    };

    load();
  }, [user?.id, profile?.skills]);

  // ── derived insights ──────────────────────────────────────────────────────
  const haveCount    = skillDemand.filter(s => s.have).length;
  const missingTop   = skillDemand.filter(s => !s.have).slice(0, 3);
  const shortlisted  = appFunnel.find(f => f.status === "shortlisted")?.count || 0;
  const shortlistPct = totalApps > 0 ? Math.round((shortlisted / totalApps) * 100) : 0;

  // Smart action items
  const actions: string[] = [];
  if (missingTop.length > 0)
    actions.push(`Add "${missingTop[0].skill}" to your skills — required in ${missingTop[0].count} active jobs.`);
  if (completeness < 70)
    actions.push("Complete your profile to 70%+ for better candidate ranking and visibility.");
  if (totalApps === 0)
    actions.push("Apply to at least 5 jobs to start building your application history.");
  else if (shortlistPct < 20 && totalApps >= 3)
    actions.push("Your shortlist rate is below 20% — refine skills to match job requirements.");

  const maxDemand = skillDemand[0]?.count || 1;

  return (
    <StudentLayout>
      <PageHeader
        title="Profile analysis"
        subtitle="Computed from the live postings on this platform and your own profile"
      />

      {loading ? (
        <LoadingRegion label="Analysing platform data">
          <div className="space-y-md">
            <SkeletonBlock className="h-24 w-full rounded-card" />
            <div className="grid lg:grid-cols-12 gap-md">
              <SkeletonBlock className="lg:col-span-7 h-80 w-full rounded-card" />
              <SkeletonBlock className="lg:col-span-5 h-80 w-full rounded-card" />
            </div>
          </div>
        </LoadingRegion>
      ) : (
        <div className="space-y-md">
          <Card>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-lg">
              <StatBlock label="Open roles on the platform" value={jobCount} />
              <StatBlock label="Skills in demand" value={skillDemand.length} />
              <StatBlock
                label="Your applications"
                value={totalApps}
                delta={totalApps > 0 ? `${shortlistPct}% shortlisted` : undefined}
              />
              <StatBlock
                label="Profile completeness"
                value={`${completeness}%`}
                delta={completeness >= 70 ? undefined : "Below 70%"}
              />
            </div>
          </Card>

          <div className="grid lg:grid-cols-12 gap-md items-start">
            {/* ── Skill demand ──────────────────────────────────────── */}
            <Card className="lg:col-span-7">
              <div className="flex items-start justify-between gap-md flex-wrap mb-md">
                <h2 className="text-title-lg text-ink flex items-center gap-2">
                  <TrendingUp aria-hidden="true" className="h-4 w-4 text-portal-text" />
                  What employers are asking for
                </h2>
                {skillDemand.length > 0 && (
                  <span className="shrink-0 font-mono text-mono-score tabular-nums text-muted-foreground">
                    You have {haveCount}/{skillDemand.length}
                  </span>
                )}
              </div>

              {skillDemand.length === 0 ? (
                <EmptyState
                  title="No postings to read yet"
                  description="This chart counts the skills required across every open role on the platform. There are none right now."
                />
              ) : (
                <>
                  <ul className="space-y-sm">
                    {skillDemand.map(({ skill, count, have }) => (
                      <li key={skill} className="flex items-center gap-md">
                        <span
                          className={cn(
                            "w-28 shrink-0 truncate text-body-sm",
                            have ? "text-ink" : "text-muted-foreground",
                          )}
                          title={skill}
                        >
                          {skill}
                        </span>
                        <ProgressBar
                          className="flex-1"
                          label={`${skill}: required in ${pluralize(count, "open role")}`}
                          value={(count / maxDemand) * 100}
                        />
                        <span className="w-8 shrink-0 text-right font-mono text-mono-score tabular-nums text-muted-foreground">
                          {count}
                        </span>
                        {have
                          ? <Check aria-label="On your profile" className="h-4 w-4 shrink-0 text-ink" />
                          : <Minus aria-label="Not on your profile" className="h-4 w-4 shrink-0 text-light-gray" />}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-md pt-md border-t border-hairline flex items-center gap-lg flex-wrap text-body-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Check aria-hidden="true" className="h-3.5 w-3.5 text-ink" /> On your profile
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Minus aria-hidden="true" className="h-3.5 w-3.5 text-light-gray" /> Not yet
                    </span>
                  </div>
                </>
              )}
            </Card>

            <div className="lg:col-span-5 space-y-md min-w-0">
              {/* ── Your applications ─────────────────────────────── */}
              <Card>
                <h2 className="text-title-lg text-ink flex items-center gap-2 mb-md">
                  <Target aria-hidden="true" className="h-4 w-4 text-portal-text" />
                  Where your applications stand
                </h2>

                {appFunnel.length === 0 ? (
                  <EmptyState
                    title="No applications yet"
                    description="Once you apply to a role, its progress shows here."
                  />
                ) : (
                  <ul className="space-y-md">
                    {appFunnel.map(({ status, count }) => (
                      <li key={status} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-sm">
                          <StatusPill status={status} />
                          <span className="font-mono text-mono-score tabular-nums text-ink">
                            {count} of {totalApps}
                          </span>
                        </div>
                        <ProgressBar
                          label={`${count} of ${totalApps} applications are ${status}`}
                          value={(count / Math.max(1, totalApps)) * 100}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {/* ── Profile completeness ──────────────────────────── */}
              <Card>
                <div className="flex items-center justify-between gap-md mb-sm">
                  <h2 className="text-title-lg text-ink flex items-center gap-2">
                    <User aria-hidden="true" className="h-4 w-4 text-portal-text" />
                    Profile completeness
                  </h2>
                  <span className="font-mono text-mono-kpi-mobile tabular-nums text-ink">
                    {completeness}%
                  </span>
                </div>

                <ProgressBar label="Profile completeness" value={completeness} />

                {/* Done items recede; what is left to do is the thing
                    worth reading, so it carries the ink. */}
                <ul className="mt-md grid grid-cols-2 gap-y-1.5">
                  {completenessItems.map(({ label, done }) => (
                    <li key={label} className="flex items-center gap-1.5">
                      {done
                        ? <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-ink" />
                        : <Minus aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-light-gray" />}
                      <span className={cn("text-body-sm", done ? "text-muted-foreground" : "text-ink")}>
                        {label}
                      </span>
                      <span className="sr-only">{done ? " — done" : " — still to do"}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </div>

          {/* ── What to do next ──────────────────────────────────────── */}
          {actions.length > 0 && (
            <Card>
              <h2 className="text-title-lg text-ink flex items-center gap-2 mb-md">
                <Zap aria-hidden="true" className="h-4 w-4 text-portal-text" />
                What would help most
              </h2>
              <ol className="space-y-sm">
                {actions.map((action, i) => (
                  <li key={i}>
                    <Inset className="flex items-start gap-md">
                      <span className="shrink-0 font-mono text-mono-score tabular-nums text-muted-foreground">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <p className="text-body-md text-ink">{action}</p>
                    </Inset>
                  </li>
                ))}
              </ol>
            </Card>
          )}
        </div>
      )}
    </StudentLayout>
  );
};

export default AIAnalysis;
