import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { DashboardLayout } from "@/components/hr/DashboardLayout";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  FileText, Star, Plus, Loader2, Trash2, Check, ExternalLink, Users,
} from "lucide-react";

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

const CRITERIA = [
  { key: "technical_skills", label: "Technical skills" },
  { key: "communication",    label: "Communication" },
  { key: "experience_fit",   label: "Experience fit" },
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

function ReviewForm({ draft, applicants, saving, onChange, onSave, onCancel }: {
  draft: Draft;
  applicants: Applicant[];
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

      <div className="grid sm:grid-cols-3 gap-3">
        {CRITERIA.map(c => (
          <div key={c.key} className="space-y-1">
            <label className="text-xs text-[--ag-muted]">{c.label}</label>
            <Stars value={draft[c.key]} onChange={v => upd(c.key, v)} />
          </div>
        ))}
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
