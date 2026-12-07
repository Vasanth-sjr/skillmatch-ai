import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { DashboardLayout } from "@/components/hr/DashboardLayout";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  FileText, Star, Plus, Loader2, Trash2, Check, ExternalLink, Users, Minus, Clock, MessageSquareText,
} from "lucide-react";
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

const RECOMMENDATION_META: Record<Recommendation, { label: string; classes: string }> = {
  strong_hire: { label: "Strong hire", classes: "bg-[--ag-success]/10 border-[--ag-success]/40 text-[--ag-success]" },
  hire:        { label: "Hire",        classes: "bg-[--ag-accent]/10  border-[--ag-accent]/40  text-[--ag-accent]" },
  maybe:       { label: "Maybe",       classes: "bg-[--ag-warning]/10 border-[--ag-warning]/40 text-[--ag-warning]" },
  no_hire:     { label: "No hire",     classes: "bg-[--ag-danger]/10  border-[--ag-danger]/40  text-[--ag-danger]" },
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

function Stars({ value, onChange, size = "sm" }: {
  value: number; onChange?: (v: number) => void; size?: "sm" | "md";
}) {
  const px = size === "md" ? "h-5 w-5" : "h-3.5 w-3.5";
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map(n => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(n)}
          className={cn(onChange && "hover:scale-110 transition-transform", !onChange && "cursor-default")}
          aria-label={`${n} of 5`}
        >
          <Star className={cn(px, n <= value ? "fill-[--ag-warning] text-[--ag-warning]" : "text-[--ag-border]")} />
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
    <div className="border border-[--ag-accent]/40 bg-[--ag-bg] p-4 space-y-4">
      <div className="space-y-1">
        <label className="text-xs font-semibold uppercase tracking-wider text-[--ag-muted]">Candidate *</label>
        <select
          value={draft.candidate_id}
          onChange={e => {
            const a = applicants.find(x => x.candidateId === e.target.value);
            onChange({ ...draft, candidate_id: e.target.value, application_id: a?.applicationId ?? null });
          }}
          className="w-full bg-[--ag-surface] border border-[--ag-border] text-[--ag-text] text-sm px-3 py-2 focus:outline-none focus:border-[--ag-accent]"
        >
          <option value="">Select a candidate…</option>
          {applicants.map(a => (
            <option key={a.candidateId} value={a.candidateId}>{a.name} — {a.jobTitle}</option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label className="text-xs font-semibold uppercase tracking-wider text-[--ag-muted]">Overall *</label>
        <Stars value={draft.overall_rating} onChange={v => upd("overall_rating", v)} size="md" />
      </div>

      {/* The candidate's own words, so "written communication" is rated
          from something real rather than an impression. */}
      {draft.candidate_id && (
        <div className="border border-[--ag-border] bg-[--ag-surface] p-3">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[--ag-muted] mb-2 flex items-center gap-1.5">
            <MessageSquareText className="h-3 w-3" /> Their interview answers
          </p>

          {answersLoading ? (
            <p className="text-[11px] text-[--ag-muted] flex items-center gap-1.5">
              <Loader2 className="h-3 w-3 animate-spin" /> Loading…
            </p>
          ) : answers.length === 0 ? (
            <p className="text-[11px] text-[--ag-muted]">
              No shared answers. This candidate hasn't completed mock interviews, or
              hasn't chosen to share them — rate written communication only if you've
              seen their writing elsewhere.
            </p>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {answers.slice(0, 3).map(a => {
                const brief = buildAnswerBrief(a.answerText);
                const composition = describeComposition(a.composition, a.answerText.length);
                return (
                  <div key={a.questionId} className="border-l-2 border-[--ag-accent]/30 pl-2.5">
                    <p className="text-[11px] text-[--ag-muted] leading-relaxed whitespace-pre-wrap">
                      {a.answerText}
                    </p>
                    <ul className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1.5">
                      {brief.observations.filter(o => o.present).map(o => (
                        <li key={o.label} className="flex items-center gap-1 text-[10px] text-[--ag-success]">
                          <Check className="h-2.5 w-2.5" /> {o.label}
                        </li>
                      ))}
                      {brief.observations.every(o => !o.present) && (
                        <li className="flex items-center gap-1 text-[10px] text-[--ag-muted]">
                          <Minus className="h-2.5 w-2.5" /> No reasoning markers detected
                        </li>
                      )}
                    </ul>
                    {composition && (
                      <p className="text-[10px] text-[--ag-muted] mt-1 flex items-center gap-1">
                        <Clock className="h-2.5 w-2.5" /> {composition.label}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-[--ag-muted]">
          Detail <span className="font-normal normal-case tracking-normal">— optional</span>
        </p>
        <p className="text-[11px] text-[--ag-muted]">
          Rate only what you've actually observed. Leave a criterion blank rather than
          guessing; blanks are excluded, not counted as zero.
        </p>
        <div className="grid sm:grid-cols-3 gap-3 pt-1">
          {CRITERIA.map(c => (
            <div key={c.key} className="space-y-1">
              <label className="text-xs text-[--ag-muted]">{c.label}</label>
              <Stars value={draft[c.key]} onChange={v => upd(c.key, v)} />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-xs font-semibold uppercase tracking-wider text-[--ag-muted]">Recommendation</label>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(RECOMMENDATION_META) as Recommendation[]).map(r => (
            <button
              key={r}
              type="button"
              onClick={() => upd("recommendation", r)}
              className={cn(
                "px-3 py-1.5 text-xs font-bold uppercase tracking-wider border transition-all",
                draft.recommendation === r
                  ? RECOMMENDATION_META[r].classes
                  : "bg-[--ag-surface] border-[--ag-border] text-[--ag-muted] hover:border-[--ag-accent]/40",
              )}
            >
              {RECOMMENDATION_META[r].label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-xs font-semibold uppercase tracking-wider text-[--ag-muted]">Notes</label>
        <textarea
          value={draft.comments}
          onChange={e => upd("comments", e.target.value)}
          rows={3}
          placeholder="What stood out, and what you'd want to probe next round…"
          className="w-full bg-[--ag-surface] border border-[--ag-border] text-[--ag-text] text-sm px-3 py-2 focus:outline-none focus:border-[--ag-accent] resize-none placeholder:text-[--ag-muted]/50"
        />
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={onSave}
          disabled={saving || !canSave}
          className={cn(
            "inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold uppercase tracking-widest border transition-all",
            canSave && !saving
              ? "bg-[--ag-accent] border-[--ag-accent] text-white"
              : "bg-[--ag-surface] border-[--ag-border] text-[--ag-muted] cursor-not-allowed",
          )}
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Save review
        </button>
        <button onClick={onCancel} className="px-3 py-2 text-xs text-[--ag-muted] hover:text-[--ag-text] transition-colors">
          Cancel
        </button>
        {!canSave && (
          <span className="text-[11px] text-[--ag-muted]">Pick a candidate and an overall rating.</span>
        )}
      </div>
    </div>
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

  const remove = async (id: string) => {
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
      <div className="space-y-6">

        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-['Syne'] font-extrabold text-[--ag-text] flex items-center gap-2">
              <FileText className="h-6 w-6 text-[--ag-accent]" /> Candidate Reviews
            </h1>
            <p className="text-sm text-[--ag-muted] mt-0.5">
              Your team's verdicts on candidates who applied to your roles
            </p>
          </div>
          {!draft && applicants.length > 0 && (
            <button
              onClick={() => setDraft(blankDraft())}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold uppercase tracking-widest bg-[--ag-accent] border border-[--ag-accent] text-white"
            >
              <Plus className="h-3.5 w-3.5" /> New review
            </button>
          )}
        </div>

        {/* Stats */}
        {reviews.length > 0 && (
          <div className="grid grid-cols-3 gap-3">
            {[
              ["Reviews", String(reviews.length)],
              ["Avg rating", avg.toFixed(1)],
              ["Strong hires", String(strongHires)],
            ].map(([label, value]) => (
              <div key={label} className="bg-[--ag-surface] border border-[--ag-border] px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[--ag-muted]">{label}</p>
                <p className="text-xl font-['JetBrains_Mono'] font-extrabold text-[--ag-text]">{value}</p>
              </div>
            ))}
          </div>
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

        {/* List */}
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-[--ag-muted]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-sm font-['JetBrains_Mono']">Loading reviews…</span>
          </div>
        ) : applicants.length === 0 ? (
          <div className="bg-[--ag-surface] border border-[--ag-border] p-10 text-center">
            <Users className="h-6 w-6 text-[--ag-muted] mx-auto mb-2" />
            <p className="text-sm text-[--ag-text] font-medium">No applicants yet</p>
            <p className="text-xs text-[--ag-muted] mt-1">
              Once candidates apply to your roles, you can record reviews here.
            </p>
            <Link to="/hr/jobs" className="inline-block mt-3 text-xs font-bold text-[--ag-accent] hover:underline">
              Post a job →
            </Link>
          </div>
        ) : reviews.length === 0 && !draft ? (
          <div className="bg-[--ag-surface] border border-[--ag-border] p-10 text-center">
            <FileText className="h-6 w-6 text-[--ag-muted] mx-auto mb-2" />
            <p className="text-sm text-[--ag-text] font-medium">No reviews recorded yet</p>
            <p className="text-xs text-[--ag-muted] mt-1">
              {applicants.length} candidate{applicants.length === 1 ? "" : "s"} ready to review.
            </p>
            <button
              onClick={() => setDraft(blankDraft())}
              className="inline-flex items-center gap-1.5 mt-3 px-3 py-2 text-xs font-bold uppercase tracking-widest bg-[--ag-accent] border border-[--ag-accent] text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Write the first review
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {reviews.map(r => {
              const meta = RECOMMENDATION_META[r.recommendation];
              return (
                <div key={r.id} className="bg-[--ag-surface] border border-[--ag-border] p-4 group">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          to={`/hr/candidates/${r.candidate_id}`}
                          className="font-bold text-[--ag-text] text-sm hover:text-[--ag-accent] transition-colors inline-flex items-center gap-1"
                        >
                          {r.candidate?.full_name || r.candidate?.email || "Candidate"}
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                        <span className={cn("text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 border", meta.classes)}>
                          {meta.label}
                        </span>
                      </div>
                      {r.candidate?.headline && (
                        <p className="text-xs text-[--ag-muted] mt-0.5">{r.candidate.headline}</p>
                      )}
                      <div className="flex items-center gap-2 mt-1.5">
                        <Stars value={r.overall_rating} />
                        <span className="text-[11px] text-[--ag-muted] font-['JetBrains_Mono']">
                          {r.overall_rating}/5 · {formatDate(r.created_at)}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => remove(r.id)}
                      className="opacity-0 group-hover:opacity-100 text-[--ag-muted] hover:text-[--ag-danger] transition-all shrink-0"
                      aria-label="Delete review"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {(r.technical_skills || r.communication || r.experience_fit) && (
                    <div className="flex flex-wrap gap-4 mt-3 pt-3 border-t border-[--ag-border]">
                      {CRITERIA.map(c => r[c.key] ? (
                        <span key={c.key} className="flex items-center gap-1.5">
                          <span className="text-[11px] text-[--ag-muted]">{c.label}</span>
                          <Stars value={r[c.key] as number} />
                        </span>
                      ) : null)}
                    </div>
                  )}

                  {r.comments && (
                    <p className="text-xs text-[--ag-muted] mt-3 leading-relaxed border-l-2 border-[--ag-accent]/30 pl-3">
                      {r.comments}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
