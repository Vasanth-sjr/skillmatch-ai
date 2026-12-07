// Observations about a written interview answer, for a human reviewer.
//
// ── WHY THIS PRODUCES NOTES AND NOT A SCORE ───────────────────────────
//
// It would be easy to emit "communication: 7.2/10". That would be the
// wrong thing to build. A number invites a reviewer to defer to it, and
// an opaque score attached to a hiring decision is exactly the shape of
// system that employment-screening regulation treats as high risk — and
// that this platform's determinism argument exists to avoid.
//
// So every output here is an observation a reader can verify against the
// text in front of them: "gives a concrete example", "explains a
// trade-off". The reviewer still judges. The analysis only makes sure
// they are judging something real rather than an impression — which is
// what was wrong with asking them to rate "communication" cold.
//
// All of it is deterministic. No model, no training data, nothing a
// candidate is scored by without being able to see why.

import { extractVocabTerms } from "@/lib/skillVocabulary";

export interface Observation {
  /** Short label shown to the reviewer. */
  label: string;
  /** Whether the answer exhibits this trait. */
  present: boolean;
  /** What was actually found, when present. */
  detail?: string;
}

export interface AnswerBrief {
  wordCount: number;
  sentenceCount: number;
  observations: Observation[];
}

// Phrases that signal the writer is weighing alternatives rather than
// reciting a definition. Deliberately common words: this detects whether
// reasoning is being shown, not how eloquent it is.
const TRADEOFF_MARKERS = [
  "trade-off", "tradeoff", "however", "but ", "whereas", "downside",
  "instead", "on the other hand", "the catch", "drawback", "at the cost",
];

const CAUSAL_MARKERS = [
  "because", "since ", "so that", "which means", "the reason", "that way",
  "as a result", "therefore", "leads to",
];

// First-person ownership suggests lived experience rather than a
// textbook answer. It does NOT prove it — a generic answer can be
// rewritten in the first person — which is why this is reported as an
// observation and not as proof of authenticity.
const OWNERSHIP_MARKERS = [
  "i ", "i'm", "i've", "my ", "we ", "we're", "we've", "our ",
];

function countSentences(text: string): number {
  return text.split(/[.!?]+(?:\s|$)/).filter(s => s.trim().length > 0).length;
}

function hasAny(lower: string, markers: string[]): string | null {
  for (const m of markers) {
    if (lower.includes(m)) return m.trim();
  }
  return null;
}

export function buildAnswerBrief(answer: string): AnswerBrief {
  const text = (answer ?? "").trim();
  const lower = " " + text.toLowerCase() + " ";

  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const sentenceCount = countSentences(text);

  const tradeoff = hasAny(lower, TRADEOFF_MARKERS);
  const causal = hasAny(lower, CAUSAL_MARKERS);
  const ownership = hasAny(lower, OWNERSHIP_MARKERS);

  const terms = extractVocabTerms(text);
  // Digits that look like quantities rather than version numbers in prose.
  const hasNumbers = /\b\d+(\.\d+)?\s*(%|ms|s\b|x\b|k\b|gb|mb|users|rows|times)/i.test(text);

  const observations: Observation[] = [
    {
      label: "Explains why, not just what",
      present: Boolean(causal),
      detail: causal ? `uses “${causal}”` : undefined,
    },
    {
      label: "Weighs a trade-off",
      present: Boolean(tradeoff),
      detail: tradeoff ? `uses “${tradeoff}”` : undefined,
    },
    {
      label: "Speaks from their own work",
      present: Boolean(ownership),
      detail: ownership ? "written in the first person" : undefined,
    },
    {
      label: "Names specific technologies",
      present: terms.length > 0,
      detail: terms.length ? terms.slice(0, 6).join(", ") : undefined,
    },
    {
      label: "Cites concrete figures",
      present: hasNumbers,
    },
  ];

  return { wordCount, sentenceCount, observations };
}

// ── How the answer was composed ──────────────────────────────────────
//
// Recorded while the candidate types. This exists because blocking paste
// does not work — it is trivially bypassed by retyping, and it breaks
// clipboard access for assistive technology. Recording how an answer
// arrived is honest where prevention is theatre: the reviewer sees the
// context and weighs it themselves, and nobody is accused of anything.

export interface CompositionMetrics {
  pasteCount: number;
  /** Seconds between the first keystroke and submission. */
  composeSeconds: number;
  /** Separate editing actions, a rough proxy for drafting. */
  revisionCount: number;
}

export type CompositionTone = "neutral" | "notable";

export interface CompositionSummary {
  label: string;
  tone: CompositionTone;
}

/**
 * Describes composition without passing judgement.
 *
 * "Pasted in one action" is a fact. It is NOT evidence of cheating —
 * a candidate may have drafted in another editor, and plenty of honest
 * writing is composed elsewhere. The wording stays descriptive so a
 * reviewer draws their own conclusion.
 */
export function describeComposition(m: CompositionMetrics | null): CompositionSummary | null {
  if (!m) return null;

  const mins = Math.floor(m.composeSeconds / 60);
  const secs = m.composeSeconds % 60;
  const duration = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;

  if (m.pasteCount > 0 && m.revisionCount <= 3) {
    return { label: `pasted in, little editing · ${duration}`, tone: "notable" };
  }
  if (m.pasteCount > 0) {
    return { label: `pasted then edited · ${m.revisionCount} revisions · ${duration}`, tone: "neutral" };
  }
  return { label: `typed · ${m.revisionCount} revisions · ${duration}`, tone: "neutral" };
}
