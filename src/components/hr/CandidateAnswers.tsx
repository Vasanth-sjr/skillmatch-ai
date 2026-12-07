// A candidate's own written interview answers, shown to employers they
// applied to — and only with the candidate's explicit consent.
//
// This is the most persuasive artifact in the product, and the reason is
// that it requires no trust in us at all. Every other signal asks a
// recruiter to believe our scoring; this one hands them the candidate's
// actual reasoning and lets them judge it the way they would in a room.
//
// It renders nothing when there's nothing to show. A component that said
// "this candidate has not shared their answers" would turn a free choice
// into something a candidate is visibly penalised for declining, which
// would make the consent meaningless.

import { useState } from "react";
import { MessageSquareText, ChevronDown, Check, Minus, Clock } from "lucide-react";
import { buildAnswerBrief, describeComposition } from "@/lib/interviews/answerSignals";
import { CandidateAnswer } from "@/lib/amsce/candidateEvidence";
import { INTERVIEW_QUESTIONS } from "@/data/interviewQuestions";
import { CAREER_PATHS, CareerPathKey } from "@/data/careerPaths";
import { cn } from "@/lib/utils";
import { Card, Inset, Tag } from "@/components/ds/Primitives";
import { pluralize } from "@/lib/design/presentation";

function questionText(questionId: string): string | null {
  for (const list of Object.values(INTERVIEW_QUESTIONS)) {
    const found = (list as any[]).find(q => q.id === questionId);
    if (found) return found.question;
  }
  return null;
}

function questionSkills(questionId: string): string[] {
  for (const list of Object.values(INTERVIEW_QUESTIONS)) {
    const found = (list as any[]).find(q => q.id === questionId);
    if (found) return found.skills ?? [];
  }
  return [];
}

export function CandidateAnswers({ answers }: { answers: CandidateAnswer[] }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  if (answers.length === 0) return null;

  const visible = showAll ? answers : answers.slice(0, 3);

  return (
    <Card className="space-y-md">
      <div>
        <h2 className="text-title-lg text-ink flex items-center gap-2">
          <MessageSquareText aria-hidden="true" className="h-4 w-4 text-portal-text" />
          In their own words
        </h2>
        <p className="mt-1 text-body-sm text-muted-foreground">
          Practice interview answers this candidate chose to share. Unedited, and
          written before they applied to you.
        </p>
      </div>

      <div className="divide-y divide-hairline">
        {visible.map(a => {
          const q = questionText(a.questionId);
          const skills = questionSkills(a.questionId);
          const isOpen = expanded === a.questionId;
          const path = CAREER_PATHS[a.careerPath as CareerPathKey];

          return (
            <div key={a.questionId} className="py-2.5">
              <button
                type="button"
                onClick={() => setExpanded(isOpen ? null : a.questionId)}
                aria-expanded={isOpen}
                className={cn(
                  "w-full flex items-start gap-sm text-left rounded-input py-1",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]",
                )}
              >
                <div className="flex-1 min-w-0">
                  <p className="text-title-md text-ink">
                    {q ?? "Interview question"}
                  </p>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    {path && (
                      <span className="text-body-sm text-muted-foreground">{path.label}</span>
                    )}
                    {skills.slice(0, 3).map(s => <Tag key={s}>{s}</Tag>)}
                    <span className="font-mono text-mono-score tabular-nums text-muted-foreground">
                      {pluralize(a.answerText.trim().split(/\s+/).length, "word")}
                    </span>
                  </div>
                </div>
                <ChevronDown aria-hidden="true" className={cn(
                  "h-4 w-4 text-muted-foreground shrink-0 transition-transform duration-state-change",
                  isOpen && "rotate-180",
                )} />
              </button>

              {isOpen && (() => {
                const brief = buildAnswerBrief(a.answerText);
                const composition = describeComposition(a.composition, a.answerText.length);
                return (
                  <div className="mt-sm space-y-sm">
                    <blockquote className="text-body-md text-muted-foreground leading-relaxed whitespace-pre-wrap border-l-2 border-portal pl-md">
                      {a.answerText}
                    </blockquote>

                    {/* Observations a reader can check against the text
                        above. Deliberately not a score: a number would
                        invite deference instead of judgement. */}
                    <Inset>
                      <p className="text-label-md text-ink mb-sm">
                        What's in this answer
                      </p>
                      <ul className="space-y-1">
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

                      {composition && (
                        <p className="flex items-start gap-1.5 text-body-sm text-muted-foreground mt-sm pt-sm border-t border-hairline">
                          <Clock aria-hidden="true" className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                          <span>
                            {composition.label}
                            {composition.tone === "notable" && (
                              <span className="block">
                                Context only — drafting elsewhere and pasting is common.
                              </span>
                            )}
                          </span>
                        </p>
                      )}
                    </Inset>
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>

      {answers.length > 3 && (
        <button
          type="button"
          onClick={() => setShowAll(s => !s)}
          className={cn(
            "text-label-md text-ink underline underline-offset-4 rounded-cta",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
          )}
        >
          {showAll ? "Show fewer" : `Show all ${pluralize(answers.length, "answer")}`}
        </button>
      )}
    </Card>
  );
}
