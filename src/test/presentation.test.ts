import { describe, it, expect } from "vitest";
import {
  fitTier, formatScore, evidenceTier, pluralize, aOrAn, initials,
} from "@/lib/design/presentation";

describe("fitTier", () => {
  it("bands on the design system's thresholds", () => {
    expect(fitTier(100).label).toBe("Strong");
    expect(fitTier(80).label).toBe("Strong");
    expect(fitTier(79).label).toBe("Good");
    expect(fitTier(65).label).toBe("Good");
    expect(fitTier(64).label).toBe("Partial");
    expect(fitTier(50).label).toBe("Partial");
    expect(fitTier(49).label).toBe("Weak");
    expect(fitTier(0).label).toBe("Weak");
  });

  it("clamps rather than blanking on out-of-range input", () => {
    // A band is a presentation decision. Refusing to render one would
    // leave an empty cell because of a rounding error upstream.
    expect(fitTier(140).label).toBe("Strong");
    expect(fitTier(-20).label).toBe("Weak");
    expect(fitTier(NaN).label).toBe("Weak");
  });
});

describe("formatScore", () => {
  it("renders whole numbers", () => {
    expect(formatScore(82.4)).toBe("82");
    expect(formatScore(82.6)).toBe("83");
  });

  it("shows a dash rather than NaN", () => {
    expect(formatScore(NaN)).toBe("—");
    expect(formatScore(Infinity)).toBe("—");
  });
});

describe("evidenceTier", () => {
  it("ranks verified above corroborated above self-reported", () => {
    expect(evidenceTier({ verified: true })).toBe("verified");
    expect(evidenceTier({ sourcesWithEvidence: 2 })).toBe("corroborated");
    expect(evidenceTier({})).toBe("self-reported");
  });

  it("reads the fit engine's own banding when given it", () => {
    expect(evidenceTier({ backing: "corroborated" })).toBe("corroborated");
    expect(evidenceTier({ backing: "demonstrated" })).toBe("corroborated");
    expect(evidenceTier({ backing: "claimed" })).toBe("self-reported");
    expect(evidenceTier({ backing: "none" })).toBe("self-reported");
  });

  it("does not promote a claim for being confidently worded", () => {
    // The whole product rests on the difference between claiming a skill
    // and evidencing one. Nothing about how a claim is phrased may move
    // it up a tier.
    expect(evidenceTier({ sourcesWithEvidence: 0, backing: "claimed" }))
      .toBe("self-reported");
  });

  it("prefers verification over everything else", () => {
    expect(evidenceTier({ verified: true, backing: "none", sourcesWithEvidence: 0 }))
      .toBe("verified");
  });
});

describe("pluralize", () => {
  it("fixes the '1 applicants' bug from the audit", () => {
    expect(pluralize(1, "applicant")).toBe("1 applicant");
    expect(pluralize(0, "applicant")).toBe("0 applicants");
    expect(pluralize(14, "applicant")).toBe("14 applicants");
  });

  it("takes an explicit plural for irregular words", () => {
    expect(pluralize(1, "match", "matches")).toBe("1 match");
    expect(pluralize(3, "match", "matches")).toBe("3 matches");
  });
});

describe("aOrAn", () => {
  it("fixes 'a Employer' from the cross-role guard", () => {
    expect(aOrAn("Employer")).toBe("an");
    expect(aOrAn("Student")).toBe("a");
  });

  it("follows the sound, not the letter", () => {
    expect(aOrAn("hour")).toBe("an");
    expect(aOrAn("university")).toBe("a");
    expect(aOrAn("user")).toBe("a");
  });

  it("does not throw on empty input", () => {
    expect(aOrAn("")).toBe("a");
  });
});

describe("initials", () => {
  it("takes the first and last word", () => {
    expect(initials("SJR Vasanth")).toBe("SV");
    expect(initials("Sri Sairam Institute of Technology")).toBe("ST");
  });

  it("handles a single name", () => {
    expect(initials("Vasanth")).toBe("V");
  });

  it("drops punctuation rather than rendering it", () => {
    // A display name is sometimes an email address.
    expect(initials("vasanth@example.com")).toBe("VC");
    expect(initials("!!!")).toBe("?");
    expect(initials("")).toBe("?");
  });
});
