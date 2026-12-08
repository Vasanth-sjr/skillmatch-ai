// One candidate, in full.
//
// This is the screen a hiring decision gets made on, so it leads with
// corroborated evidence and the candidate's own words, and keeps the
// status control beside the application it belongs to rather than
// floating at the top of the page.

import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/hr/DashboardLayout";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { CAREER_PATHS, CareerPathKey } from "@/data/careerPaths";
import {
  ArrowLeft, Briefcase, GraduationCap, Globe, Github, Linkedin,
  MapPin, Mail,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { VerifiedEvidence } from "@/components/hr/VerifiedEvidence";
import {
  loadCandidateSkillEvidence, loadCandidateCertificates, loadCandidateAnswers,
  CandidateSkillEvidence, CandidateCertificate, CandidateAnswer,
} from "@/lib/amsce/candidateEvidence";
import { CandidateAnswers } from "@/components/hr/CandidateAnswers";
import { recordHiringOutcome, HiringOutcome } from "@/lib/amsce/outcomeFeedback";
import { PageHeader, Card, Inset, Tag, Select } from "@/components/ds/Primitives";
import { StatusPill } from "@/components/ds/StatusPill";
import { EvidenceLegend } from "@/components/ds/EvidenceMarker";
import { EmptyState, SkeletonBlock, LoadingRegion } from "@/components/ds/States";
import { initials } from "@/lib/design/presentation";

// ─── Types ────────────────────────────────────────────────────────────────────

interface CandidateProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  headline: string | null;
  bio: string | null;
  location: string | null;
  career_goal: string | null;
  skills: string[];
  experience: any[];
  education: any[];
  linkedin_url: string | null;
  github_url: string | null;
  portfolio_url: string | null;
  certifications: any[];
}

interface ApplicationRow {
  id: string;
  status: string;
  applied_at: string;
  cover_note: string | null;
  job: { id: string; title: string } | null;
}

const STATUSES = ["applied", "reviewing", "shortlisted", "rejected", "hired"] as const;
type Status = typeof STATUSES[number];

const sentenceCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const STATUS_OPTIONS = STATUSES.map(s => ({ value: s, label: sentenceCase(s) }));

function longDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

// ─── Experience / Education normalizer ────────────────────────────────────────

function expLabel(e: any) {
  const start = e.startMonth && e.startYear ? `${e.startMonth} ${e.startYear}` : (e.startYear ?? e.duration ?? "");
  const end = e.current ? "Present" : (e.endMonth && e.endYear ? `${e.endMonth} ${e.endYear}` : (e.endYear ?? ""));
  return [start, end].filter(Boolean).join(" – ");
}

function eduLabel(e: any) {
  const start = e.startYear ?? "";
  const end = e.endYear ?? e.year ?? "";
  return [start, end].filter(Boolean).join(" – ");
}

/** A profile link, only ever rendered when the candidate supplied one. */
function ProfileLink({ href, icon: Icon, children }: { href: string; icon: typeof Globe; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full",
        "bg-surface-subtle text-label-md text-ink",
        "hover:bg-portal-tint transition-colors duration-state-change",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
      )}
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
      {children}
    </a>
  );
}

function SectionCard({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon?: typeof Globe;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <h2 className="text-title-lg text-ink mb-md flex items-center gap-2">
        {Icon && <Icon aria-hidden="true" className="h-4 w-4 text-portal-text" />}
        {title}
      </h2>
      {children}
    </Card>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CandidateView() {
  const { id } = useParams<{ id: string }>();  // profile ID of the candidate
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [candidate, setCandidate] = useState<CandidateProfile | null>(null);
  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<string | null>(null);
  const [skillEvidence, setSkillEvidence] = useState<CandidateSkillEvidence[]>([]);
  const [certificates, setCertificates] = useState<CandidateCertificate[]>([]);
  const [answers, setAnswers] = useState<CandidateAnswer[]>([]);

  useEffect(() => {
    if (!id || !user) return;
    const load = async () => {
      setLoading(true);
      const [{ data: profile }, { data: apps }] = await Promise.all([
        (supabase as any)
          .from("profiles")
          .select("id, full_name, email, headline, bio, location, career_goal, skills, experience, education, linkedin_url, github_url, portfolio_url, certifications")
          .eq("id", id)
          .single(),

        (supabase as any)
          .from("applications")
          .select("id, status, applied_at, cover_note, job:job_postings!job_id(id, title, employer_id)")
          .eq("applicant_id", id)
          .order("applied_at", { ascending: false }),
      ]);

      if (profile) {
        setCandidate(profile);
        // AMSCE evidence is loaded after the profile because the
        // certificate join needs the profile's certifications array.
        const [evidence, certs, sharedAnswers] = await Promise.all([
          loadCandidateSkillEvidence(id),
          loadCandidateCertificates(id, profile.certifications ?? []),
          // Returns [] when the candidate hasn't consented — the RLS
          // policy simply yields no rows, and we don't distinguish that
          // from having written nothing.
          loadCandidateAnswers(id),
        ]);
        setSkillEvidence(evidence);
        setCertificates(certs);
        setAnswers(sharedAnswers);
      }

      // Only show applications for this employer's jobs
      if (apps) {
        const myApps = apps.filter((a: any) => a.job?.employer_id === user.id);
        setApplications(myApps);
      }
      setLoading(false);
    };
    load();
  }, [id, user]);

  const updateStatus = async (appId: string, newStatus: string) => {
    setUpdating(appId);
    const { error } = await (supabase as any)
      .from("applications")
      .update({ status: newStatus })
      .eq("id", appId);

    if (error) {
      toast({ title: "Update failed", description: error.message, variant: "destructive" });
    } else {
      setApplications(prev => prev.map(a => a.id === appId ? { ...a, status: newStatus } : a));
      toast({ title: `Status updated to ${sentenceCase(newStatus)}` });

      // Freeze what AMSCE said at the moment of the decision. Reading the
      // live scores later would show what the engine thinks now, not what
      // this employer was actually shown when they decided.
      //
      // Fire-and-forget: feedback data is valuable but not worth blocking
      // a hiring workflow over.
      if (id && user && ["shortlisted", "rejected", "hired"].includes(newStatus)) {
        recordHiringOutcome(appId, id, user.id, newStatus as HiringOutcome, skillEvidence);
      }
    }
    setUpdating(null);
  };

  const goalPath = candidate?.career_goal ? CAREER_PATHS[candidate.career_goal as CareerPathKey] : null;

  const backLink = (
    <button
      type="button"
      onClick={() => navigate("/hr/candidates")}
      className={cn(
        "inline-flex items-center gap-2 text-label-md text-muted-foreground",
        "hover:text-ink transition-colors duration-state-change rounded-cta",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
      )}
    >
      <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" /> Back to candidates
    </button>
  );

  if (loading) {
    return (
      <DashboardLayout>
        <LoadingRegion label="Loading candidate">
          <div className="space-y-md">
            <SkeletonBlock className="h-40 w-full rounded-card" />
            <div className="grid lg:grid-cols-3 gap-md">
              {[0, 1, 2].map(i => <SkeletonBlock key={i} className="h-48 w-full rounded-card" />)}
            </div>
          </div>
        </LoadingRegion>
      </DashboardLayout>
    );
  }

  if (!candidate) {
    return (
      <DashboardLayout>
        <div className="mb-md">{backLink}</div>
        <Card>
          <EmptyState
            title="Candidate not found"
            description="This profile may have been removed, or the link may be wrong."
          />
        </Card>
      </DashboardLayout>
    );
  }

  const name = candidate.full_name ?? candidate.email ?? "Unnamed candidate";

  return (
    <DashboardLayout>
      <div className="mb-md">{backLink}</div>

      <PageHeader
        title={name}
        subtitle={candidate.headline ?? undefined}
      />

      <div className="space-y-md">
        {/* ── Identity ─────────────────────────────────────────────── */}
        <Card>
          <div className="flex items-start gap-md flex-wrap">
            <span
              aria-hidden="true"
              className="shrink-0 inline-flex items-center justify-center h-14 w-14 rounded-full bg-surface-subtle text-title-lg text-ink"
            >
              {initials(name)}
            </span>

            <div className="flex-1 min-w-0 space-y-sm">
              <div className="flex flex-wrap gap-x-lg gap-y-1 text-body-sm text-muted-foreground">
                {candidate.email && (
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <Mail aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    <span className="font-mono text-mono-score truncate" title={candidate.email}>{candidate.email}</span>
                  </span>
                )}
                {candidate.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin aria-hidden="true" className="h-3.5 w-3.5" /> {candidate.location}
                  </span>
                )}
                {goalPath && (
                  <span>Goal: <span className="text-ink">{goalPath.label}</span></span>
                )}
              </div>

              {(candidate.linkedin_url || candidate.github_url || candidate.portfolio_url) && (
                <div className="flex flex-wrap gap-2">
                  {candidate.linkedin_url && <ProfileLink href={candidate.linkedin_url} icon={Linkedin}>LinkedIn</ProfileLink>}
                  {candidate.github_url && <ProfileLink href={candidate.github_url} icon={Github}>GitHub</ProfileLink>}
                  {candidate.portfolio_url && <ProfileLink href={candidate.portfolio_url} icon={Globe}>Portfolio</ProfileLink>}
                </div>
              )}
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-md items-start">
          {/* ── Evidence and profile ───────────────────────────────── */}
          <div className="lg:col-span-2 space-y-md min-w-0">
            <VerifiedEvidence skills={skillEvidence} certificates={certificates} />

            <CandidateAnswers answers={answers} />

            {candidate.bio && (
              <SectionCard title="About">
                <p className="text-body-md text-muted-foreground leading-relaxed">{candidate.bio}</p>
              </SectionCard>
            )}

            {candidate.skills?.length > 0 && (
              <SectionCard title="Skills they list">
                {/* Self-reported, and marked as such. The corroborated
                    subset is shown by VerifiedEvidence above; repeating
                    a tick here would imply all of these are proven. */}
                <div className="flex flex-wrap gap-1.5">
                  {candidate.skills.map(s => (
                    <Tag
                      key={s}
                      tier="self-reported"
                      className={goalPath?.coreSkills?.includes(s) ? "bg-portal-tint" : undefined}
                    >
                      {s}
                    </Tag>
                  ))}
                </div>
                {goalPath && (
                  <p className="mt-sm text-body-sm text-muted-foreground">
                    Highlighted skills are core to their stated goal, {goalPath.label}.
                  </p>
                )}
              </SectionCard>
            )}

            {candidate.experience?.length > 0 && (
              <SectionCard title="Experience" icon={Briefcase}>
                <ol className="space-y-md">
                  {candidate.experience.map((e: any, i: number) => (
                    <li key={e.id ?? i} className="border-l-2 border-portal pl-md">
                      <p className="text-title-md text-ink">{e.title}</p>
                      <p className="text-body-md text-portal-text">{e.company}</p>
                      <p className="font-mono text-mono-score text-muted-foreground mt-0.5">{expLabel(e)}</p>
                      {e.description && (
                        <p className="mt-1 text-body-sm text-muted-foreground leading-relaxed">{e.description}</p>
                      )}
                    </li>
                  ))}
                </ol>
              </SectionCard>
            )}

            {candidate.education?.length > 0 && (
              <SectionCard title="Education" icon={GraduationCap}>
                <ol className="space-y-md">
                  {candidate.education.map((e: any, i: number) => (
                    <li key={e.id ?? i} className="border-l-2 border-portal pl-md">
                      <p className="text-title-md text-ink">{e.degree}</p>
                      {e.fieldOfStudy && <p className="text-body-sm text-muted-foreground">{e.fieldOfStudy}</p>}
                      <p className="text-body-md text-portal-text">{e.institution}</p>
                      <p className="font-mono text-mono-score text-muted-foreground mt-0.5">{eduLabel(e)}</p>
                    </li>
                  ))}
                </ol>
              </SectionCard>
            )}
          </div>

          {/* ── Their applications to your roles ───────────────────── */}
          <div className="min-w-0 lg:sticky lg:top-24">
            <SectionCard title="Applications to your roles">
              {applications.length === 0 ? (
                <EmptyState
                  title="None yet"
                  description="This candidate has not applied to any of your postings."
                />
              ) : (
                <ul className="space-y-md">
                  {applications.map(app => (
                    <li key={app.id}>
                      <Inset className="space-y-sm">
                        <div>
                          <p className="text-title-md text-ink">{app.job?.title ?? "A removed posting"}</p>
                          <p className="font-mono text-mono-score text-muted-foreground">
                            Applied {longDate(app.applied_at)}
                          </p>
                        </div>

                        {app.cover_note && (
                          <blockquote className="border-l-2 border-portal pl-md text-body-sm text-muted-foreground">
                            {app.cover_note}
                          </blockquote>
                        )}

                        <StatusPill status={app.status} />

                        {/* Bound to the stored status, with every stage
                            listed. The old control removed the current
                            status from its own options, so the box
                            displayed a stage this candidate was not at. */}
                        <Select
                          label={`Status for ${app.job?.title ?? "this application"}`}
                          value={app.status}
                          onChange={v => updateStatus(app.id, v)}
                          options={STATUS_OPTIONS}
                          disabled={updating === app.id}
                          size="sm"
                        />
                      </Inset>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>
        </div>

        <footer className="pt-md border-t border-hairline">
          <EvidenceLegend />
        </footer>
      </div>
    </DashboardLayout>
  );
}
