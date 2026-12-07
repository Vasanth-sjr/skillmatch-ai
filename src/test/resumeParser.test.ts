import { describe, it, expect } from "vitest";
import { parseResume } from "@/lib/resume/resumeParser";
import { splitSections, headingFor } from "@/lib/resume/sections";

const RESUME = `Vasanth S J R
Aspiring Data Analyst
vasanth@example.com | +91 98765 43210
linkedin.com/in/vasanth-sjr | github.com/Vasanth-sjr

SKILLS
Python, SQL, Power BI, Pandas, Excel

EXPERIENCE
Data Analyst Intern — Acme Analytics    Jan 2025 - Jun 2025
Built Power BI dashboards tracking daily operations.
Wrote SQL queries to clean and join reporting tables.

Junior Analyst — Beta Corp    Jul 2025 - Present
Owning the weekly reporting pipeline.

EDUCATION
B.E. Computer Science — Sri Sai Ram Institute    2022 - 2026

PROJECTS
Sales Forecasting Dashboard
Predicted monthly revenue using regression.
`;

describe("section splitting", () => {
  it("recognises conventional headings", () => {
    expect(headingFor("EXPERIENCE")).toBe("experience");
    expect(headingFor("Technical Skills")).toBe("skills");
    expect(headingFor("Education")).toBe("education");
  });

  it("does not treat prose mentioning a keyword as a heading", () => {
    // Without a length bound this sentence would start a section
    // mid-paragraph and swallow everything after it.
    expect(headingFor("I have four years of experience building APIs")).toBeNull();
    expect(headingFor("Led the skills assessment programme for new hires.")).toBeNull();
  });

  it("keeps pre-heading text under header", () => {
    const s = splitSections(RESUME);
    expect(s.header).toContain("Vasanth S J R");
    expect(s.experience).toContain("Acme Analytics");
    expect(s.skills).toContain("Power BI");
  });
});

describe("contact extraction", () => {
  const r = parseResume(RESUME);

  it("finds the email", () => expect(r.email).toBe("vasanth@example.com"));
  it("finds the LinkedIn URL", () => expect(r.linkedinUrl).toContain("linkedin.com/in/vasanth-sjr"));
  it("finds the GitHub URL", () => expect(r.githubUrl).toContain("github.com/Vasanth-sjr"));

  it("takes the name from the first line, not a contact line", () => {
    expect(r.fullName).toBe("Vasanth S J R");
  });

  it("reads the line below the name as a headline", () => {
    expect(r.headline).toBe("Aspiring Data Analyst");
  });
});

describe("skills", () => {
  it("extracts skills through the shared vocabulary", () => {
    const r = parseResume(RESUME);
    const lower = r.skills.map(s => s.toLowerCase());
    expect(lower).toContain("sql");
    expect(lower.some(s => s.includes("power bi") || s === "powerbi")).toBe(true);
  });
});

describe("experience entries", () => {
  const r = parseResume(RESUME);

  it("splits roles on their date ranges", () => {
    expect(r.experience).toHaveLength(2);
  });

  it("separates title from company", () => {
    expect(r.experience[0].title).toBe("Data Analyst Intern");
    expect(r.experience[0].company).toBe("Acme Analytics");
  });

  it("parses start and end dates", () => {
    expect(r.experience[0].startMonth).toBe("Jan");
    expect(r.experience[0].startYear).toBe("2025");
    expect(r.experience[0].endYear).toBe("2025");
  });

  it("marks an ongoing role as current", () => {
    expect(r.experience[1].current).toBe(true);
    expect(r.experience[1].endYear).toBe("");
  });

  it("keeps the bullet text as the description", () => {
    expect(r.experience[0].description).toContain("Power BI dashboards");
  });
});

describe("education and projects", () => {
  const r = parseResume(RESUME);

  it("reads a degree and institution", () => {
    expect(r.education[0].degree).toContain("B.E.");
    expect(r.education[0].institution).toContain("Sri Sai Ram");
  });

  it("reads project titles", () => {
    expect(r.projects[0].title).toBe("Sales Forecasting Dashboard");
  });
});

describe("honesty about failure", () => {
  it("warns when no standard sections are found", () => {
    // The two-column case: PDF extraction interleaves the columns and
    // the result is unparseable. The user must be told, not handed
    // silent nonsense.
    const r = parseResume("Vasanth  Python  2022  Acme  SQL  Chennai  B.E.  Beta");
    expect(r.warnings.join(" ")).toMatch(/two columns|standard sections/i);
  });

  it("warns when an experience section cannot be split", () => {
    const r = parseResume("Name Here\n\nEXPERIENCE\nSome prose with no dates at all.\n");
    expect(r.warnings.join(" ")).toMatch(/couldn't split it into roles/i);
  });

  it("never invents certificates", () => {
    // A certificate without a credential ID cannot be verified, and
    // importing one would dilute the signal the platform exists for.
    const r = parseResume(RESUME + "\nCERTIFICATIONS\nAWS Certified Solutions Architect\n");
    expect(r.certificates).toEqual([]);
    expect(r.warnings.join(" ")).toMatch(/credential ID/i);
  });

  it("handles empty input without throwing", () => {
    const r = parseResume("");
    expect(r.fullName).toBe("");
    expect(r.experience).toEqual([]);
    expect(r.warnings.length).toBeGreaterThan(0);
  });
});
