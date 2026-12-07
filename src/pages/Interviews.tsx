import { useState, useMemo, useEffect, useRef } from "react";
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
import { Brain, Lightbulb, RotateCcw, Trophy, Send, ChevronRight, Info, Check, Minus } from "lucide-react";
import { buildAnswerBrief } from "@/lib/interviews/answerSignals";

type Rating = "need_practice" | "good" | "nailed";
type QuestionState = "unanswered" | "submitted";

const DIFF_STYLES: Record<Difficulty, string> = {
  Easy:   "bg-surface-subtle text-ink border border-hairline",
  Medium: "bg-attention-bg text-attention border border-attention-border",
  Hard:   "bg-attention-bg text-attention border border-attention-border",
};

const RATINGS: { key: Rating; label: string; icon: string }[] = [
  { key: "need_practice", label: "Need Practice", icon: "🔴" },
  { key: "good",          label: "Good",           icon: "🟡" },
  { key: "nailed",        label: "Nailed It",      icon: "🟢" },
];

const RATING_BORDER: Record<Rating, string> = {
  need_practice: "border-l-attention",
  good:          "border-l-attention",
  nailed:        "border-l-ink",
};

const RATING_BTN: Record<Rating, string> = {
  need_practice: "border-attention-border text-attention bg-attention-bg",
  good:          "border-attention-border text-attention bg-attention-bg",
  nailed:        "border-hairline text-ink bg-surface-subtle",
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
        " border border-hairline bg-surface transition-all duration-200",
        rating ? "border-l-4 " + RATING_BORDER[rating] : "",
      )}
    >
      <div className="p-5 space-y-4">
        {/* Badges */}
        <div className="flex items-center gap-2">
          <span className={cn("px-2 py-0.5 text-[10px] font-semibold ", DIFF_STYLES[q.difficulty])}>
            {q.difficulty}
          </span>
          <span className="px-2 py-0.5 text-[10px] font-semibold bg-canvas border border-hairline text-muted-foreground">
            {q.category}
          </span>
          {rating && (
            <span className={cn("ml-auto px-2 py-0.5 text-[10px] font-semibold border", RATING_BTN[rating])}>
              {RATINGS.find(r => r.key === rating)?.icon}{" "}
              {RATINGS.find(r => r.key === rating)?.label}
            </span>
          )}
        </div>

        {/* Question */}
        <p className="text-ink font-semibold text-base leading-relaxed">{q.question}</p>

        {/* Before submit: textarea + submit */}
        {state === "unanswered" ? (
          <div className="space-y-3">
            <textarea
              value={userAnswer}
              onChange={e => handleChange(e.target.value)}
              onPaste={() => { composition.current.pastes += 1; }}
              placeholder="Type your answer here… explain your thinking as you would in a real interview."
              rows={4}
              className="w-full bg-canvas border border-hairline text-ink text-sm px-3 py-2.5 placeholder:text-muted-foreground focus:outline-none focus:border-ink resize-none leading-relaxed font-mono"
            />
            <div className="flex gap-2">
              <button
                onClick={handleSubmit}
                disabled={!userAnswer.trim()}
                className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-ink text-surface hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send className="h-3.5 w-3.5" /> Submit Answer
              </button>
              <button
                onClick={handleSkip}
                className="px-4 py-2 text-xs font-semibold text-muted-foreground border border-hairline hover:border-hairline hover:text-ink transition-colors"
              >
                Skip — Just Show Answer
              </button>
            </div>

            {/* Disclosure. We record whether an answer was typed or pasted
                and how long it took, and employers see that alongside a
                shared answer. Recording it without saying so would be
                covert monitoring — and this platform's whole argument is
                that people should be able to see what is held about them. */}
            <p className="text-[11px] text-muted-foreground flex items-start gap-1.5">
              <Info className="h-3 w-3 mt-0.5 shrink-0" />
              We note whether an answer was typed or pasted, how long it took, and how
              much you revised it. If you choose to share your answers, employers see
              this too. Pasting is fine — plenty of people draft elsewhere.
            </p>
          </div>
        ) : (
          <div className="space-y-4 animate-in fade-in duration-300">
            {/* Side-by-side: your answer vs ideal */}
            <div className={userAnswer ? "grid md:grid-cols-2 gap-3" : ""}>
              {/* Your answer — only shown if they typed something */}
              {userAnswer && (
                <div>
                  <p className="text-[10px] font-semibold text-muted-foreground mb-1.5">Your Answer</p>
                  <div className="p-3 bg-canvas border border-hairline min-h-[80px]">
                    <p className="text-xs text-ink leading-relaxed font-mono whitespace-pre-wrap">{userAnswer}</p>
                  </div>
                </div>
              )}
              {/* Ideal answer */}
              <div>
                <p className="text-[10px] font-semibold text-ink mb-1.5">Ideal Answer</p>
                <div className="p-3 bg-surface-subtle border border-hairline min-h-[80px]">
                  <p className="text-xs text-ink leading-relaxed">{q.answer}</p>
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
                <div className="border border-hairline bg-canvas p-3">
                  <p className="text-[10px] font-semibold text-muted-foreground mb-2">
                    What's in your answer · {brief.wordCount} words
                  </p>
                  <ul className="grid sm:grid-cols-2 gap-x-4 gap-y-1">
                    {brief.observations.map(o => (
                      <li key={o.label} className="flex items-start gap-1.5 text-[11px]">
                        {o.present
                          ? <Check className="h-3 w-3 mt-0.5 shrink-0 text-ink" />
                          : <Minus className="h-3 w-3 mt-0.5 shrink-0 text-light-gray" />}
                        <span className={o.present ? "text-ink" : "text-muted-foreground"}>
                          {o.label}
                          {o.detail && <span className="text-muted-foreground"> — {o.detail}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {missing.length > 0 && (
                    <p className="text-[11px] text-muted-foreground mt-2 pt-2 border-t border-hairline">
                      Strongest answers usually do all five. Worth trying again with
                      {" "}{missing.slice(0, 2).map(o => o.label.toLowerCase()).join(" and ")}.
                    </p>
                  )}
                </div>
              );
            })()}

            {/* Tips */}
            <div className="flex gap-2">
              <Lightbulb className="h-4 w-4 text-attention shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-semibold text-muted-foreground mb-1">Tips</p>
                {q.tips.map((tip, i) => (
                  <p key={i} className="text-xs text-muted-foreground">• {tip}</p>
                ))}
              </div>
            </div>

            {/* Rate yourself */}
            <div className="pt-3 border-t border-hairline">
              <p className="text-[10px] font-semibold text-muted-foreground mb-2">
                Compare your answer to the ideal — how did you do?
              </p>
              <div className="flex gap-2">
                {RATINGS.map(({ key, label, icon }) => (
                  <button
                    key={key}
                    onClick={() => onRate(key)}
                    className={cn(
                      "flex-1 py-2 text-[10px] font-semibold  border transition-all",
                      rating === key
                        ? RATING_BTN[key] + " ring-1 ring-offset-1 ring-offset-surface"
                        : "bg-canvas border-hairline text-muted-foreground hover:border-hairline",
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

          {/* Header */}
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-semibold text-ink tracking-tight flex items-center gap-3">
                <Brain className="h-8 w-8 text-portal-text" />
                Mock Interview Practice
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Type your answer · Submit to reveal ideal answer · Compare and rate yourself
              </p>
            </div>
            <button
              onClick={resetAll}
              className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-muted-foreground border border-hairline hover:border-attention-border hover:text-attention transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset All
            </button>
          </div>

          <AnswerSharingConsent
            enabled={Boolean((profile as any)?.share_interview_answers)}
            onChange={setAnswerSharing}
          />

          {/* How it works banner */}
          <div className="bg-surface border border-hairline p-4">
            <div className="flex items-center gap-6 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-ink text-surface text-[10px] font-semibold flex items-center justify-center shrink-0">1</span>
                Read the question
              </div>
              <ChevronRight className="h-3 w-3 shrink-0" />
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-ink text-surface text-[10px] font-semibold flex items-center justify-center shrink-0">2</span>
                Type your answer honestly
              </div>
              <ChevronRight className="h-3 w-3 shrink-0" />
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-ink text-surface text-[10px] font-semibold flex items-center justify-center shrink-0">3</span>
                Compare with ideal answer
              </div>
              <ChevronRight className="h-3 w-3 shrink-0" />
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-ink text-surface text-[10px] font-semibold flex items-center justify-center shrink-0">4</span>
                Rate yourself to track readiness
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-muted-foreground">Path</label>
              <select
                value={selectedPath}
                onChange={e => setSelectedPath(e.target.value as CareerPathKey)}
                className="bg-surface border border-hairline text-ink text-sm px-3 py-1.5 focus:outline-none focus:border-ink cursor-pointer"
              >
                {Object.entries(CAREER_PATHS).map(([key, path]) => (
                  <option key={key} value={key}>{path.emoji} {path.label}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1">
              {(["All", "Easy", "Medium", "Hard"] as const).map(d => (
                <button
                  key={d}
                  onClick={() => setDiffFilter(d)}
                  className={cn(
                    "px-3 py-1.5 text-xs font-semibold  border transition-all",
                    diffFilter === d
                      ? "bg-ink text-surface border-ink"
                      : "bg-surface border-hairline text-muted-foreground hover:border-hairline",
                  )}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {/* Readiness Card */}
          <div className="bg-surface border border-hairline p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <Trophy className="h-5 w-5 text-portal-text" />
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">Interview Readiness</p>
                  <p className="text-sm font-semibold text-ink">{pathInfo.emoji} {pathInfo.label}</p>
                </div>
              </div>
              <div className="text-right">
                <span
                  className={cn(
                    "text-3xl font-mono font-semibold",
                    readinessPct >= 70 ? "text-ink" : readinessPct >= 40 ? "text-attention" : "text-portal-text",
                  )}
                >
                  {readinessPct}%
                </span>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {Object.keys(ratings).length}/{total} rated
                </p>
              </div>
            </div>

            <div className="h-2 bg-canvas border border-hairline overflow-hidden mb-3">
              <div
                className={cn(
                  "h-full transition-all duration-700",
                  readinessPct >= 70 ? "bg-ink" : readinessPct >= 40 ? "bg-attention" : "bg-ink",
                )}
                style={{ width: `${readinessPct}%` }}
              />
            </div>

            <div className="flex gap-6">
              {RATINGS.map(({ key, label, icon }) => {
                const count = Object.values(ratings).filter(r => r === key).length;
                return (
                  <span key={key} className="text-xs text-muted-foreground flex items-center gap-1.5">
                    {icon}
                    <span className="font-mono font-semibold text-ink">{count}</span>
                    {label}
                  </span>
                );
              })}
              <span className="ml-auto text-xs text-muted-foreground flex items-center gap-1.5">
                <span className="font-mono font-semibold text-ink">
                  {Object.keys(submittedAnswers).length}
                </span>
                answered this session
              </span>
            </div>
          </div>

          {/* Questions */}
          <div className="space-y-4">
            <p className="text-xs font-semibold text-muted-foreground">
              {filtered.length} question{filtered.length !== 1 ? "s" : ""}
              {diffFilter !== "All" ? ` · ${diffFilter}` : ""}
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
