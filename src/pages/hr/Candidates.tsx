// The employer's candidate list.
//
// Everything on a row is this candidate's own data: their profile, their
// application, and the fit score computed from the two. Nothing is
// benchmarked against other applicants except the optional ranking,
// which is explicitly labelled as a sort.

import { useEffect, useMemo, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/hr/DashboardLayout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/hooks/use-toast";
import { CAREER_PATHS, CareerPathKey } from "@/data/careerPaths";
import { calcFitScore } from "@/lib/fitScore";
import { Input } from "@/components/ui/input";
import { Search, ExternalLink, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  PageHeader, Card, Inset, Tag, FilterPill, Select,
} from "@/components/ds/Primitives";
import { FitScore } from "@/components/ds/FitScore";
import { StatusPill } from "@/components/ds/StatusPill";
import { EvidenceSquare, EvidenceMarker, EvidenceLegend } from "@/components/ds/EvidenceMarker";
import { EmptyState, SkeletonBlock, LoadingRegion } from "@/components/ds/States";
import { pluralize, initials, EvidenceTier } from "@/lib/design/presentation";
import {
  loadCandidateEvidenceSummaries, loadEvidenceMaps, CandidateEvidenceSummary,
} from "@/lib/amsce/candidateEvidence";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Applicant {
  id: string;
  status: string;
  applied_at: string;
  cover_note: string | null;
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
    skills: string[];
    career_goal: string | null;
    headline: string | null;
    bio: string | null;
    experience: any[];
    projects: any[];
    certifications: any[];
    linkedin_url: string | null;
    github_url: string | null;
    portfolio_url: string | null;
  } | null;
}

interface JobOption { id: string; title: string; }

const STATUSES = ["applied", "reviewing", "shortlisted", "rejected", "hired"] as const;
type Status = typeof STATUSES[number];

const sentenceCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const STATUS_OPTIONS = STATUSES.map(s => ({ value: s, label: sentenceCase(s) }));

// Shown as tooltips on the required-skill chips, so a recruiter can tell
// why two candidates claiming the same skill rank differently.
const BACKING_LABEL: Record<string, string> = {
  corroborated: "Backed by independent evidence on the platform",
  demonstrated: "Appears in their experience or projects",
  claimed: "Listed in their skills, nothing further",
  none: "Not found in their profile",
};

// The four backing levels the scorer produces, expressed in the three
// evidence markers the design system defines. `none` gets no marker at
// all — an absent skill has nothing to mark.
const BACKING_TIER: Record<string, EvidenceTier | undefined> = {
  corroborated: "corroborated",
  demonstrated: "self-reported",
  claimed: "self-reported",
  none: undefined,
};

function relativeDate(iso: string) {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "—";
  const days = Math.floor((Date.now() - t) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Candidates() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [jobs, setJobs] = useState<JobOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [jobFilter, setJobFilter] = useState(searchParams.get("job") ?? "all");
  const [statusFilter, setStatusFilter] = useState<Status | "all">("all");
  const [updating, setUpdating] = useState<string | null>(null);
  const [sortByScore, setSortByScore] = useState(false);
  // Evidence filtering: the point of the whole evidence layer is to let a
  // recruiter skip profiles rather than open all of them, so this belongs
  // on the list, not one level in.
  const [evidenceFilter, setEvidenceFilter] = useState<"all" | "any" | "verified">("all");

  const fetchData = async () => {
    if (!user) return;
    setLoading(true);

    const [{ data: appData }, { data: jobData }] = await Promise.all([
      (supabase as any)
        .from("applications")
        .select(`
          id, status, applied_at, cover_note,
          job:job_postings!job_id(id, title, required_skills, career_domain),
          applicant:profiles!applicant_id(
            id, full_name, email, skills, career_goal, headline, bio,
            experience, projects, certifications,
            linkedin_url, github_url, portfolio_url
          )
        `)
        .order("applied_at", { ascending: false }),

      (supabase as any)
        .from("job_postings")
        .select("id, title")
        .eq("employer_id", user.id)
        .order("created_at", { ascending: false }),
    ]);

    if (appData) setApplicants(appData);
    if (jobData) setJobs(jobData);
    setLoading(false);
  };

  const [evidenceSummaries, setEvidenceSummaries] = useState<Record<string, CandidateEvidenceSummary>>({});
  // Per-skill corroboration, so a verified skill outranks a claimed one
  // when candidates are ordered by fit.
  const [evidenceMaps, setEvidenceMaps] = useState<Record<string, Record<string, { sourcesWithEvidence: number }>>>({});

  useEffect(() => { fetchData(); }, [user]);

  // Batched after the applicant list arrives — one query pair for every
  // candidate on screen rather than one per row.
  useEffect(() => {
    const ids = applicants.map((a: any) => a.applicant?.id).filter(Boolean);
    if (ids.length === 0) return;
    loadCandidateEvidenceSummaries(ids).then(setEvidenceSummaries);
    loadEvidenceMaps(ids).then(setEvidenceMaps);
  }, [applicants]);

  // Narrowing to one job makes the ranking meaningful, so turn it on.
  useEffect(() => {
    setSortByScore(jobFilter !== "all");
  }, [jobFilter]);

  const updateStatus = async (appId: string, newStatus: string) => {
    setUpdating(appId);
    const { error } = await (supabase as any)
      .from("applications")
      .update({ status: newStatus })
      .eq("id", appId);

    if (error) {
      toast({ title: "Update failed", description: error.message, variant: "destructive" });
    } else {
      setApplicants(prev => prev.map(a => a.id === appId ? { ...a, status: newStatus } : a));
      toast({ title: `Status updated to ${sentenceCase(newStatus)}` });
    }
    setUpdating(null);
  };

  const scored = useMemo(() => {
    return applicants.map((app) => {
      const breakdown = app.applicant && app.job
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
            {
              required_skills: app.job.required_skills ?? [],
              career_domain: app.job.career_domain,
            },
            evidenceMaps[app.applicant.id] ?? {},
          )
        : null;
      return { ...app, breakdown };
    });
  }, [applicants, evidenceMaps]);

  const filtered = useMemo(() => {
    let list = scored.filter((a) => {
      const name = a.applicant?.full_name?.toLowerCase() ?? "";
      const email = a.applicant?.email?.toLowerCase() ?? "";
      const job = a.job?.title?.toLowerCase() ?? "";
      const q = search.trim().toLowerCase();
      const matchesSearch = !q || name.includes(q) || email.includes(q) || job.includes(q);
      const matchesJob = jobFilter === "all" || a.job?.id === jobFilter;
      const matchesStatus = statusFilter === "all" || a.status === statusFilter;

      const ev = a.applicant?.id ? evidenceSummaries[a.applicant.id] : undefined;
      const matchesEvidence =
        evidenceFilter === "all" ||
        (evidenceFilter === "any" && (ev?.corroboratedSkills ?? 0) > 0) ||
        (evidenceFilter === "verified" && (ev?.verifiedCertificates ?? 0) > 0);

      return matchesSearch && matchesJob && matchesStatus && matchesEvidence;
    });

    if (sortByScore) {
      list = [...list].sort((a, b) => (b.breakdown?.total ?? 0) - (a.breakdown?.total ?? 0));
    }
    return list;
  }, [scored, search, jobFilter, statusFilter, sortByScore, evidenceFilter, evidenceSummaries]);

  const counts: Record<string, number> = { all: applicants.length };
  STATUSES.forEach(s => { counts[s] = applicants.filter(a => a.status === s).length; });

  const selectedJobTitle = jobs.find(j => j.id === jobFilter)?.title;

  const jobOptions = useMemo(
    () => [{ value: "all", label: "All jobs" }, ...jobs.map(j => ({ value: j.id, label: j.title }))],
    [jobs],
  );

  return (
    <DashboardLayout>
      <PageHeader
        title="Candidates"
        subtitle={
          selectedJobTitle
            ? `Applicants for ${selectedJobTitle}, ranked by fit`
            : "Everyone who has applied to your postings"
        }
        actions={
          <button
            type="button"
            onClick={() => setSortByScore(v => !v)}
            aria-pressed={sortByScore}
            className={cn(
              "inline-flex items-center gap-2 px-4 h-10 rounded-cta text-label-lg",
              "transition-colors duration-state-change",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
              sortByScore
                ? "bg-ink text-surface"
                : "bg-surface border border-hairline text-ink hover:bg-surface-subtle",
            )}
          >
            <ArrowUpDown aria-hidden="true" className="h-4 w-4" />
            Rank by fit
          </button>
        }
      />

      <div className="space-y-md">
        {/* ── Filters ──────────────────────────────────────────────── */}
        <Card className="space-y-md">
          <div className="flex flex-col sm:flex-row gap-sm">
            <div className="relative flex-1 min-w-0">
              <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label="Search candidates"
                placeholder="Search by name, email or role"
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-9 h-10 rounded-input border-hairline bg-surface"
              />
            </div>
            <Select
              label="Filter by job"
              value={jobFilter}
              onChange={setJobFilter}
              options={jobOptions}
              className="sm:w-56"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {(["all", ...STATUSES] as const).map(s => (
              <FilterPill
                key={s}
                selected={statusFilter === s}
                onClick={() => setStatusFilter(s)}
              >
                {s === "all" ? "All" : sentenceCase(s)}
                <span className="ml-1.5 font-mono tabular-nums opacity-70">{counts[s] ?? 0}</span>
              </FilterPill>
            ))}
          </div>

          {/* Evidence filter — narrowing to candidates whose claims are
              independently backed is the screening step this platform
              exists to make possible. */}
          <div className="pt-md border-t border-hairline space-y-sm">
            <p className="text-label-md text-ink">Evidence</p>
            <div className="flex flex-wrap gap-2">
              {([
                ["all", "All candidates"],
                ["any", "Has corroborated skills"],
                ["verified", "Has a verified certificate"],
              ] as const).map(([key, label]) => (
                <FilterPill
                  key={key}
                  selected={evidenceFilter === key}
                  onClick={() => setEvidenceFilter(key)}
                >
                  {label}
                </FilterPill>
              ))}
            </div>
            {evidenceFilter !== "all" && (
              <p className="text-body-sm text-muted-foreground">
                Candidates without evidence may simply not have used the platform yet.
              </p>
            )}
          </div>
        </Card>

        {/* ── Results ──────────────────────────────────────────────── */}
        {loading ? (
          <LoadingRegion label="Loading candidates">
            <div className="space-y-sm">
              {[0, 1, 2, 3].map(i => <SkeletonBlock key={i} className="h-32 w-full rounded-card" />)}
            </div>
          </LoadingRegion>
        ) : filtered.length === 0 ? (
          <Card>
            <EmptyState
              title={applicants.length === 0 ? "No applicants yet" : "No candidates match these filters"}
              description={
                applicants.length === 0
                  ? "People who apply to your postings will appear here, with the evidence behind each claim."
                  : "Clear a filter to widen the list."
              }
            />
          </Card>
        ) : (
          <div className="space-y-sm">
            <p className="text-body-sm text-muted-foreground">
              {pluralize(filtered.length, "candidate")}
              {sortByScore && " · ranked by fit"}
            </p>

            {filtered.map((app, rank) => {
              const p = app.applicant;
              const goalPath = p?.career_goal ? CAREER_PATHS[p.career_goal as CareerPathKey] : null;
              const isUpdating = updating === app.id;
              const ev = p?.id ? evidenceSummaries[p.id] : undefined;
              const name = p?.full_name ?? p?.email ?? "Unnamed candidate";

              return (
                <Card key={app.id} className="hover:border-portal transition-colors duration-state-change">
                  <div className="flex flex-col lg:flex-row lg:items-start gap-md">

                    {/* ── Candidate ─────────────────────────────── */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start gap-sm min-w-0">
                        {/* Position in the sort, not a medal: the old
                            gold/silver/bronze styling implied a verdict
                            the score does not support. */}
                        {sortByScore && (
                          <span
                            aria-label={`Position ${rank + 1} in this ranking`}
                            className={cn(
                              "shrink-0 inline-flex items-center justify-center h-9 w-9 rounded-full",
                              "font-mono text-mono-score tabular-nums",
                              rank === 0 ? "bg-portal-tint text-ink" : "bg-surface-subtle text-muted-foreground",
                            )}
                          >
                            {rank + 1}
                          </span>
                        )}

                        <span
                          aria-hidden="true"
                          className="shrink-0 inline-flex items-center justify-center h-9 w-9 rounded-full bg-surface-subtle text-label-md text-ink"
                        >
                          {initials(name)}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-sm flex-wrap">
                            <p className="text-title-lg text-ink truncate" title={name}>{name}</p>
                            <StatusPill status={app.status} />
                          </div>
                          {p?.email && (
                            <p className="font-mono text-mono-score text-muted-foreground truncate" title={p.email}>
                              {p.email}
                            </p>
                          )}
                        </div>
                      </div>

                      {p?.headline && (
                        <p className="mt-sm text-body-md text-muted-foreground">{p.headline}</p>
                      )}

                      <div className="mt-sm flex flex-wrap gap-x-lg gap-y-1 text-body-sm text-muted-foreground">
                        <span>
                          Applied to <span className="text-ink">{app.job?.title ?? "a removed posting"}</span>
                        </span>
                        {goalPath && <span>Goal: <span className="text-ink">{goalPath.label}</span></span>}
                        <span>{relativeDate(app.applied_at)}</span>
                      </div>

                      {/* Evidence this candidate actually has. Omitted
                          entirely when there is none — a row of zeroes
                          reads as a judgement on them rather than on
                          their platform history. */}
                      {ev && (ev.corroboratedSkills > 0 || ev.verifiedCertificates > 0) && (
                        <div className="mt-sm flex flex-wrap items-center gap-lg">
                          {ev.verifiedCertificates > 0 && (
                            <EvidenceMarker tier="verified" count={ev.verifiedCertificates} />
                          )}
                          {ev.corroboratedSkills > 0 && (
                            <EvidenceMarker tier="corroborated" count={ev.corroboratedSkills} />
                          )}
                        </div>
                      )}

                      {/* Their own skills. Matched ones carry a
                          self-reported marker rather than a tick: the
                          match is between two lists of words, which is
                          not proof of anything. */}
                      {p?.skills && p.skills.length > 0 && (
                        <div className="mt-md flex flex-wrap gap-1.5">
                          {p.skills.slice(0, 8).map(s => {
                            const isMatched = app.breakdown?.matchedSkills.some(
                              ms => ms.toLowerCase().includes(s.toLowerCase()) || s.toLowerCase().includes(ms.toLowerCase())
                            );
                            return (
                              <Tag
                                key={s}
                                tier={isMatched ? "self-reported" : undefined}
                                className={isMatched ? "bg-portal-tint" : undefined}
                              >
                                {s}
                              </Tag>
                            );
                          })}
                          {p.skills.length > 8 && (
                            <span className="self-center text-body-sm text-muted-foreground">
                              +{p.skills.length - 8} more
                            </span>
                          )}
                        </div>
                      )}

                      {/* ── Why this score ─────────────────────── */}
                      {app.breakdown && jobFilter !== "all" && (
                        <div className="mt-md pt-md border-t border-hairline">
                          <p className="text-label-md text-ink mb-sm">How this score is made up</p>
                          <div className="grid grid-cols-3 gap-sm">
                            {[
                              { label: "Skills", score: app.breakdown.skillsScore, max: 70 },
                              { label: "Domain", score: app.breakdown.domainScore, max: 15 },
                              { label: "Credentials", score: app.breakdown.credentialScore, max: 15 },
                            ].map(({ label, score, max }) => (
                              <Inset key={label}>
                                <p className="font-mono text-mono-score tabular-nums text-ink">
                                  {score}<span className="text-muted-foreground">/{max}</span>
                                </p>
                                <p className="mt-0.5 text-label-md text-muted-foreground">{label}</p>
                              </Inset>
                            ))}
                          </div>

                          {app.breakdown.assessments.length > 0 && (
                            <div className="mt-sm flex flex-wrap gap-1.5">
                              {app.breakdown.assessments.map((a: any) => {
                                const tier = BACKING_TIER[a.backing];
                                return (
                                  <span
                                    key={a.skill}
                                    title={`${a.skill} — ${BACKING_LABEL[a.backing] ?? "Backing unknown"}`}
                                    className={cn(
                                      "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-label-md",
                                      a.backing === "none"
                                        ? "bg-surface border border-dashed border-hairline text-muted-foreground"
                                        : "bg-surface-subtle text-ink",
                                    )}
                                  >
                                    {tier && <EvidenceSquare tier={tier} />}
                                    {a.skill}
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          {app.breakdown.missingSkills.length > 0 && (
                            <p className="mt-sm text-body-sm text-muted-foreground">
                              Not found in their profile: {app.breakdown.missingSkills.slice(0, 4).join(", ")}
                              {app.breakdown.missingSkills.length > 4 && ` and ${app.breakdown.missingSkills.length - 4} more`}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* ── Score and actions ─────────────────────── */}
                    <div className="shrink-0 lg:w-44 flex flex-row lg:flex-col items-stretch gap-sm">
                      {app.breakdown ? (
                        <div className="flex-1 lg:flex-none">
                          <FitScore value={app.breakdown.total} variant="pill" className="w-full justify-center" />
                          <p className="mt-1 text-center text-body-sm text-muted-foreground">
                            {app.breakdown.matchedSkills.length} of{" "}
                            {app.breakdown.matchedSkills.length + app.breakdown.missingSkills.length} required skills
                          </p>
                        </div>
                      ) : (
                        <p className="flex-1 lg:flex-none text-body-sm text-muted-foreground">
                          No fit score: this posting no longer lists its requirements.
                        </p>
                      )}

                      {p?.id && (
                        <button
                          type="button"
                          onClick={() => navigate(`/hr/candidates/${p.id}`)}
                          className={cn(
                            "inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-cta",
                            "bg-surface border border-hairline text-label-lg text-ink",
                            "hover:bg-surface-subtle transition-colors duration-state-change",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
                          )}
                        >
                          <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                          View profile
                        </button>
                      )}

                      {/* The select shows the stored status even when it
                          is not one of the five, instead of falling back
                          to "Applied" and inviting a silent overwrite. */}
                      <Select
                        label={`Status for ${name}`}
                        value={app.status}
                        onChange={v => updateStatus(app.id, v)}
                        options={STATUS_OPTIONS}
                        disabled={isUpdating}
                        size="sm"
                      />
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        <footer className="pt-md border-t border-hairline">
          <EvidenceLegend />
        </footer>
      </div>
    </DashboardLayout>
  );
}
