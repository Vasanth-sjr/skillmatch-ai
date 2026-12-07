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

describe("evidence tiers", () => {
  const withExperience = () => candidate(["React"], {
    experience: [{ title: "Intern", description: "Built dashboards in React for the ops team" }],
  });

  it("ranks a corroborated skill above a demonstrated one above a claimed one", () => {
    // The point of the rework: backing must change the score.
    const claimedOnly = calcFitScore(candidate(["React"]), job(["React"]));
    const demonstrated = calcFitScore(withExperience(), job(["React"]));
    const corroborated = calcFitScore(
      withExperience(), job(["React"]), { react: { sourcesWithEvidence: 2 } },
    );

    expect(claimedOnly.skillsScore).toBeLessThan(demonstrated.skillsScore);
    expect(demonstrated.skillsScore).toBeLessThan(corroborated.skillsScore);
  });

  it("labels how each required skill is backed", () => {
    const r = calcFitScore(withExperience(), job(["React", "Docker"]));
    const byName = Object.fromEntries(r.assessments.map(a => [a.skill, a.backing]));
    expect(byName["React"]).toBe("demonstrated");
    expect(byName["Docker"]).toBe("none");
  });

  it("counts corroborated requirements", () => {
    const r = calcFitScore(
      candidate(["React", "Docker"]), job(["React", "Docker"]),
      { react: { sourcesWithEvidence: 3 } },
    );
    expect(r.corroboratedCount).toBe(1);
  });

  it("still scores a candidate with no AMSCE evidence at all", () => {
    // Most candidates will never have used Skill Reviews. Absence must
    // cost them the top tier without breaking the ranking.
    const r = calcFitScore(candidate(["React"]), job(["React"]));
    expect(r.total).toBeGreaterThan(0);
    expect(r.corroboratedCount).toBe(0);
  });
});

describe("no longer rewards form-filling", () => {
  it("ignores profile completeness entirely", () => {
    // REGRESSION: 10 points used to be awarded for filling in a bio,
    // headline and links — none of which say anything about fit.
    const bare = candidate(["React"]);
    const padded = candidate(["React"], {
      headline: "Developer", bio: "A long and carefully written bio",
      linkedin_url: "https://x", github_url: "https://y", portfolio_url: "https://z",
    });
    expect(calcFitScore(padded, job(["React"])).total)
      .toBe(calcFitScore(bare, job(["React"])).total);
  });

  it("does not reward merely having rows of experience", () => {
    // REGRESSION: 20 points went to anyone with >=2 experience entries,
    // regardless of content. Two irrelevant internships scored as high
    // as two doing exactly the required work.
    const irrelevant = candidate(["React"], {
      experience: [
        { title: "Server", description: "Waited tables at a cafe" },
        { title: "Cashier", description: "Handled till and stock" },
      ],
    });
    const relevant = candidate(["React"], {
      experience: [{ title: "Intern", description: "Built React components for the dashboard" }],
    });
    expect(relevant.skills).toEqual(irrelevant.skills);
    expect(calcFitScore(relevant, job(["React"])).total)
      .toBeGreaterThan(calcFitScore(irrelevant, job(["React"])).total);
  });

  it("counts only certificates relevant to the role", () => {
    const unrelated = candidate(["React"], {
      certifications: [{ name: "Food Safety Level 2", issuer: "Local Council" }],
    });
    const relevant = candidate(["React"], {
      certifications: [{ name: "React Developer Certification", issuer: "Coursera" }],
    });
    expect(calcFitScore(unrelated, job(["React"])).credentialScore).toBe(0);
    expect(calcFitScore(relevant, job(["React"])).credentialScore).toBeGreaterThan(0);
  });
});

describe("score arithmetic", () => {
  it("scales the skills component by proportion matched", () => {
    const r = calcFitScore(candidate(["React", "TypeScript"]), job(["React", "TypeScript", "Go", "Rust"]));
    expect(r.matchedSkills).toHaveLength(2);
    expect(r.skillsScore).toBeGreaterThan(0);
    expect(r.skillsScore).toBeLessThan(70);
  });

  it("reports every unmatched requirement as missing", () => {
    const r = calcFitScore(candidate(["React"]), job(["React", "Docker", "AWS"]));
    expect(r.missingSkills).toEqual(["Docker", "AWS"]);
  });

  it("never exceeds 100", () => {
    const r = calcFitScore(
      candidate(["React"], {
        career_goal: "frontend_dev",
        experience: [{ title: "Dev", description: "React work" }],
        certifications: [{ name: "React Certification", issuer: "Coursera" }],
      }),
      job(["React"], "frontend_dev"),
      { react: { sourcesWithEvidence: 4 } },
    );
    expect(r.total).toBeLessThanOrEqual(100);
  });

  it("gives an unspecified job the midpoint rather than zero", () => {
    // An under-specified posting should not rank every applicant as a
    // bad fit — that is the employer's omission, not the candidate's.
    const r = calcFitScore(candidate(["React"]), job([]));
    expect(Number.isFinite(r.skillsScore)).toBe(true);
    expect(r.skillsScore).toBeGreaterThan(0);
    expect(r.missingSkills).toEqual([]);
  });

  it("handles a candidate with no skills", () => {
    const r = calcFitScore(candidate([]), job(["React"]));
    expect(r.skillsScore).toBe(0);
    expect(r.missingSkills).toEqual(["React"]);
  });
});
