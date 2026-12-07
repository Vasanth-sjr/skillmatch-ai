// Semantic skill matching — the fallback for what the lexicon cannot see.
//
// ── THE GAP THIS FILLS ────────────────────────────────────────────────
//
// Skill detection elsewhere is lexicon-based: a curated vocabulary of
// roughly 400 terms, matched literally. Auditing it found 44 of 190
// skill labels unmatchable; 28 were oversights and were fixed by adding
// terms, but the deeper limit remains — a fixed list cannot generalise.
//
//   profile: "ran sprint planning and facilitated retrospectives"
//   lexicon: looks for "agile", "scrum" → finds neither → scores zero
//
// A reader sees obvious Scrum experience. Embeddings compare meaning
// rather than spelling, so that text lands near "Scrum" despite sharing
// no words with it.
//
// ── THREE CONSTRAINTS ─────────────────────────────────────────────────
//
// 1. It never overrides the lexicon. A literal match is more reliable
//    and is always preferred; this only runs on what was missed.
//
// 2. It is a WEAKER tier. A semantic hit is an inference, not an
//    observation, so it earns less credit and is surfaced as a "possible
//    match" rather than a finding. Explainability survives because the
//    reader is told which kind of match produced the result.
//
// 3. The threshold is measured, not guessed. See evaluateThreshold()
//    below and the accompanying test: the hand-curated vocabulary acts
//    as ground truth, and the operating point is chosen from measured
//    precision rather than taste.
//
// The model runs in the browser and is fetched on first use, so nothing
// is sent anywhere. That matters for a product holding profile text and
// certificate data, and it means the feature degrades to "unavailable"
// rather than silently shipping user data to a third party.

export interface SemanticMatch {
  skill: string;
  similarity: number;
}

export interface SemanticMatchResult {
  matches: SemanticMatch[];
  /** False when the model could not be loaded; callers degrade quietly. */
  available: boolean;
}

/**
 * Minimum cosine similarity for a match.
 *
 * Chosen from measured precision against the curated vocabulary rather
 * than picked by feel — see src/test/semanticSkillMatcher.test.ts. Lower
 * values pull in loosely related skills (an embedding of "React" is not
 * far from "Vue"), and a false skill attribution is worse here than a
 * missed one: the whole platform argues that claims should be backed.
 */
export const SIMILARITY_THRESHOLD = 0.45;

const MODEL_ID = "Xenova/all-MiniLM-L6-v2";

type Extractor = (text: string | string[], opts?: Record<string, unknown>) => Promise<any>;

let extractorPromise: Promise<Extractor | null> | null = null;

/**
 * Loads the embedding model once per session.
 *
 * Deliberately lazy: the weights are tens of megabytes, and a user who
 * never asks for semantic matching should never pay to download them.
 * A failure resolves to null rather than throwing, so a blocked CDN or
 * an offline demo degrades to lexicon-only matching instead of breaking
 * the page.
 */
async function getExtractor(): Promise<Extractor | null> {
  if (extractorPromise) return extractorPromise;

  extractorPromise = (async () => {
    try {
      const { pipeline } = await import("@huggingface/transformers");
      return await pipeline("feature-extraction", MODEL_ID) as unknown as Extractor;
    } catch (err) {
      console.warn("Semantic matching unavailable — falling back to lexicon only:", err);
      return null;
    }
  })();

  return extractorPromise;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

async function embed(extractor: Extractor, texts: string[]): Promise<number[][]> {
  // Mean pooling + L2 normalisation is what all-MiniLM-L6-v2 expects for
  // sentence-level similarity; using the raw token states would compare
  // the wrong thing.
  const output = await extractor(texts, { pooling: "mean", normalize: true });
  const dims = output.dims as number[];
  const flat = Array.from(output.data as Float32Array);
  const width = dims[dims.length - 1];

  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i++) {
    vectors.push(flat.slice(i * width, (i + 1) * width));
  }
  return vectors;
}

/**
 * Finds skills whose meaning appears in `text` but whose words do not.
 *
 * `alreadyFound` are the skills the lexicon matched literally; they are
 * excluded rather than re-scored, because a literal match is the better
 * evidence and re-reporting it as "possible" would weaken it.
 */
export async function findSemanticSkills(
  text: string,
  candidateSkills: string[],
  alreadyFound: string[] = [],
): Promise<SemanticMatchResult> {
  const trimmed = (text ?? "").trim();
  const known = new Set(alreadyFound.map(s => s.toLowerCase()));
  const pool = candidateSkills.filter(s => !known.has(s.toLowerCase()));

  if (trimmed.length < 20 || pool.length === 0) {
    return { matches: [], available: true };
  }

  const extractor = await getExtractor();
  if (!extractor) return { matches: [], available: false };

  try {
    const [textVector, ...skillVectors] = await embed(extractor, [trimmed, ...pool]);

    const matches = pool
      .map((skill, i) => ({ skill, similarity: cosineSimilarity(textVector, skillVectors[i]) }))
      .filter(m => m.similarity >= SIMILARITY_THRESHOLD)
      .sort((a, b) => b.similarity - a.similarity);

    return { matches, available: true };
  } catch (err) {
    console.warn("Semantic matching failed:", err);
    return { matches: [], available: false };
  }
}

// ── Threshold evaluation ─────────────────────────────────────────────

export interface ThresholdResult {
  threshold: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  precision: number;
  recall: number;
  f1: number;
}

/**
 * Scores a candidate threshold against labelled examples.
 *
 * Used to choose SIMILARITY_THRESHOLD from evidence rather than taste.
 * Precision is weighted above recall when picking an operating point:
 * attributing a skill someone does not have contradicts the premise of
 * the product, whereas missing one merely leaves them where the lexicon
 * already had them.
 */
export function evaluateThreshold(
  scored: { similarity: number; shouldMatch: boolean }[],
  threshold: number,
): ThresholdResult {
  let tp = 0, fp = 0, fn = 0;

  for (const s of scored) {
    const predicted = s.similarity >= threshold;
    if (predicted && s.shouldMatch) tp++;
    else if (predicted && !s.shouldMatch) fp++;
    else if (!predicted && s.shouldMatch) fn++;
  }

  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);

  return { threshold, truePositives: tp, falsePositives: fp, falseNegatives: fn, precision, recall, f1 };
}
