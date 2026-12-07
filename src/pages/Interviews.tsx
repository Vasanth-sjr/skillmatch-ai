import { useState, useMemo, useEffect, useRef } from "react";
import { DashboardSidebar } from "@/components/dashboard/DashboardSidebar";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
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
  Easy:   "bg-[--ag-success]/10 text-[--ag-success] border border-[--ag-success]/20",
  Medium: "bg-[--ag-warning]/10 text-[--ag-warning] border border-[--ag-warning]/20",
  Hard:   "bg-[--ag-danger]/10 text-[--ag-danger] border border-[--ag-danger]/20",
};

const RATINGS: { key: Rating; label: string; icon: string }[] = [
  { key: "need_practice", label: "Need Practice", icon: "🔴" },
  { key: "good",          label: "Good",           icon: "🟡" },
  { key: "nailed",        label: "Nailed It",      icon: "🟢" },
];

const RATING_BORDER: Record<Rating, string> = {
  need_practice: "border-l-[--ag-danger]",
  good:          "border-l-[--ag-warning]",
  nailed:        "border-l-[--ag-success]",
};

const RATING_BTN: Record<Rating, string> = {
  need_practice: "border-[--ag-danger]/40 text-[--ag-danger] bg-[--ag-danger]/10",
  good:          "border-[--ag-warning]/40 text-[--ag-warning] bg-[--ag-warning]/10",
  nailed:        "border-[--ag-success]/40 text-[--ag-success] bg-[--ag-success]/10",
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
        "rounded-none border border-[--ag-border] bg-[--ag-surface] transition-all duration-200",
        rating ? "border-l-4 " + RATING_BORDER[rating] : "",
      )}
    >
      <div className="p-5 space-y-4">
        {/* Badges */}
        <div className="flex items-center gap-2">
          <span className={cn("px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider", DIFF_STYLES[q.difficulty])}>
            {q.difficulty}
          </span>
          <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[--ag-bg] border border-[--ag-border] text-[--ag-muted]">
            {q.category}
          </span>
          {rating && (
            <span className={cn("ml-auto px-2 py-0.5 text-[10px] font-bold border", RATING_BTN[rating])}>
              {RATINGS.find(r => r.key === rating)?.icon}{" "}
              {RATINGS.find(r => r.key === rating)?.label}
            </span>
          )}
        </div>

        {/* Question */}
        <p className="text-[--ag-text] font-bold text-base leading-relaxed">{q.question}</p>

        {/* Before submit: textarea + submit */}
        {state === "unanswered" ? (
          <div className="space-y-3">
            <textarea
              value={userAnswer}
              onChange={e => handleChange(e.target.value)}
              onPaste={() => { composition.current.pastes += 1; }}
              placeholder="Type your answer here… explain your thinking as you would in a real interview."
              rows={4}
              className="w-full bg-[--ag-bg] border border-[--ag-border] text-[--ag-text] text-sm px-3 py-2.5 placeholder:text-[--ag-muted]/60 focus:outline-none focus:border-[--ag-accent] resize-none leading-relaxed font-['JetBrains_Mono']"
            />
            <div className="flex gap-2">
              <button
                onClick={handleSubmit}
                disabled={!userAnswer.trim()}
                className="flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-widest bg-[--ag-accent] text-[#07080F] hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send className="h-3.5 w-3.5" /> Submit Answer
              </button>
              <button
                onClick={handleSkip}
                className="px-4 py-2 text-xs font-bold uppercase tracking-widest text-[--ag-muted] border border-[--ag-border] hover:border-[--ag-accent]/40 hover:text-[--ag-text] transition-colors"
              >
                Skip — Just Show Answer
              </button>
            </div>

            {/* Disclosure. We record whether an answer was typed or pasted
                and how long it took, and employers see that alongside a
                shared answer. Recording it without saying so would be
                covert monitoring — and this platform's whole argument is
                that people should be able to see what is held about them. */}
            <p className="text-[11px] text-[--ag-muted] flex items-start gap-1.5">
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
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[--ag-muted] mb-1.5">Your Answer</p>
                  <div className="p-3 bg-[--ag-bg] border border-[--ag-border] min-h-[80px]">
                    <p className="text-xs text-[--ag-text] leading-relaxed font-['JetBrains_Mono'] whitespace-pre-wrap">{userAnswer}</p>
                  </div>
                </div>
              )}
              {/* Ideal answer */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[--ag-success] mb-1.5">Ideal Answer</p>
                <div className="p-3 bg-[--ag-success]/5 border border-[--ag-success]/20 min-h-[80px]">
                  <p className="text-xs text-[--ag-text] leading-relaxed">{q.answer}</p>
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
                <div className="border border-[--ag-border] bg-[--ag-bg] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[--ag-muted] mb-2">
                    What's in your answer · {brief.wordCount} words
                  </p>
                  <ul className="grid sm:grid-cols-2 gap-x-4 gap-y-1">
                    {brief.observations.map(o => (
                      <li key={o.label} className="flex items-start gap-1.5 text-[11px]">
                        {o.present
                          ? <Check className="h-3 w-3 mt-0.5 shrink-0 text-[--ag-success]" />
                          : <Minus className="h-3 w-3 mt-0.5 shrink-0 text-[--ag-border]" />}
                        <span className={o.present ? "text-[--ag-text]" : "text-[--ag-muted]"}>
                          {o.label}
                          {o.detail && <span className="text-[--ag-muted]"> — {o.detail}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {missing.length > 0 && (
                    <p className="text-[11px] text-[--ag-muted] mt-2 pt-2 border-t border-[--ag-border]">
                      Strongest answers usually do all five. Worth trying again with
                      {" "}{missing.slice(0, 2).map(o => o.label.toLowerCase()).join(" and ")}.
                    </p>
                  )}
                </div>
              );
            })()}

            {/* Tips */}
            <div className="flex gap-2">
              <Lightbulb className="h-4 w-4 text-[--ag-warning] shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[--ag-muted] mb-1">Tips</p>
                {q.tips.map((tip, i) => (
                  <p key={i} className="text-xs text-[--ag-muted]">• {tip}</p>
                ))}
              </div>
            </div>

            {/* Rate yourself */}
            <div className="pt-3 border-t border-[--ag-border]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[--ag-muted] mb-2">
                Compare your answer to the ideal — how did you do?
              </p>
              <div className="flex gap-2">
                {RATINGS.map(({ key, label, icon }) => (
                  <button
                    key={key}
                    onClick={() => onRate(key)}
                    className={cn(
                      "flex-1 py-2 text-[10px] font-bold uppercase tracking-wider border transition-all",
                      rating === key
                        ? RATING_BTN[key] + " ring-1 ring-offset-1 ring-offset-[--ag-surface]"
                        : "bg-[--ag-bg] border-[--ag-border] text-[--ag-muted] hover:border-[--ag-accent]/40",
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
    <div className="min-h-screen bg-[--ag-bg]">
      <DashboardSidebar />
      <div className="pl-64 min-h-screen transition-all duration-300">
        <DashboardHeader />
        <main className="p-6 space-y-6">

          {/* Header */}
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-['Syne'] font-extrabold text-[--ag-text] tracking-tight flex items-center gap-3">
                <Brain className="h-8 w-8 text-[--ag-accent]" />
                Mock Interview Practice
              </h1>
              <p className="text-sm text-[--ag-muted] mt-1">
                Type your answer · Submit to reveal ideal answer · Compare and rate yourself
              </p>
            </div>
            <button
              onClick={resetAll}
              className="flex items-center gap-2 px-3 py-2 text-xs font-bold uppercase tracking-wider text-[--ag-muted] border border-[--ag-border] hover:border-[--ag-danger]/40 hover:text-[--ag-danger] transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset All
            </button>
          </div>

          <AnswerSharingConsent
            enabled={Boolean((profile as any)?.share_interview_answers)}
            onChange={setAnswerSharing}
          />

          {/* How it works banner */}
          <div className="rounded-none bg-[--ag-surface] border border-[--ag-accent]/20 p-4">
            <div className="flex items-center gap-6 text-xs text-[--ag-muted]">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[--ag-accent] text-[#07080F] text-[10px] font-extrabold flex items-center justify-center shrink-0">1</span>
                Read the question
              </div>
              <ChevronRight className="h-3 w-3 shrink-0" />
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[--ag-accent] text-[#07080F] text-[10px] font-extrabold flex items-center justify-center shrink-0">2</span>
                Type your answer honestly
              </div>
              <ChevronRight className="h-3 w-3 shrink-0" />
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[--ag-accent] text-[#07080F] text-[10px] font-extrabold flex items-center justify-center shrink-0">3</span>
                Compare with ideal answer
              </div>
              <ChevronRight className="h-3 w-3 shrink-0" />
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[--ag-accent] text-[#07080F] text-[10px] font-extrabold flex items-center justify-center shrink-0">4</span>
                Rate yourself to track readiness
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[--ag-muted]">Path</label>
              <select
                value={selectedPath}
                onChange={e => setSelectedPath(e.target.value as CareerPathKey)}
                className="bg-[--ag-surface] border border-[--ag-border] text-[--ag-text] text-sm px-3 py-1.5 focus:outline-none focus:border-[--ag-accent] cursor-pointer"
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
                    "px-3 py-1.5 text-xs font-bold uppercase tracking-wider border transition-all",
                    diffFilter === d
                      ? "bg-[--ag-accent] text-[#07080F] border-[--ag-accent]"
                      : "bg-[--ag-surface] border-[--ag-border] text-[--ag-muted] hover:border-[--ag-accent]/40",
                  )}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {/* Readiness Card */}
          <div className="rounded-none bg-[--ag-surface] border border-[--ag-border] p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <Trophy className="h-5 w-5 text-[--ag-accent]" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[--ag-muted]">Interview Readiness</p>
                  <p className="text-sm font-bold text-[--ag-text]">{pathInfo.emoji} {pathInfo.label}</p>
                </div>
              </div>
              <div className="text-right">
                <span
                  className={cn(
                    "text-3xl font-['JetBrains_Mono'] font-extrabold",
                    readinessPct >= 70 ? "text-[--ag-success]" : readinessPct >= 40 ? "text-[--ag-warning]" : "text-[--ag-accent]",
                  )}
                >
                  {readinessPct}%
                </span>
                <p className="text-[10px] text-[--ag-muted] mt-0.5">
                  {Object.keys(ratings).length}/{total} rated
                </p>
              </div>
            </div>

            <div className="h-2 bg-[--ag-bg] border border-[--ag-border] overflow-hidden mb-3">
              <div
                className={cn(
                  "h-full transition-all duration-700",
                  readinessPct >= 70 ? "bg-[--ag-success]" : readinessPct >= 40 ? "bg-[--ag-warning]" : "bg-[--ag-accent]",
                )}
                style={{ width: `${readinessPct}%` }}
              />
            </div>

            <div className="flex gap-6">
              {RATINGS.map(({ key, label, icon }) => {
                const count = Object.values(ratings).filter(r => r === key).length;
                return (
                  <span key={key} className="text-xs text-[--ag-muted] flex items-center gap-1.5">
                    {icon}
                    <span className="font-['JetBrains_Mono'] font-bold text-[--ag-text]">{count}</span>
                    {label}
                  </span>
                );
              })}
              <span className="ml-auto text-xs text-[--ag-muted] flex items-center gap-1.5">
                <span className="font-['JetBrains_Mono'] font-bold text-[--ag-text]">
                  {Object.keys(submittedAnswers).length}
                </span>
                answered this session
              </span>
            </div>
          </div>

          {/* Questions */}
          <div className="space-y-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[--ag-muted]">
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
        </main>
      </div>
    </div>
  );
};

export default Interviews;
