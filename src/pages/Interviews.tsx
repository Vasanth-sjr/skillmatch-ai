import { useState, useMemo, useEffect, useRef, ReactNode } from "react";
import { StudentLayout } from "@/components/dashboard/StudentLayout";
import { useAuth } from "@/components/AuthProvider";
import { AnswerSharingConsent } from "@/components/interviews/AnswerSharingConsent";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { INTERVIEW_QUESTIONS, InterviewQuestion, Difficulty } from "@/data/interviewQuestions";
import { CAREER_PATHS, CareerPathKey } from "@/data/careerPaths";
import { scoreInterviewAnswer } from "@/lib/interviewAnalyzer";
import { CompositionMetrics } from "@/lib/interviews/answerSignals";
import { cn } from "@/lib/utils";
import { PageHeader, Card, FilterPill, Select, ProgressBar } from "@/components/ds/Primitives";
import { pluralize } from "@/lib/design/presentation";
import { Brain, Lightbulb, RotateCcw, Trophy, Send, ChevronRight, Info, Check, Minus } from "lucide-react";
import { buildAnswerBrief } from "@/lib/interviews/answerSignals";

type Rating = "need_practice" | "good" | "nailed";
type QuestionState = "unanswered" | "submitted";

// Difficulty is an ordered scale, so it climbs. Medium and Hard were
// both amber — the attention colour — which marked two thirds of the
// question bank as a problem rather than as a level.
const DIFF_STYLES: Record<Difficulty, string> = {
  Easy:   "bg-surface-subtle text-muted-foreground",
  Medium: "bg-portal-tint text-ink",
  Hard:   "bg-ink text-surface",
};

// The three self-ratings were 🔴 🟡 🟢 — a red/amber/green traffic
// light, in a palette that has neither red nor green, scoring a student
// on their own practice. They are a tonal climb now, and the two lower
// steps are named for what to do next rather than what went wrong.
const RATINGS: { key: Rating; label: string; icon: ReactNode }[] = [
  { key: "need_practice", label: "Needs practice", icon: <RatingDot step={1} /> },
  { key: "good",          label: "Getting there",  icon: <RatingDot step={2} /> },
  { key: "nailed",        label: "Nailed it",       icon: <RatingDot step={3} /> },
];

function RatingDot({ step }: { step: 1 | 2 | 3 }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
      style={{ background: step === 1 ? "var(--heat-1)" : step === 2 ? "var(--heat-3)" : "#000000" }}
    />
  );
}

const RATING_BORDER: Record<Rating, string> = {
  need_practice: "border-l-hairline",
  good:          "border-l-portal",
  nailed:        "border-l-ink",
};

const RATING_BTN: Record<Rating, string> = {
  need_practice: "bg-surface-subtle text-ink",
  good:          "bg-portal-tint text-ink",
  nailed:        "bg-ink text-surface",
};

// Self-ratings persist to Supabase rather than localStorage. They used to
// live in the browser, which meant a candidate lost their practice record
// on any other device — and kept it out of reach of the server, which
// already holds the analysed answers these ratings sit beside.

async function loadRatings(userId: string, path: CareerPathKey): Promise<Record<string, Rating>> {
  const { data, error } = await (supabase as any)
    .from("interview_question_ratings")
    .select("question_id, rating")
    .eq("user_id", userId)
    .eq("career_path", path);

  if (error) {
    console.error("Couldn't load interview ratings:", error);
    return {};
  }
  const out: Record<string, Rating> = {};
  for (const row of data ?? []) out[row.question_id] = row.rating;
  return out;
}

async function saveRating(userId: string, path: CareerPathKey, questionId: string, rating: Rating) {
  return (supabase as any)
    .from("interview_question_ratings")
    .upsert({
      user_id: userId,
      career_path: path,
      question_id: questionId,
      rating,
      rated_at: new Date().toISOString(),
    }, { onConflict: "user_id,question_id" });
}

async function clearRatings(userId: string, path: CareerPathKey) {
  return (supabase as any)
    .from("interview_question_ratings")
    .delete()
    .eq("user_id", userId)
    .eq("career_path", path);
}

// ─── Question card ────────────────────────────────────────────────────────────

function QuestionCard({
  q, rating, onRate, state, onSubmit,
}: {
  q: InterviewQuestion;
  rating?: Rating;
  onRate: (r: Rating) => void;
  state: QuestionState;
  onSubmit: (answer: string, composition: CompositionMetrics) => void;
}) {
  const [userAnswer, setUserAnswer] = useState("");

  // How the answer was composed. Recorded rather than prevented: blocking
  // paste is bypassed by retyping and breaks clipboard access for
  // assistive technology, so it would penalise honest users without
  // stopping anyone determined. A reviewer sees this as context.
  const composition = useRef<{ started: number | null; pastes: number; revisions: number }>({
    started: null, pastes: 0, revisions: 0,
  });

  const handleChange = (value: string) => {
    const c = composition.current;
    if (c.started === null) c.started = Date.now();
    c.revisions += 1;
    setUserAnswer(value);
  };

  const metrics = (): CompositionMetrics => {
    const c = composition.current;
    return {
      pasteCount: c.pastes,
      composeSeconds: c.started ? Math.round((Date.now() - c.started) / 1000) : 0,
      revisionCount: c.revisions,
    };
  };

  const handleSubmit = () => {
    if (!userAnswer.trim()) return;
    onSubmit(userAnswer.trim(), metrics());
  };

  // skip: reveal without typing
  const handleSkip = () => onSubmit("", metrics());

  return (
    <div
      className={cn(
        "rounded-card border border-hairline bg-surface transition-colors duration-state-change",
        rating ? "border-l-4 " + RATING_BORDER[rating] : "",
      )}
    >
      <div className="p-lg space-y-md">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={cn("px-2.5 py-0.5 rounded-full text-label-md", DIFF_STYLES[q.difficulty])}>
            {q.difficulty}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-surface-subtle text-label-md text-muted-foreground">
            {q.category}
          </span>
          {rating && (
            <span className={cn("ml-auto inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-label-md", RATING_BTN[rating])}>
              {RATINGS.find(r => r.key === rating)?.label}
            </span>
          )}
        </div>

        <p className="text-title-lg text-ink leading-relaxed">{q.question}</p>

        {/* Before submit: textarea + submit */}
        {state === "unanswered" ? (
          <div className="space-y-3">
            <textarea
              value={userAnswer}
              onChange={e => handleChange(e.target.value)}
              onPaste={() => { composition.current.pastes += 1; }}
              placeholder="Explain your thinking as you would in a real interview."
              rows={4}
              aria-label={`Your answer to: ${q.question}`}
              className={cn(
                "w-full rounded-input border border-hairline bg-surface px-3 py-2.5 resize-y",
                "font-mono text-body-md text-ink leading-relaxed placeholder:text-muted-foreground",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]",
              )}
            />
            <div className="flex gap-sm flex-wrap">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!userAnswer.trim()}
                className={cn(
                  "inline-flex items-center gap-2 h-10 px-4 rounded-cta bg-ink text-surface text-label-lg",
                  "hover:brightness-125 transition-[filter] duration-state-change",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
                  "disabled:opacity-40 disabled:cursor-not-allowed",
                )}
              >
                <Send aria-hidden="true" className="h-4 w-4" /> Submit answer
              </button>
              <button
                type="button"
                onClick={handleSkip}
                className={cn(
                  "h-10 px-4 rounded-cta border border-hairline bg-surface text-label-lg text-ink",
                  "hover:bg-surface-subtle transition-colors duration-state-change",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
                )}
              >
                Skip and show the answer
              </button>
            </div>

            {/* Disclosure. We record whether an answer was typed or pasted
                and how long it took, and employers see that alongside a
                shared answer. Recording it without saying so would be
                covert monitoring — and this platform's whole argument is
                that people should be able to see what is held about them. */}
            <p className="text-body-sm text-muted-foreground flex items-start gap-1.5">
              <Info aria-hidden="true" className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              We note whether an answer was typed or pasted, how long it took, and how
              much you revised it. If you choose to share your answers, employers see
              this too. Pasting is fine — plenty of people draft elsewhere.
            </p>
          </div>
        ) : (
          <div className="space-y-4 animate-in fade-in duration-300">
            {/* Side-by-side: your answer vs ideal */}
            <div className={userAnswer ? "grid md:grid-cols-2 gap-md" : ""}>
              {userAnswer && (
                <div className="min-w-0">
                  <p className="mb-1.5 text-label-md text-muted-foreground">What you wrote</p>
                  <div className="rounded-input border border-hairline bg-surface p-3 min-h-[80px]">
                    <p className="font-mono text-body-sm text-ink leading-relaxed whitespace-pre-wrap">{userAnswer}</p>
                  </div>
                </div>
              )}
              <div className="min-w-0">
                <p className="mb-1.5 text-label-md text-ink">A worked answer</p>
                <div className="rounded-input bg-surface-subtle p-3 min-h-[80px]">
                  <p className="text-body-md text-ink leading-relaxed">{q.answer}</p>
                </div>
              </div>
            </div>

            {/* What the reviewer would see in your answer. The same
                analysis employers get — there is no reason to show a
                candidate less about their own writing than we show
                someone assessing them. */}
            {userAnswer && (() => {
              const brief = buildAnswerBrief(userAnswer);
              const missing = brief.observations.filter(o => !o.present);
              return (
                <div className="rounded-input bg-surface-subtle p-3">
                  <p className="mb-sm text-label-md text-ink">
                    What's in your answer · {pluralize(brief.wordCount, "word")}
                  </p>
                  <ul className="grid sm:grid-cols-2 gap-x-lg gap-y-1">
                    {brief.observations.map(o => (
                      <li key={o.label} className="flex items-start gap-1.5 text-body-sm">
                        {o.present
                          ? <Check aria-hidden="true" className="h-3.5 w-3.5 mt-0.5 shrink-0 text-ink" />
                          : <Minus aria-hidden="true" className="h-3.5 w-3.5 mt-0.5 shrink-0 text-light-gray" />}
                        <span className={o.present ? "text-ink" : "text-muted-foreground"}>
                          {o.label}
                          {o.detail && <span className="text-muted-foreground"> — {o.detail}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {missing.length > 0 && (
                    <p className="mt-sm pt-sm border-t border-hairline text-body-sm text-muted-foreground">
                      Strongest answers usually do all five. Worth trying again with
                      {" "}{missing.slice(0, 2).map(o => o.label.toLowerCase()).join(" and ")}.
                    </p>
                  )}
                </div>
              );
            })()}

            {/* Tips */}
            <div className="flex gap-sm">
              <Lightbulb aria-hidden="true" className="h-4 w-4 shrink-0 mt-0.5 text-portal-text" />
              <div>
                <p className="mb-1 text-label-md text-ink">Tips</p>
                <ul className="space-y-0.5">
                  {q.tips.map((tip, i) => (
                    <li key={i} className="text-body-sm text-muted-foreground">{tip}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Rate yourself */}
            <div className="pt-md border-t border-hairline">
              <p className="mb-sm text-label-md text-ink">
                Next to the worked answer, how did yours do?
              </p>
              <div role="group" aria-label="Rate your answer" className="flex gap-sm flex-wrap">
                {RATINGS.map(({ key, label, icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onRate(key)}
                    aria-pressed={rating === key}
                    className={cn(
                      "flex-1 min-w-[8rem] inline-flex items-center justify-center gap-1.5 py-2 rounded-full text-label-md",
                      "transition-colors duration-state-change",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
                      rating === key
                        ? RATING_BTN[key]
                        : "border border-hairline bg-surface text-ink hover:bg-surface-subtle",
                    )}
                  >
                    {icon} {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

const Interviews = () => {
  const { user, profile, refreshProfile } = useAuth();
  const { toast } = useToast();

  const [selectedPath, setSelectedPath] = useState<CareerPathKey>(
    (profile?.career_goal as CareerPathKey) || "frontend_dev",
  );
  const [diffFilter, setDiffFilter] = useState<Difficulty | "All">("All");
  const [ratings, setRatings] = useState<Record<string, Rating>>({});
  // Track which questions have been submitted (answer revealed)
  const [submittedAnswers, setSubmittedAnswers] = useState<Record<string, string>>({});

  useEffect(() => {
    setSubmittedAnswers({});
    if (!user) { setRatings({}); return; }
    let cancelled = false;
    loadRatings(user.id, selectedPath).then(r => { if (!cancelled) setRatings(r); });
    return () => { cancelled = true; };
  }, [selectedPath, user?.id]);

  useEffect(() => {
    if (profile?.career_goal) setSelectedPath(profile.career_goal as CareerPathKey);
  }, [profile?.career_goal]);

  const questions = INTERVIEW_QUESTIONS[selectedPath] || [];

  const filtered = useMemo(
    () => (diffFilter === "All" ? questions : questions.filter(q => q.difficulty === diffFilter)),
    [questions, diffFilter],
  );

  const rateQuestion = async (qId: string, r: Rating) => {
    const previous = ratings;
    setRatings({ ...ratings, [qId]: r }); // optimistic: rating should feel instant
    if (!user) return;

    const { error } = await saveRating(user.id, selectedPath, qId, r);
    if (error) {
      console.error("Couldn't save interview rating:", error);
      setRatings(previous); // roll back rather than show a rating that didn't persist
      toast({ title: "Rating not saved", description: error.message, variant: "destructive" });
    }
  };

  const setAnswerSharing = async (next: boolean) => {
    if (!user) return;
    const { error } = await (supabase as any)
      .from("profiles")
      .update({ share_interview_answers: next })
      .eq("id", user.id);

    if (error) {
      console.error("Couldn't update answer sharing:", error);
      toast({
        title: "Couldn't change that setting",
        description: error.message,
        variant: "destructive",
      });
      return;
    }
    await refreshProfile();
    toast({
      title: next ? "Answers shared with employers you apply to" : "Answers are private again",
    });
  };

  const submitAnswer = (qId: string, answer: string, composition: CompositionMetrics) => {
    setSubmittedAnswers(prev => ({ ...prev, [qId]: answer }));

    // "Skip" submits an empty answer to reveal the ideal answer without
    // typing — that carries no evidence, so only score real attempts.
    if (!answer.trim() || !user) return;

    const question = questions.find(q => q.id === qId);
    if (!question || question.skills.length === 0) return;

    const scores = scoreInterviewAnswer(answer, question.skills);
    const rows = scores.map(s => ({
      user_id: user.id,
      question_id: qId,
      career_path: selectedPath,
      skill: s.skill,
      density: s.density,
      matched_terms: s.matchedTerms,
      answered_at: new Date().toISOString(),
    }));
    (supabase as any).from("interview_answer_analysis").insert(rows)
      .then(({ error }: { error: any }) => {
        if (error) console.error("Failed to save interview answer analysis:", error);
      });

    // Store the answer itself, not just its derived score. Recruiters
    // find a candidate's actual words far more convincing than a number,
    // and it is only ever shown to an employer the candidate applied to,
    // and only if they have opted in.
    (supabase as any).from("interview_answers").upsert({
      user_id: user.id,
      question_id: qId,
      career_path: selectedPath,
      answer_text: answer.trim(),
      answered_at: new Date().toISOString(),
      paste_count: composition.pasteCount,
      compose_seconds: composition.composeSeconds,
      revision_count: composition.revisionCount,
    }, { onConflict: "user_id,question_id" })
      .then(({ error }: { error: any }) => {
        if (error) console.error("Failed to save interview answer:", error);
      });
  };

  const nailed = Object.values(ratings).filter(r => r === "nailed").length;
  const good   = Object.values(ratings).filter(r => r === "good").length;
  const needs  = Object.values(ratings).filter(r => r === "need_practice").length;
  const total  = questions.length;
  const readinessPct =
    total === 0 ? 0 : Math.round((nailed * 100 + good * 60 + needs * 10) / total);

  const resetAll = async () => {
    const previous = ratings;
    setRatings({});
    setSubmittedAnswers({});
    if (!user) return;

    const { error } = await clearRatings(user.id, selectedPath);
    if (error) {
      console.error("Couldn't reset interview ratings:", error);
      setRatings(previous);
      toast({ title: "Reset failed", description: error.message, variant: "destructive" });
    }
  };

  const pathInfo = CAREER_PATHS[selectedPath];

  return (
    <StudentLayout>
        <div className="space-y-6">

          <PageHeader
            title="Mock interviews"
            subtitle="Write your answer, then compare it with a worked one and rate yourself honestly"
            actions={
              <button
                type="button"
                onClick={resetAll}
                className={cn(
                  "inline-flex items-center gap-2 h-10 px-4 rounded-cta",
                  "border border-hairline bg-surface text-label-lg text-ink",
                  "hover:border-attention-border hover:text-attention transition-colors duration-state-change",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
                )}
              >
                <RotateCcw aria-hidden="true" className="h-4 w-4" /> Reset answers
              </button>
            }
          />

          <AnswerSharingConsent
            enabled={Boolean((profile as any)?.share_interview_answers)}
            onChange={setAnswerSharing}
          />

          {/* How it works. An ordered list, so a screen reader reads it
              as four steps rather than four stray numbers. */}
          <Card>
            <ol className="flex flex-wrap items-center gap-x-lg gap-y-sm text-body-sm text-muted-foreground">
              {[
                "Read the question",
                "Write your answer",
                "Compare with a worked answer",
                "Rate yourself",
              ].map((step, i) => (
                <li key={step} className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="shrink-0 inline-flex h-5 w-5 items-center justify-center rounded-full bg-ink font-mono text-[10px] text-surface"
                  >
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </Card>

          {/* Controls */}
          <Card className="space-y-md">
            <div className="sm:max-w-xs">
              <p className="text-label-md text-ink mb-1">Career path</p>
              <Select
                label="Career path"
                value={selectedPath}
                onChange={v => setSelectedPath(v as CareerPathKey)}
                options={Object.entries(CAREER_PATHS).map(([key, path]) => ({
                  value: key,
                  label: path.label,
                }))}
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {(["All", "Easy", "Medium", "Hard"] as const).map(d => (
                <FilterPill key={d} selected={diffFilter === d} onClick={() => setDiffFilter(d)}>
                  {d}
                </FilterPill>
              ))}
            </div>
          </Card>

          {/* Readiness */}
          <Card>
            <div className="flex items-start justify-between gap-md mb-sm flex-wrap">
              <div className="flex items-center gap-md min-w-0">
                <Trophy aria-hidden="true" className="h-5 w-5 shrink-0 text-portal-text" />
                <div className="min-w-0">
                  <p className="text-label-md text-muted-foreground">Interview readiness</p>
                  <p className="text-title-lg text-ink truncate">{pathInfo.label}</p>
                </div>
              </div>
              <div className="shrink-0 text-right">
                {/* One colour. A readiness figure that turns amber in the
                    middle tells a student practising honestly that they
                    have done something wrong. */}
                <p className="font-mono text-mono-kpi-mobile tabular-nums text-ink">{readinessPct}%</p>
                <p className="mt-0.5 text-body-sm text-muted-foreground">
                  {Object.keys(ratings).length} of {total} rated
                </p>
              </div>
            </div>

            <ProgressBar label={`Interview readiness ${readinessPct}%`} value={readinessPct} />

            <div className="mt-md flex gap-lg flex-wrap">
              {RATINGS.map(({ key, label, icon }) => {
                const count = Object.values(ratings).filter(r => r === key).length;
                return (
                  <span key={key} className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
                    {icon}
                    <span className="font-mono text-mono-score tabular-nums text-ink">{count}</span>
                    {label}
                  </span>
                );
              })}
              <span className="sm:ml-auto flex items-center gap-1.5 text-body-sm text-muted-foreground">
                <span className="font-mono text-mono-score tabular-nums text-ink">
                  {Object.keys(submittedAnswers).length}
                </span>
                answered this session
              </span>
            </div>
          </Card>

          {/* Questions */}
          <div className="space-y-md">
            <p className="text-body-sm text-muted-foreground">
              {pluralize(filtered.length, "question")}
              {diffFilter !== "All" ? ` · ${diffFilter.toLowerCase()}` : ""}
            </p>
            {filtered.map(q => (
              <QuestionCard
                key={q.id}
                q={q}
                rating={ratings[q.id]}
                onRate={r => rateQuestion(q.id, r)}
                state={submittedAnswers.hasOwnProperty(q.id) ? "submitted" : "unanswered"}
                onSubmit={(answer, composition) => submitAnswer(q.id, answer, composition)}
              />
            ))}
          </div>
        </div>
  </StudentLayout>
  );
};

export default Interviews;
