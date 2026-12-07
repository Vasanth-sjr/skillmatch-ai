import { useEffect, useState } from "react";
import { StudentLayout } from "@/components/dashboard/StudentLayout";
import { PageHeader, Card } from "@/components/ds/Primitives";
import { FitScore } from "@/components/ds/FitScore";
import { EvidenceSquare } from "@/components/ds/EvidenceMarker";
import { EmptyState, SkeletonBlock, LoadingRegion } from "@/components/ds/States";
import { pluralize } from "@/lib/design/presentation";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/hooks/use-toast";
import { CAREER_PATHS, CareerPathKey } from "@/data/careerPaths";
import { Briefcase, MapPin, Clock, Building2, CheckCircle, Search, X, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface JobPosting {
  id: string;
  title: string;
  description: string | null;
  required_skills: string[];
  location: string | null;
  salary_range: string | null;
  job_type: string;
  work_mode: string | null;
  experience_level: string | null;
  career_domain: string | null;
  created_at: string;
  employer: { full_name: string | null; company_name: string | null } | null;
}

interface ApplyTarget {
  job: JobPosting;
  companyName: string;
  matchPct: number;
}

function relativeDate(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function calcMatch(job: JobPosting, userGoal: string | null, userSkills: string[]): number {
  let score = 0;
  if (userGoal && job.career_domain === userGoal) score += 60;
  const jobSkills = job.required_skills ?? [];
  const matched = jobSkills.filter(s =>
    userSkills.some(us => us.toLowerCase() === s.toLowerCase())
  ).length;
  score += Math.min(40, matched * 10);
  return Math.min(100, score);
}

function matchColor(pct: number) {
  if (pct >= 70) return "text-[--ag-success] bg-[--ag-success]/10 border-[--ag-success]/30";
  if (pct >= 40) return "text-[--ag-accent] bg-[--ag-accent]/10 border-[--ag-accent]/30";
  return "text-[--ag-muted] bg-[--ag-bg] border-[--ag-border]";
}

export default function Careers() {
  const { user, profile } = useAuth();
  const { toast } = useToast();

  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());
  const [applying, setApplying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [applyTarget, setApplyTarget] = useState<ApplyTarget | null>(null);
  const [coverNote, setCoverNote] = useState("");

  useEffect(() => {
    const load = async () => {
      if (!user) return;
      setLoading(true);

      const [{ data: jobData }, { data: appData }] = await Promise.all([
        (supabase as any)
          .from("job_postings")
          .select(`
            id, title, description, required_skills, location, salary_range,
            job_type, work_mode, experience_level, career_domain, created_at,
            employer:profiles!employer_id(full_name, company_name)
          `)
          .eq("is_active", true)
          .order("created_at", { ascending: false }),

        (supabase as any)
          .from("applications")
          .select("job_id")
          .eq("applicant_id", user.id),
      ]);

      if (jobData) setJobs(jobData);
      if (appData) setAppliedIds(new Set(appData.map((a: any) => a.job_id)));
      setLoading(false);
    };
    load();
  }, [user]);

  const openApplyModal = (job: JobPosting) => {
    const companyName = job.employer?.company_name ?? job.employer?.full_name ?? "Company";
    const matchPct = calcMatch(job, userGoal, userSkills);
    setCoverNote("");
    setApplyTarget({ job, companyName, matchPct });
  };

  const submitApply = async () => {
    if (!user || !applyTarget) return;
    setApplying(true);

    const { error } = await (supabase as any).from("applications").insert({
      job_id: applyTarget.job.id,
      applicant_id: user.id,
      status: "applied",
      cover_note: coverNote.trim() || null,
      applied_at: new Date().toISOString(),
    });

    if (error) {
      toast({ title: "Application failed", description: error.message, variant: "destructive" });
    } else {
      setAppliedIds(prev => new Set([...prev, applyTarget.job.id]));
      toast({ title: "Applied successfully!", description: `Your application to ${applyTarget.companyName} has been sent.` });
      setApplyTarget(null);
    }
    setApplying(false);
  };

  const userGoal = profile?.career_goal ?? null;
  const userSkills = profile?.skills ?? [];
  const matchedUserSkills = applyTarget
    ? (applyTarget.job.required_skills ?? []).filter(s =>
        userSkills.some(us => us.toLowerCase() === s.toLowerCase())
      )
    : [];

  const filtered = jobs.filter(j =>
    j.title.toLowerCase().includes(search.toLowerCase()) ||
    (j.location ?? "").toLowerCase().includes(search.toLowerCase()) ||
    (j.career_domain ?? "").toLowerCase().includes(search.toLowerCase())
  );

  const matched = filtered.filter(j => j.career_domain === userGoal);
  const others  = filtered.filter(j => j.career_domain !== userGoal);

  const goalPath = userGoal ? CAREER_PATHS[userGoal as CareerPathKey] : null;

  const JobCard = ({ job }: { job: JobPosting }) => {
    const pct = calcMatch(job, userGoal, userSkills);
    const hasApplied = appliedIds.has(job.id);
    const companyName = job.employer?.company_name ?? job.employer?.full_name ?? "Company";
    const domain = job.career_domain ? CAREER_PATHS[job.career_domain as CareerPathKey] : null;

    return (
      <div className="bg-surface border border-hairline rounded-card p-lg hover:bg-surface-subtle/40 transition-colors duration-state-change min-w-0">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 mb-2">
              <div className="h-9 w-9 rounded-full bg-surface-subtle flex items-center justify-center shrink-0">
                <Building2 className="h-5 w-5 stroke-[1.5] text-muted-foreground" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-title-lg text-ink truncate" title={job.title}>
                  {job.title}
                </h3>
                <p className="font-mono text-mono-score text-muted-foreground truncate" title={companyName}>
                  {companyName}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1 text-body-sm text-muted-foreground mb-3">
              {job.location && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{job.location}</span>}
              <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{job.job_type}</span>
              {job.work_mode && <span className="font-medium">{job.work_mode}</span>}
              {job.experience_level && <span className="font-medium">{job.experience_level}</span>}
              {job.salary_range && <span className="font-mono text-mono-score text-ink">{job.salary_range}</span>}
              <span className="font-mono text-mono-score">{relativeDate(job.created_at)}</span>
            </div>

            {domain && (
              <span className="text-label-md text-portal-text">{domain.label}</span>
            )}

            {job.required_skills?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {job.required_skills.map(s => {
                  const matches = userSkills.some(us => us.toLowerCase() === s.toLowerCase());
                  return (
                    <span key={s}
                      className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-label-md",
                        matches ? "bg-portal-tint text-ink" : "bg-surface-subtle text-muted-foreground"
                      )}>
                      {matches && <EvidenceSquare tier="self-reported" />}
                      {s}
                    </span>
                  );
                })}
              </div>
            )}

            {job.description && (
              <p className="text-body-md text-muted-foreground mt-3 line-clamp-2">{job.description}</p>
            )}
          </div>

          <div className="flex flex-col items-end gap-3 shrink-0">
            {pct > 0 && <FitScore value={pct} variant="pill" />}
            {hasApplied ? (
              <span className="inline-flex items-center gap-1.5 text-label-md text-muted-foreground">
                <CheckCircle className="h-5 w-5 stroke-[1.5]" aria-hidden="true" /> Applied
              </span>
            ) : (
              <Button size="sm" onClick={() => openApplyModal(job)} className="w-full sm:w-auto">
                Apply
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>

      {/* Apply modal */}
      {applyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setApplyTarget(null)} />
          <div role="dialog" aria-modal="true" aria-label="Apply to role" className="relative bg-surface border border-hairline rounded-card w-full max-w-lg shadow-lg">
            {/* Modal header */}
            <div className="flex items-start justify-between gap-md p-lg border-b border-hairline">
              <div>
                <p className="text-label-md text-muted-foreground mb-1">Applying to</p>
                <h2 className="text-title-lg text-ink">{applyTarget.job.title}</h2>
                <p className="text-body-md text-muted-foreground">{applyTarget.companyName}</p>
              </div>
              <button onClick={() => setApplyTarget(null)} aria-label="Close" className="shrink-0 inline-flex items-center justify-center h-11 w-11 -mr-2 -mt-2 rounded-full text-muted-foreground hover:text-ink hover:bg-surface-subtle transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]">
                <X className="h-5 w-5 stroke-[1.5]" />
              </button>
            </div>

            <div className="p-lg space-y-lg">
              {/* Match score */}
              {applyTarget.matchPct > 0 && (
                <div className="flex items-center gap-3 flex-wrap rounded-input bg-surface-subtle p-md">
                  <FitScore value={applyTarget.matchPct} variant="pill" />
                  {matchedUserSkills.length > 0 && (
                    <p className="text-body-sm text-muted-foreground min-w-0">
                      You list: <span className="text-ink">{matchedUserSkills.join(", ")}</span>
                    </p>
                  )}
                </div>
              )}

              {/* Cover note */}
              <div className="space-y-2">
                <label htmlFor="cover-note" className="block text-label-md text-ink">
                  Cover note <span className="text-muted-foreground">(optional)</span>
                </label>
                <textarea
                  id="cover-note"
                  value={coverNote}
                  onChange={e => setCoverNote(e.target.value)}
                  placeholder="Briefly introduce yourself and why you're a great fit for this role…"
                  rows={4}
                  maxLength={500}
                  className="w-full rounded-input border border-hairline bg-surface px-3 py-2 text-body-md text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] resize-none"
                />
                <p className="text-right font-mono text-mono-score text-muted-foreground">{coverNote.length}/500</p>
              </div>

              {/* Profile summary reminder */}
              <div className="text-body-sm text-muted-foreground rounded-input bg-surface-subtle p-md">
                Your profile (skills, experience, education) is automatically sent with your application.
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-sm p-lg pt-0">
              <Button onClick={submitApply} disabled={applying} className="flex-1">
                {applying ? "Sending…" : <><Send aria-hidden="true" /> Send application</>}
              </Button>
              <Button variant="outline" onClick={() => setApplyTarget(null)}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      <StudentLayout>
        <div className="space-y-6">
          <PageHeader
            title="Careers"
            subtitle={goalPath
              ? `Roles matched to your path: ${goalPath.label}`
              : "Browse all open positions"}
          />

          <div className="relative max-w-sm">
            <label htmlFor="job-search" className="sr-only">Search roles</label>
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none"
              aria-hidden="true"
            />
            <Input
              id="job-search"
              type="search"
              placeholder="Search by title, location…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          {loading ? (
            <LoadingRegion label="Loading roles">
              <div className="space-y-sm">
                {[1, 2, 3].map(i => <SkeletonBlock key={i} className="h-36 w-full rounded-card" />)}
              </div>
            </LoadingRegion>
          ) : filtered.length === 0 ? (
            <Card>
              <EmptyState
                title={search ? "No roles match that search" : "No roles posted yet"}
                description={search
                  ? "Try a shorter search, or clear it to see everything open."
                  : "Employers post roles here as they open. Nothing is listed right now."}
              />
            </Card>
          ) : (
            <div className="space-y-8">
              {/* Matched jobs */}
              {matched.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <h2 className="text-title-lg text-ink shrink-0">Matched for you</h2>
                    <div className="h-px flex-1 bg-hairline" />
                    <span className="shrink-0 font-mono text-mono-score tabular-nums text-muted-foreground">
                      {pluralize(matched.length, "role")}
                    </span>
                  </div>
                  {matched.map(job => <JobCard key={job.id} job={job} />)}
                </div>
              )}

              {/* Other jobs */}
              {others.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <h2 className="text-title-lg text-ink shrink-0">
                      {matched.length > 0 ? "Other opportunities" : "All opportunities"}
                    </h2>
                    <div className="h-px flex-1 bg-hairline" />
                    <span className="shrink-0 font-mono text-mono-score tabular-nums text-muted-foreground">
                      {pluralize(others.length, "role")}
                    </span>
                  </div>
                  {others.map(job => <JobCard key={job.id} job={job} />)}
                </div>
              )}
            </div>
          )}
        </div>
      </StudentLayout>
    </>
  );
}
