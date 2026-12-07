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

  // ── Regressions from a real two-column student resume ───────────────
  //
  // Each of these shipped wrong against an actual uploaded PDF. They are
  // kept as text fixtures so the behaviour is pinned without needing the
  // PDF itself.

  const TWO_COLUMN = [
    "Skills",
    "Python",
    "Streamlit",
    "Language",
    "Tamil",
    "Hindi",
    "SJR VASANTH",
    "Software Developer",
    "+91 7305658660 https://www.linkedin.com/in/sjr-vasanth-ai-ml/",
    "sjrvasanth@gmail.com Chennai, India",
    "Experience",
    "Data Networking Intern",
    "Bharat Sanchar Nigam Limited (BSNL)",
    "Dec 2025 | 1 Week Internship",
    "Gained practical exposure to data networking concepts.",
  ].join("\n");

  it("finds the name from the email, not from its position", () => {
    // Position cannot tell a name from the job title under it, nor from
    // a languages list above it: searching outward from the contact
    // block returned "Software Developer" and taking the topmost
    // candidate in a wider window returned "Hindi". The email spells the
    // name out, which settles it.
    const r = parseResume(TWO_COLUMN, 2);
    expect(r.fullName).toBe("SJR VASANTH");
    expect(r.headline).toBe("Software Developer");
  });

  it("dates an entry that carries a single date, not a range", () => {
    // A one-week internship has no date range. The range pattern missed
    // it entirely, so the role came out undated.
    const r = parseResume(TWO_COLUMN, 2);
    expect(r.experience).toHaveLength(1);
    expect(r.experience[0].title).toBe("Data Networking Intern");
    expect(r.experience[0].startYear).toBe("2025");
  });

  it("treats text after a date as a qualifier, not a new entry", () => {
    // "Dec 2025 | 1 Week Internship" split one role into two, the second
    // titled "1 Week Internship". A title precedes its date; text after
    // it qualifies the entry the date already dates.
    const r = parseResume(TWO_COLUMN, 2);
    expect(r.experience.map(e => e.title)).not.toContain("1 Week Internship");
  });

  it("still opens a new entry when the title precedes the date", () => {
    // The guard above must not break the common layout it was added
    // alongside: two roles, each dated on its own title line.
    const r = parseResume([
      "Jane Roe",
      "jane@roe.dev",
      "EXPERIENCE",
      "Analyst - Acme Corp  Jan 2023 - Jun 2024",
      "Did the analysis.",
      "Intern - Beta Ltd  Jul 2022 - Dec 2022",
      "Did the interning.",
    ].join("\n"));
    expect(r.experience.map(e => e.title)).toEqual(["Analyst", "Intern"]);
    expect(r.experience[0].startYear).toBe("2023");
    expect(r.experience[1].endYear).toBe("2022");
  });

  it("does not read a year out of ordinary prose as a date", () => {
    // The single-date fallback is only safe because it requires the date
    // at one end of a short line. A sentence mentioning a year must not
    // become an entry boundary.
    const r = parseResume([
      "Jane Roe",
      "jane@roe.dev",
      "EXPERIENCE",
      "Analyst - Acme Corp  Jan 2023 - Jun 2024",
      "Rebuilt the pipeline that had been running untouched since 2019 across the firm.",
    ].join("\n"));
    expect(r.experience).toHaveLength(1);
    expect(r.experience[0].description).toMatch(/Rebuilt the pipeline/);
  });

  it("recognises tools students actually list", () => {
    const r = parseResume("Jane Roe\njane@roe.dev\n\nSKILLS\nStreamlit, VS Code, Responsive Web Design\n");
    expect(r.skills).toContain("streamlit");
    expect(r.skills).toContain("vs code");
    expect(r.skills).toContain("responsive web design");
  });

  it("does not count self-asserted soft skills as skills", () => {
    // A vocabulary hit feeds AMSCE as technical evidence, and these words
    // appear in ordinary prose — a networking internship description
    // mentions "communication systems". Crediting that is a false
    // positive, and the claim is not evidence in any case.
    const r = parseResume("Jane Roe\njane@roe.dev\n\nEXPERIENCE\nIntern - Acme  Jan 2024 - Feb 2024\nWorked on communication systems and teamwork.\n");
    expect(r.skills).not.toContain("communication");
    expect(r.skills).not.toContain("teamwork");
  });
});
