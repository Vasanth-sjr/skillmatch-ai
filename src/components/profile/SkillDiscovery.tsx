// Finds skills a profile demonstrates but never names.
//
// Placed on the candidate's OWN profile deliberately. Semantic matching
// infers rather than observes, and an inference is fine as a suggestion
// someone accepts or rejects. Letting it quietly raise an employer-facing
// score would be a different thing entirely — the person being judged
// would never see the reasoning, which is exactly what this platform
// argues against everywhere else.
//
// So nothing here is applied automatically. The user is shown what was
// found, told it is a guess, and chooses.

import { useState } from "react";
import { Sparkles, Loader2, Plus, Info, Check } from "lucide-react";
import { findSemanticSkills, SemanticMatch } from "@/lib/amsce/semanticSkillMatcher";
import { SKILL_POOLS } from "@/data/skillPools";
import { cn } from "@/lib/utils";

type State = "idle" | "scanning" | "done" | "unavailable";

export function SkillDiscovery({
  narrativeText, currentSkills, onAddSkills,
}: {
  /** Experience and project text to read. */
  narrativeText: string;
  currentSkills: string[];
  onAddSkills: (skills: string[]) => Promise<void>;
}) {
  const [state, setState] = useState<State>("idle");
  const [matches, setMatches] = useState<SemanticMatch[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);

  const hasText = narrativeText.trim().length >= 40;

  const scan = async () => {
    setState("scanning");
    const pool = Array.from(new Set(Object.values(SKILL_POOLS).flat()));
    const result = await findSemanticSkills(narrativeText, pool, currentSkills);

    if (!result.available) { setState("unavailable"); return; }
    setMatches(result.matches.slice(0, 8));
    setSelected(new Set());
    setState("done");
  };

  const toggle = (skill: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(skill) ? next.delete(skill) : next.add(skill);
      return next;
    });
  };

  const add = async () => {
    setAdding(true);
    try {
      await onAddSkills([...selected]);
      setMatches(prev => prev.filter(m => !selected.has(m.skill)));
      setSelected(new Set());
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="border border-[--ag-border] bg-[--ag-bg] p-3 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[--ag-text] flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[--ag-accent]" /> Find skills in your profile
          </p>
          <p className="text-[11px] text-[--ag-muted] mt-0.5">
            Reads your experience and projects for skills you've shown but not listed.
          </p>
        </div>
        {state !== "scanning" && (
          <button
            onClick={scan}
            disabled={!hasText}
            className={cn(
              "shrink-0 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider border transition-all",
              hasText
                ? "bg-[--ag-surface] border-[--ag-border] text-[--ag-accent] hover:border-[--ag-accent]/50"
                : "bg-[--ag-surface] border-[--ag-border] text-[--ag-muted] cursor-not-allowed",
            )}
          >
            {state === "done" ? "Scan again" : "Scan"}
          </button>
        )}
      </div>

      {!hasText && (
        <p className="text-[11px] text-[--ag-muted]">
          Add some experience or project descriptions first — there's nothing to read yet.
        </p>
      )}

      {state === "scanning" && (
        <p className="text-[11px] text-[--ag-muted] flex items-center gap-1.5">
          <Loader2 className="h-3 w-3 animate-spin" />
          Reading your profile… the first scan downloads a language model, so it takes a moment.
        </p>
      )}

      {state === "unavailable" && (
        <p className="text-[11px] text-[--ag-muted]">
          Couldn't load the model — this needs a network connection the first time.
          Everything else on your profile works as normal.
        </p>
      )}

      {state === "done" && matches.length === 0 && (
        <p className="text-[11px] text-[--ag-muted]">
          Nothing new found. Your listed skills already cover what your profile describes.
        </p>
      )}

      {state === "done" && matches.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] text-[--ag-muted] flex items-start gap-1.5">
            <Info className="h-3 w-3 mt-0.5 shrink-0" />
            These are <span className="font-semibold">possible</span> matches based on meaning, not
            exact wording — so check each one. Nothing is added unless you pick it.
          </p>

          <div className="flex flex-wrap gap-1.5">
            {matches.map(m => {
              const picked = selected.has(m.skill);
              return (
                <button
                  key={m.skill}
                  onClick={() => toggle(m.skill)}
                  title={`similarity ${m.similarity.toFixed(2)}`}
                  className={cn(
                    "inline-flex items-center gap-1 px-2 py-1 text-[11px] border transition-all",
                    picked
                      ? "bg-[--ag-accent] border-[--ag-accent] text-white"
                      : "bg-[--ag-surface] border-[--ag-border] text-[--ag-text] hover:border-[--ag-accent]/50",
                  )}
                >
                  {picked ? <Check className="h-2.5 w-2.5" /> : <Plus className="h-2.5 w-2.5" />}
                  {m.skill}
                </button>
              );
            })}
          </div>

          {selected.size > 0 && (
            <button
              onClick={add}
              disabled={adding}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider bg-[--ag-accent] border border-[--ag-accent] text-white disabled:opacity-60"
            >
              {adding ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
              Add {selected.size} skill{selected.size === 1 ? "" : "s"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
