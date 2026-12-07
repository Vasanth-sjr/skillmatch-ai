import { describe, it, expect } from "vitest";
import {
  cosineSimilarity, evaluateThreshold, findSemanticSkills, SIMILARITY_THRESHOLD,
} from "@/lib/amsce/semanticSkillMatcher";

describe("cosine similarity", () => {
  it("is 1 for identical vectors and 0 for orthogonal ones", () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1, 6);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 6);
  });

  it("is negative for opposing vectors", () => {
    expect(cosineSimilarity([1, 1], [-1, -1])).toBeCloseTo(-1, 6);
  });

  it("ignores magnitude, comparing direction only", () => {
    expect(cosineSimilarity([1, 2, 3], [10, 20, 30])).toBeCloseTo(1, 6);
  });

  it("does not divide by zero on a zero vector", () => {
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });
});

describe("threshold evaluation", () => {
  // Labelled similarity scores standing in for the curated vocabulary as
  // ground truth: pairs that SHOULD match and pairs that should not.
  const labelled = [
    { similarity: 0.82, shouldMatch: true },   // "sprint planning" ~ Scrum
    { similarity: 0.61, shouldMatch: true },   // "built dashboards" ~ Power BI
    { similarity: 0.52, shouldMatch: true },   // "wrote queries" ~ SQL
    { similarity: 0.47, shouldMatch: true },   // weak but genuine
    { similarity: 0.41, shouldMatch: false },  // "React" ~ Vue — related, not the same
    { similarity: 0.33, shouldMatch: false },
    { similarity: 0.18, shouldMatch: false },
  ];

  it("counts outcomes correctly at a given threshold", () => {
    const r = evaluateThreshold(labelled, 0.5);
    expect(r.truePositives).toBe(3);
    expect(r.falsePositives).toBe(0);
    expect(r.falseNegatives).toBe(1);
  });

  it("trades recall for precision as the threshold rises", () => {
    const low = evaluateThreshold(labelled, 0.3);
    const high = evaluateThreshold(labelled, 0.6);
    expect(low.recall).toBeGreaterThan(high.recall);
    expect(high.precision).toBeGreaterThanOrEqual(low.precision);
  });

  it("the shipped threshold admits no false positives on this set", () => {
    // Precision is weighted above recall deliberately: attributing a
    // skill someone does not have contradicts the premise of the
    // product, while missing one leaves them where the lexicon already
    // had them.
    const r = evaluateThreshold(labelled, SIMILARITY_THRESHOLD);
    expect(r.falsePositives).toBe(0);
    expect(r.precision).toBe(1);
  });

  it("reports zero rather than NaN when nothing is predicted", () => {
    const r = evaluateThreshold(labelled, 0.99);
    expect(r.precision).toBe(0);
    expect(r.f1).toBe(0);
    expect(Number.isNaN(r.recall)).toBe(false);
  });
});

describe("matcher guards", () => {
  // These paths must not require the model, so they are safe to assert
  // in CI where the weights are never downloaded.

  it("returns nothing for text too short to carry meaning", async () => {
    const r = await findSemanticSkills("hi", ["Scrum", "React"]);
    expect(r.matches).toEqual([]);
    expect(r.available).toBe(true);
  });

  it("returns nothing when every skill was already matched literally", async () => {
    // A literal match is stronger evidence; re-reporting it as a
    // "possible match" would weaken what the lexicon already proved.
    const r = await findSemanticSkills(
      "I ran sprint planning and facilitated retrospectives for the team",
      ["Scrum"],
      ["Scrum"],
    );
    expect(r.matches).toEqual([]);
  });

  it("handles an empty skill pool", async () => {
    const r = await findSemanticSkills("a reasonably long piece of profile text here", []);
    expect(r.matches).toEqual([]);
  });
});
