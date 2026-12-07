import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { DashboardLayout } from "@/components/hr/DashboardLayout";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  Star, Plus, Loader2, Trash2, Check, ExternalLink, Minus, Clock, MessageSquareText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, Card, Inset, StatBlock, Select } from "@/components/ds/Primitives";
import { EmptyState, SkeletonBlock, LoadingRegion } from "@/components/ds/States";
import { pluralize } from "@/lib/design/presentation";
import { loadCandidateAnswers, CandidateAnswer } from "@/lib/amsce/candidateEvidence";
import { buildAnswerBrief, describeComposition } from "@/lib/interviews/answerSignals";

// ─── Types ────────────────────────────────────────────────────────────────────

type Recommendation = "strong_hire" | "hire" | "maybe" | "no_hire";

interface Review {
  id: string;
  candidate_id: string;
  application_id: string | null;
  overall_rating: number;
  technical_skills: number | null;
  communication: number | null;
  experience_fit: number | null;
  recommendation: Recommendation;
  comments: string | null;
  created_at: string;
  candidate?: { id: string; full_name: string | null; email: string | null; headline: string | null };
}

interface Applicant {
  candidateId: string;
  applicationId: string;
  name: string;
  jobTitle: string;
}

// A tonal ramp, not a traffic light. "No hire" is a verdict a reviewer
// is entitled to reach, not an error state, so it is the lightest step
// rather than a red one.
const RECOMMENDATION_META: Record<Recommendation, { label: string; classes: string }> = {
  strong_hire: { label: "Strong hire", classes: "bg-ink text-surface" },
  hire:        { label: "Hire",        classes: "bg-portal-tint text-ink" },
  maybe:       { label: "Maybe",       classes: "bg-surface-subtle text-ink" },
  no_hire:     { label: "No hire",     classes: "bg-surface-subtle text-muted-foreground" },
};

// Two of these were renamed to match what a reviewer can actually judge.
//
// "Communication" became "Written communication": the platform can see a
// candidate's written reasoning — their interview answers, shown in the
// form — but has no window onto how they speak.
//
// "Experience fit" became "Relevant projects". This platform is aimed at
// students and early-career candidates, most of whom have no employment
// history to fit against; rating them on years served would score nearly
// everyone the same and penalise them for being new. Their projects,
// internships and coursework are the real signal, and those are on the
// profile where a reviewer can check them.
const CRITERIA = [
  { key: "technical_skills", label: "Technical skills" },
  { key: "communication",    label: "Written communication" },
  { key: "experience_fit",   label: "Relevant projects" },
] as const;

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

// ─── Star rating ──────────────────────────────────────────────────────────────

/**
 * Five stars, in ink rather than amber.
 *
 * Amber is this palette's attention colour, reserved for things that
 * need looking at; a four-star rating is not one of those. Read-only
 * stars render as an image with the value spoken, because five separate
 * "3 of 5" buttons is noise to a screen reader.
 */
function Stars({ value, onChange, size = "sm", label }: {
  value: number; onChange?: (v: number) => void; size?: "sm" | "md"; label?: string;
}) {
  const px = size === "md" ? "h-5 w-5" : "h-4 w-4";
  const star = (n: number) => (
    <Star
      aria-hidden="true"
      className={cn(px, n <= value ? "fill-ink text-ink" : "text-light-gray")}
    />
  );

  if (!onChange) {
    return (
      <span
        role="img"
        aria-label={`${value} out of 5${label ? ` for ${label}` : ""}`}
        className="inline-flex items-center gap-0.5"
      >
        {[1, 2, 3, 4, 5].map(n => <span key={n}>{star(n)}</span>)}
      </span>
    );
  }

  return (
    <span role="group" aria-label={label ?? "Rating out of 5"} className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map(n => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          aria-pressed={n === value}
          aria-label={`${n} of 5`}
          className="rounded-full p-0.5 hover:scale-110 transition-transform duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]"
        >
          {star(n)}
        </button>
      ))}
    </span>
  );
}

// ─── Review form ──────────────────────────────────────────────────────────────

interface Draft {
  candidate_id: string;
  application_id: string | null;
  overall_rating: number;
  technical_skills: number;
  communication: number;
  experience_fit: number;
  recommendation: Recommendation;
  comments: string;
}

const blankDraft = (): Draft => ({
  candidate_id: "", application_id: null, overall_rating: 0,
  technical_skills: 0, communication: 0, experience_fit: 0,
  recommendation: "maybe", comments: "",
});

function ReviewForm({ draft, applicants, answers, answersLoading, saving, onChange, onSave, onCancel }: {
  draft: Draft;
  applicants: Applicant[];
  answers: CandidateAnswer[];
  answersLoading: boolean;
  saving: boolean;
  onChange: (d: Draft) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const upd = <K extends keyof Draft>(k: K, v: Draft[K]) => onChange({ ...draft, [k]: v });
  const canSave = draft.candidate_id && draft.overall_rating > 0;

  return (
    <Card className="space-y-lg border-ink">
      <div className="space-y-1.5 sm:max-w-md">
        <p className="text-label-md text-ink">Candidate</p>
        <Select
          label="Candidate"
          value={draft.candidate_id}
          onChange={v => {
            const a = applicants.find(x => x.candidateId === v);
            onChange({ ...draft, candidate_id: v, application_id: a?.applicationId ?? null });
          }}
          options={[
            { value: "", label: "Choose a candidate" },
            ...applicants.map(a => ({ value: a.candidateId, label: `${a.name} — ${a.jobTitle}` })),
          ]}
        />
      </div>

      <div className="space-y-1.5">
        <p className="text-label-md text-ink">Overall rating</p>
        <Stars value={draft.overall_rating} onChange={v => upd("overall_rating", v)} size="md" label="Overall rating" />
      </div>

      {/* The candidate's own words, so "written communication" is rated
          from something real rather than an impression. */}
      {draft.candidate_id && (
        <Inset>
          <p className="text-label-md text-ink mb-sm flex items-center gap-1.5">
            <MessageSquareText aria-hidden="true" className="h-3.5 w-3.5" /> Their interview answers
          </p>

          {answersLoading ? (
            <p className="text-body-sm text-muted-foreground flex items-center gap-1.5">
              <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> Loading…
            </p>
          ) : answers.length === 0 ? (
            <p className="text-body-sm text-muted-foreground">
              No shared answers. This candidate hasn't completed mock interviews, or
              hasn't chosen to share them — rate written communication only if you've
              seen their writing elsewhere.
            </p>
          ) : (
            <div className="space-y-md max-h-64 overflow-y-auto">
              {answers.slice(0, 3).map(a => {
                const brief = buildAnswerBrief(a.answerText);
                const composition = describeComposition(a.composition, a.answerText.length);
                return (
                  <div key={a.questionId} className="border-l-2 border-portal pl-md">
                    <p className="text-body-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
                      {a.answerText}
                    </p>
                    <ul className="flex flex-wrap gap-x-lg gap-y-0.5 mt-sm">
                      {brief.observations.filter(o => o.present).map(o => (
                        <li key={o.label} className="flex items-center gap-1 text-body-sm text-ink">
                          <Check aria-hidden="true" className="h-3 w-3" /> {o.label}
                        </li>
                      ))}
                      {brief.observations.every(o => !o.present) && (
                        <li className="flex items-center gap-1 text-body-sm text-muted-foreground">
                          <Minus aria-hidden="true" className="h-3 w-3" /> No reasoning markers detected
                        </li>
                      )}
                    </ul>
                    {composition && (
                      <p className="mt-1 text-body-sm text-muted-foreground flex items-center gap-1">
                        <Clock aria-hidden="true" className="h-3 w-3" /> {composition.label}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Inset>
      )}

      <div className="space-y-sm">
        <p className="text-label-md text-ink">Detail — optional</p>
        <p className="text-body-sm text-muted-foreground">
          Rate only what you've actually observed. Leave a criterion blank rather than
          guessing; blanks are excluded, not counted as zero.
        </p>
        <div className="grid sm:grid-cols-3 gap-md pt-1">
          {CRITERIA.map(c => (
            <div key={c.key} className="space-y-1">
              <p className="text-body-sm text-muted-foreground">{c.label}</p>
              <Stars value={draft[c.key]} onChange={v => upd(c.key, v)} label={c.label} />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-sm">
        <p className="text-label-md text-ink">Recommendation</p>
        <div role="group" aria-label="Recommendation" className="flex flex-wrap gap-2">
          {(Object.keys(RECOMMENDATION_META) as Recommendation[]).map(r => (
            <button
              key={r}
              type="button"
              onClick={() => upd("recommendation", r)}
              aria-pressed={draft.recommendation === r}
              className={cn(
                "px-3 py-1.5 rounded-full text-label-md transition-colors duration-state-change",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
                draft.recommendation === r
                  ? RECOMMENDATION_META[r].classes
                  : "bg-surface border border-hairline text-ink hover:bg-surface-subtle",
              )}
            >
              {RECOMMENDATION_META[r].label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="review-notes" className="block text-label-md text-ink">Notes</label>
        <textarea
          id="review-notes"
          value={draft.comments}
          onChange={e => upd("comments", e.target.value)}
          rows={3}
          placeholder="What stood out, and what you'd want to probe next round."
          className={cn(
            "w-full rounded-input border border-hairline bg-surface px-3 py-2 text-body-md text-ink resize-y",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]",
          )}
        />
      </div>

      <div className="flex items-center gap-sm flex-wrap pt-md border-t border-hairline">
        <Button onClick={onSave} disabled={saving || !canSave} className="gap-1.5">
          {saving
            ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            : <Check aria-hidden="true" className="h-4 w-4" />}
          Save review
        </Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        {!canSave && (
          <span className="text-body-sm text-muted-foreground">
            Pick a candidate and an overall rating first.
          </span>
        )}
      </div>
    </Card>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Reviews() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [reviews, setReviews] = useState<Review[]>([]);
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [answers, setAnswers] = useState<CandidateAnswer[]>([]);
  const [answersLoading, setAnswersLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      setLoading(true);
      const [reviewRes, appRes] = await Promise.all([
        (supabase as any)
          .from("candidate_reviews")
          .select("*, candidate:profiles!candidate_id(id, full_name, email, headline)")
          .eq("employer_id", user.id)
          .order("created_at", { ascending: false }),
        (supabase as any)
          .from("applications")
          .select("id, applicant:profiles!applicant_id(id, full_name, email), job:job_postings!job_id(id, title, employer_id)")
          .order("applied_at", { ascending: false }),
      ]);

      if (reviewRes.error) {
        console.error("Couldn't load reviews:", reviewRes.error);
        toast({ title: "Couldn't load reviews", description: reviewRes.error.message, variant: "destructive" });
      } else {
        setReviews(reviewRes.data ?? []);
      }

      // Only this employer's own applicants, de-duplicated.
      const seen = new Set<string>();
      const list: Applicant[] = [];
      for (const a of appRes.data ?? []) {
        if (a.job?.employer_id !== user.id || !a.applicant) continue;
        if (seen.has(a.applicant.id)) continue;
        seen.add(a.applicant.id);
        list.push({
          candidateId: a.applicant.id,
          applicationId: a.id,
          name: a.applicant.full_name || a.applicant.email || "Unnamed candidate",
          jobTitle: a.job?.title ?? "—",
        });
      }
      setApplicants(list);
      setLoading(false);
    };
    load();
  }, [user]);

  // Pull the selected candidate's shared answers so the reviewer has
  // their actual writing in front of them. Returns empty both when the
  // candidate hasn't consented and when they've written nothing — the
  // RLS policy yields no rows either way, and the form says so plainly
  // rather than implying the candidate withheld something.
  useEffect(() => {
    const candidateId = draft?.candidate_id;
    if (!candidateId) { setAnswers([]); return; }

    let cancelled = false;
    setAnswersLoading(true);
    loadCandidateAnswers(candidateId)
      .then(a => { if (!cancelled) setAnswers(a); })
      .finally(() => { if (!cancelled) setAnswersLoading(false); });

    return () => { cancelled = true; };
  }, [draft?.candidate_id]);

  const save = async () => {
    if (!user || !draft) return;
    setSaving(true);

    const payload = {
      employer_id: user.id,
      candidate_id: draft.candidate_id,
      application_id: draft.application_id,
      overall_rating: draft.overall_rating,
      technical_skills: draft.technical_skills || null,
      communication: draft.communication || null,
      experience_fit: draft.experience_fit || null,
      recommendation: draft.recommendation,
      comments: draft.comments.trim() || null,
      updated_at: new Date().toISOString(),
    };

    const { error } = await (supabase as any)
      .from("candidate_reviews")
      .upsert(payload, { onConflict: "employer_id,candidate_id" });

    setSaving(false);

    if (error) {
      console.error("Couldn't save review:", error);
      toast({ title: "Review not saved", description: error.message, variant: "destructive" });
      return;
    }

    const { data } = await (supabase as any)
      .from("candidate_reviews")
      .select("*, candidate:profiles!candidate_id(id, full_name, email, headline)")
      .eq("employer_id", user.id)
      .order("created_at", { ascending: false });

    setReviews(data ?? []);
    setDraft(null);
    toast({ title: "Review saved" });
  };

  const remove = async (id: string, candidateName: string) => {
    // Reviews are a record of a decision, and this delete is permanent.
    if (!confirm(`Delete your review of ${candidateName}?\n\nThis cannot be undone.`)) return;
    const { error } = await (supabase as any).from("candidate_reviews").delete().eq("id", id);
    if (error) {
      toast({ title: "Couldn't delete", description: error.message, variant: "destructive" });
      return;
    }
    setReviews(prev => prev.filter(r => r.id !== id));
  };

  const avg = reviews.length
    ? reviews.reduce((s, r) => s + r.overall_rating, 0) / reviews.length
    : 0;
  const strongHires = reviews.filter(r => r.recommendation === "strong_hire").length;

  return (
    <DashboardLayout>
      <PageHeader
        title="Candidate reviews"
        subtitle="Your team's verdicts on candidates who applied to your roles"
        actions={
          !draft && applicants.length > 0 ? (
            <Button onClick={() => setDraft(blankDraft())} className="gap-1.5">
              <Plus aria-hidden="true" className="h-4 w-4" /> New review
            </Button>
          ) : undefined
        }
      />

      <div className="space-y-md">
        {reviews.length > 0 && (
          <Card>
            <div className="grid grid-cols-3 gap-lg">
              <StatBlock label="Reviews" value={reviews.length} />
              <StatBlock label="Average rating" value={`${avg.toFixed(1)} / 5`} />
              <StatBlock label="Strong hires" value={strongHires} />
            </div>
          </Card>
        )}

        {draft && (
          <ReviewForm
            draft={draft}
            applicants={applicants}
            answers={answers}
            answersLoading={answersLoading}
            saving={saving}
            onChange={setDraft}
            onSave={save}
            onCancel={() => setDraft(null)}
          />
        )}

        {loading ? (
          <LoadingRegion label="Loading reviews">
            <div className="space-y-sm">
              {[0, 1, 2].map(i => <SkeletonBlock key={i} className="h-24 w-full rounded-card" />)}
            </div>
          </LoadingRegion>
        ) : applicants.length === 0 ? (
          <Card>
            <EmptyState
              title="No applicants yet"
              description="Once candidates apply to your roles, you can record reviews here."
              action={<Button asChild><Link to="/hr/jobs">Post a job</Link></Button>}
            />
          </Card>
        ) : reviews.length === 0 && !draft ? (
          <Card>
            <EmptyState
              title="No reviews recorded yet"
              description={`${pluralize(applicants.length, "candidate")} ready to review.`}
              action={
                <Button onClick={() => setDraft(blankDraft())} className="gap-1.5">
                  <Plus aria-hidden="true" className="h-4 w-4" /> Write the first review
                </Button>
              }
            />
          </Card>
        ) : (
          <ul className="space-y-sm">
            {reviews.map(r => {
              const meta = RECOMMENDATION_META[r.recommendation];
              const name = r.candidate?.full_name || r.candidate?.email || "this candidate";
              return (
                <li key={r.id}>
                  <Card>
                    <div className="flex items-start justify-between gap-md">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-sm flex-wrap">
                          <Link
                            to={`/hr/candidates/${r.candidate_id}`}
                            className="inline-flex items-center gap-1 text-title-lg text-ink hover:underline underline-offset-4"
                          >
                            {name}
                            <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                          </Link>
                          <span className={cn("px-2.5 py-0.5 rounded-full text-label-md", meta.classes)}>
                            {meta.label}
                          </span>
                        </div>
                        {r.candidate?.headline && (
                          <p className="mt-0.5 text-body-sm text-muted-foreground">{r.candidate.headline}</p>
                        )}
                        <div className="mt-sm flex items-center gap-sm flex-wrap">
                          <Stars value={r.overall_rating} label="overall" />
                          <span className="font-mono text-mono-score text-muted-foreground">
                            {r.overall_rating}/5 · {formatDate(r.created_at)}
                          </span>
                        </div>
                      </div>

                      {/* Always visible. It used to appear on hover only,
                          which put it out of reach of a keyboard and of
                          every touch device. */}
                      <button
                        type="button"
                        onClick={() => remove(r.id, name)}
                        aria-label={`Delete your review of ${name}`}
                        className={cn(
                          "shrink-0 rounded-full p-2 text-muted-foreground",
                          "hover:text-attention transition-colors duration-state-change",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]",
                        )}
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>

                    {(r.technical_skills || r.communication || r.experience_fit) && (
                      <div className="mt-md pt-md border-t border-hairline flex flex-wrap gap-lg">
                        {CRITERIA.map(c => r[c.key] ? (
                          <span key={c.key} className="flex items-center gap-1.5">
                            <span className="text-body-sm text-muted-foreground">{c.label}</span>
                            <Stars value={r[c.key] as number} label={c.label} />
                          </span>
                        ) : null)}
                      </div>
                    )}

                    {r.comments && (
                      <blockquote className="mt-md border-l-2 border-portal pl-md text-body-md text-muted-foreground leading-relaxed">
                        {r.comments}
                      </blockquote>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </DashboardLayout>
  );
}
