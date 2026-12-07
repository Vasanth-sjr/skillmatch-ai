import { describe, it, expect } from "vitest";
import { buildAnswerBrief, describeComposition } from "@/lib/interviews/answerSignals";

const present = (brief: ReturnType<typeof buildAnswerBrief>, label: string) =>
  brief.observations.find(o => o.label === label)?.present;

describe("answer brief", () => {
  it("counts words and sentences", () => {
    const b = buildAnswerBrief("We used Redis. It cut latency a lot.");
    expect(b.wordCount).toBe(8);
    expect(b.sentenceCount).toBe(2);
  });

  it("notices causal explanation", () => {
    expect(present(buildAnswerBrief("We cached it because the query was slow."), "Explains why, not just what")).toBe(true);
    expect(present(buildAnswerBrief("Redis is an in-memory key-value store."), "Explains why, not just what")).toBe(false);
  });

  it("notices a weighed trade-off", () => {
    expect(present(buildAnswerBrief("Indexes speed reads, however writes get slower."), "Weighs a trade-off")).toBe(true);
    expect(present(buildAnswerBrief("An index makes lookups fast."), "Weighs a trade-off")).toBe(false);
  });

  it("notices first-person ownership", () => {
    expect(present(buildAnswerBrief("I profiled the endpoint myself."), "Speaks from their own work")).toBe(true);
    expect(present(buildAnswerBrief("One should profile the endpoint."), "Speaks from their own work")).toBe(false);
  });

  it("lists the technologies actually named", () => {
    const b = buildAnswerBrief("We moved from MongoDB to PostgreSQL and added Redis caching.");
    const obs = b.observations.find(o => o.label === "Names specific technologies");
    expect(obs?.present).toBe(true);
    expect(obs?.detail).toMatch(/postgresql|mongodb|redis/i);
  });

  it("spots concrete figures but not bare numbers in prose", () => {
    expect(present(buildAnswerBrief("Latency dropped from 800ms to 40ms."), "Cites concrete figures")).toBe(true);
    expect(present(buildAnswerBrief("There are 3 main approaches to this."), "Cites concrete figures")).toBe(false);
  });

  it("handles an empty answer without throwing", () => {
    const b = buildAnswerBrief("");
    expect(b.wordCount).toBe(0);
    expect(b.observations.every(o => !o.present)).toBe(true);
  });

  it("never emits a score — only verifiable observations", () => {
    // The whole point: a reviewer must be able to check each claim
    // against the text. A number would invite deference instead.
    const b = buildAnswerBrief("I used Redis because reads were slow, however memory cost rose.");
    expect(b).not.toHaveProperty("score");
    expect(b).not.toHaveProperty("rating");
    for (const o of b.observations) {
      expect(typeof o.label).toBe("string");
      expect(typeof o.present).toBe("boolean");
    }
  });
});

describe("composition summary", () => {
  it("describes typing as neutral", () => {
    const s = describeComposition({ pasteCount: 0, composeSeconds: 365, revisionCount: 420 }, 400);
    expect(s?.tone).toBe("neutral");
    expect(s?.label).toContain("typed");
    expect(s?.label).toContain("6m 5s");
  });

  it("never shows the raw keystroke count", () => {
    // REGRESSION: this was surfaced directly and read as "415 revisions"
    // for an answer that had simply been typed once. The counter fires
    // per input event, so the raw number implies frantic rewriting where
    // there was none.
    const s = describeComposition({ pasteCount: 0, composeSeconds: 185, revisionCount: 415 }, 400);
    expect(s?.label).not.toContain("415");
    expect(s?.label).not.toMatch(/\d+\s*revisions/);
  });

  it("flags a paste that was barely touched afterwards", () => {
    const s = describeComposition({ pasteCount: 1, composeSeconds: 3, revisionCount: 2 }, 400);
    expect(s?.tone).toBe("notable");
    expect(s?.label).toContain("pasted");
  });

  it("treats paste followed by real editing as unremarkable", () => {
    // Drafting elsewhere then revising is ordinary, honest behaviour.
    const s = describeComposition({ pasteCount: 1, composeSeconds: 240, revisionCount: 300 }, 400);
    expect(s?.tone).toBe("neutral");
    expect(s?.label).toMatch(/rewritten|edited/);
  });

  it("never accuses — the wording stays descriptive", () => {
    const s = describeComposition({ pasteCount: 1, composeSeconds: 2, revisionCount: 0 }, 400);
    expect(s?.label.toLowerCase()).not.toMatch(/cheat|fake|suspicious|ai|plagiar/);
  });

  it("returns nothing when no metrics were recorded", () => {
    expect(describeComposition(null)).toBeNull();
  });

  it("does not divide by zero on an empty answer", () => {
    expect(() => describeComposition({ pasteCount: 1, composeSeconds: 1, revisionCount: 0 }, 0)).not.toThrow();
  });
});
