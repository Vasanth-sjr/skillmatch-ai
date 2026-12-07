import { describe, it, expect } from "vitest";
import { calcFitScore, CandidateProfile, JobRequirements } from "@/lib/fitScore";

const candidate = (skills: string[], over: Partial<CandidateProfile> = {}): CandidateProfile => ({
  full_name: "Test", headline: null, bio: null, career_goal: null,
  skills, experience: [], projects: [], certifications: [], ...over,
});

const job = (required_skills: string[], career_domain: string | null = null): JobRequirements =>
  ({ required_skills, career_domain });

describe("skill matching false positives", () => {
  // REGRESSION: matching used substring containment, so a role requiring
  // Java matched every JavaScript developer. Fit scores were inflated and
  // the missing-skills list was wrong in the candidate's favour.
  const cases: [string, string][] = [
    ["Java", "JavaScript"],
    ["R", "React"],
    ["Go", "MongoDB"],
    ["C", "C++"],
    ["SQL", "NoSQL"],
  ];

  for (const [required, has] of cases) {
    it(`does not match "${required}" against a candidate who only knows "${has}"`, () => {
      const r = calcFitScore(candidate([has]), job([required]));
      expect(r.matchedSkills).toEqual([]);
      expect(r.missingSkills).toEqual([required]);
      expect(r.skillsScore).toBe(0);
    });
  }
});

describe("genuine matches still resolve", () => {
  it("matches an exact skill", () => {
    expect(calcFitScore(candidate(["React"]), job(["React"])).matchedSkills).toEqual(["React"]);
  });

  it("matches through known aliases", () => {
    // These are real equivalences, not accidental substrings.
    const pairs: [string, string][] = [
      ["React", "React.js"],
      ["Kubernetes", "K8s"],
      ["PostgreSQL", "Postgres"],
      ["Node.js", "Node"],
      ["JavaScript", "JS"],
    ];
    for (const [required, has] of pairs) {
      const r = calcFitScore(candidate([has]), job([required]));
      expect(r.matchedSkills, `${required} should match ${has}`).toEqual([required]);
    }
  });

  it("ignores case and punctuation differences", () => {
    expect(calcFitScore(candidate(["power bi"]), job(["Power BI"])).matchedSkills).toEqual(["Power BI"]);
  });
});

describe("score arithmetic", () => {
  it("scales the skills component by proportion matched", () => {
    const r = calcFitScore(candidate(["React", "TypeScript"]), job(["React", "TypeScript", "Go", "Rust"]));
    expect(r.matchedSkills).toHaveLength(2);
    expect(r.skillsScore).toBe(20); // 2 of 4 -> half of 40
  });

  it("reports every unmatched requirement as missing", () => {
    const r = calcFitScore(candidate(["React"]), job(["React", "Docker", "AWS"]));
    expect(r.missingSkills).toEqual(["Docker", "AWS"]);
  });

  it("never exceeds 100", () => {
    const rich = candidate(["React", "TypeScript"], {
      headline: "Dev", bio: "Bio", career_goal: "frontend_dev",
      experience: [{}, {}], projects: [{}], certifications: [{}],
      linkedin_url: "https://x", github_url: "https://y",
    });
    const r = calcFitScore(rich, job(["React"], "frontend_dev"));
    expect(r.total).toBeLessThanOrEqual(100);
  });

  it("handles a job with no listed requirements without dividing by zero", () => {
    const r = calcFitScore(candidate(["React"]), job([]));
    expect(Number.isFinite(r.skillsScore)).toBe(true);
    expect(r.missingSkills).toEqual([]);
  });

  it("handles a candidate with no skills", () => {
    const r = calcFitScore(candidate([]), job(["React"]));
    expect(r.skillsScore).toBe(0);
    expect(r.missingSkills).toEqual(["React"]);
  });
});
