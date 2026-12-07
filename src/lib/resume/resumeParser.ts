// Turns an uploaded resume into profile data.
//
// ── WHY THIS EXISTS ───────────────────────────────────────────────────
//
// The ATS Checker already read uploaded resumes — and threw the content
// away, keeping only a score. A student with a polished CV therefore had
// to retype all of it to populate their profile, and until they did,
// AMSCE's Resume Context Analyzer saw nothing: the heaviest evidence
// module scored zero for someone whose entire history was sitting in a
// PDF we had already parsed.
//
// ── HOW RELIABLE THIS IS ──────────────────────────────────────────────
//
// Varying by field, and the UI must say so rather than present
// everything with equal confidence:
//
//   contact, skills   reliable — anchored to regex and a fixed vocabulary
//   section bodies    usually right — depends on conventional headings
//   dated entries     best-effort — layouts vary enormously
//
// Two-column resumes are the known failure: PDF extraction interleaves
// the columns, so lines arrive shuffled and entry parsing produces
// nonsense. That cannot be fixed at this layer, which is why every
// import is reviewed before it is applied and nothing overwrites an
// existing field.

import { extractVocabTerms } from "@/lib/skillVocabulary";
import { splitSections } from "./sections";

export interface ParsedExperience {
  title: string;
  company: string;
  startMonth: string;
  startYear: string;
  endMonth: string;
  endYear: string;
  current: boolean;
  description: string;
}

export interface ParsedEducation {
  degree: string;
  fieldOfStudy: string;
  institution: string;
  startYear: string;
  endYear: string;
}

export interface ParsedProject {
  title: string;
  description: string;
  url: string;
}

export interface ParsedResume {
  fullName: string;
  headline: string;
  location: string;
  email: string;
  linkedinUrl: string;
  githubUrl: string;
  skills: string[];
  experience: ParsedExperience[];
  education: ParsedEducation[];
  projects: ParsedProject[];
  certificates: { name: string; issuer: string; credentialId: string; credentialUrl: string; issueDate: string }[];
  /** Fields the parser is unsure about, surfaced in the review step. */
  warnings: string[];
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const LINKEDIN_RE = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/[^\s,)]+/i;
const GITHUB_RE = /(?:https?:\/\/)?(?:www\.)?github\.com\/[^\s,)]+/i;
const URL_RE = /(?:https?:\/\/)[^\s,)]+/i;

/** "Jan 2024" / "2024" → month abbreviation + year. */
function parseDateToken(token: string): { month: string; year: string } {
  const m = /([A-Za-z]{3,9})\.?\s*(\d{4})/.exec(token);
  if (m) {
    const idx = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    return { month: idx >= 0 ? m[1].slice(0, 3) : "", year: m[2] };
  }
  const y = /\b(19|20)\d{2}\b/.exec(token);
  return { month: "", year: y ? y[0] : "" };
}

/**
 * Finds a date range on a line: "Jan 2023 – Present", "2021-2024".
 * Used to detect where one entry ends and the next begins, since a date
 * range is the most consistent marker across resume layouts.
 */
function findDateRange(line: string): { start: string; end: string; current: boolean } | null {
  const rangeRe = /((?:[A-Za-z]{3,9}\.?\s*)?(?:19|20)\d{2})\s*(?:–|—|-|to|until)\s*((?:[A-Za-z]{3,9}\.?\s*)?(?:19|20)\d{2}|present|current|now|ongoing)/i;
  const m = rangeRe.exec(line);
  if (!m) return null;

  const endRaw = m[2];
  const current = /present|current|now|ongoing/i.test(endRaw);
  return { start: m[1], end: current ? "" : endRaw, current };
}

function stripDates(line: string): string {
  return line
    .replace(/((?:[A-Za-z]{3,9}\.?\s*)?(?:19|20)\d{2})\s*(?:–|—|-|to|until)\s*((?:[A-Za-z]{3,9}\.?\s*)?(?:19|20)\d{2}|present|current|now|ongoing)/i, "")
    .replace(/[|•·,–—-]\s*$/, "")
    .trim();
}

/**
 * Splits a section body into entries, one per date range.
 *
 * Resumes almost always date each role or degree, and a date line is far
 * more consistent than bullet styling or indentation, which PDF
 * extraction flattens anyway.
 */
function splitEntries(body: string): { headline: string; dates: ReturnType<typeof findDateRange>; lines: string[] }[] {
  const lines = body.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const entries: { headline: string; dates: ReturnType<typeof findDateRange>; lines: string[] }[] = [];

  for (const line of lines) {
    const dates = findDateRange(line);
    if (dates) {
      entries.push({ headline: stripDates(line), dates, lines: [] });
    } else if (entries.length > 0) {
      entries[entries.length - 1].lines.push(line);
    }
  }
  return entries;
}

/** Splits "Senior Engineer — Acme Corp" into its two halves. */
function splitTitleAndOrg(headline: string): { first: string; second: string } {
  const parts = headline.split(/\s+(?:–|—|-|@|\bat\b|\||,)\s+/i).map(p => p.trim()).filter(Boolean);
  return { first: parts[0] ?? headline.trim(), second: parts[1] ?? "" };
}

export function parseResume(text: string): ParsedResume {
  const warnings: string[] = [];
  const sections = splitSections(text ?? "");
  const header = sections.header ?? "";

  // ── Contact: anchored to patterns, so reliable ──────────────────────
  const email = EMAIL_RE.exec(text)?.[0] ?? "";
  const linkedinUrl = LINKEDIN_RE.exec(text)?.[0] ?? "";
  const githubUrl = GITHUB_RE.exec(text)?.[0] ?? "";

  // The name is normally the first non-empty line, above the contact
  // block. Lines carrying an email or a URL are skipped.
  const headerLines = header.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const nameLine = headerLines.find(l =>
    !EMAIL_RE.test(l) && !URL_RE.test(l) && !/\d{5,}/.test(l) && l.split(/\s+/).length <= 5);
  const fullName = nameLine ?? "";
  if (!fullName) warnings.push("Couldn't identify your name — add it manually.");

  // The line after the name is usually a title, when it isn't contact detail.
  const nameIdx = nameLine ? headerLines.indexOf(nameLine) : -1;
  const headlineCandidate = nameIdx >= 0 ? headerLines[nameIdx + 1] ?? "" : "";
  const headline = (!EMAIL_RE.test(headlineCandidate) && !URL_RE.test(headlineCandidate) && headlineCandidate.length < 80)
    ? headlineCandidate : "";

  // ── Skills: the fixed vocabulary makes this dependable ──────────────
  const skillSource = sections.skills || text;
  const skills = extractVocabTerms(skillSource);
  if (skills.length === 0) warnings.push("No recognised skills found — add them by hand.");

  // ── Experience ──────────────────────────────────────────────────────
  const experience: ParsedExperience[] = splitEntries(sections.experience ?? "").map(e => {
    const { first, second } = splitTitleAndOrg(e.headline);
    const start = parseDateToken(e.dates?.start ?? "");
    const end = parseDateToken(e.dates?.end ?? "");
    return {
      title: first,
      company: second,
      startMonth: start.month, startYear: start.year,
      endMonth: end.month, endYear: end.year,
      current: e.dates?.current ?? false,
      description: e.lines.join(" ").trim(),
    };
  }).filter(e => e.title);

  if ((sections.experience ?? "").trim() && experience.length === 0) {
    warnings.push("Found an experience section but couldn't split it into roles — check it after importing.");
  }

  // ── Education ───────────────────────────────────────────────────────
  const education: ParsedEducation[] = splitEntries(sections.education ?? "").map(e => {
    const { first, second } = splitTitleAndOrg(e.headline);
    return {
      degree: first,
      fieldOfStudy: "",
      institution: second || e.lines[0] || "",
      startYear: parseDateToken(e.dates?.start ?? "").year,
      endYear: parseDateToken(e.dates?.end ?? "").year,
    };
  }).filter(e => e.degree || e.institution);

  // ── Projects ────────────────────────────────────────────────────────
  // Projects are frequently undated, so entry splitting by date fails.
  // Each non-empty line is treated as a project title with the following
  // lines as its description.
  const projects: ParsedProject[] = [];
  const projectLines = (sections.projects ?? "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  for (const line of projectLines) {
    const url = URL_RE.exec(line)?.[0] ?? "";
    const title = stripDates(line.replace(URL_RE, "")).replace(/^[•\-*]\s*/, "").trim();
    if (!title) continue;

    if (title.length <= 60 && !/[.]$/.test(title)) {
      projects.push({ title, description: "", url });
    } else if (projects.length > 0) {
      projects[projects.length - 1].description =
        `${projects[projects.length - 1].description} ${title}`.trim();
    }
  }

  if ((sections.projects ?? "").trim() && projects.length === 0) {
    warnings.push("Found a projects section but couldn't read individual projects.");
  }

  // Certificates are deliberately not auto-imported: a certificate
  // without its credential ID cannot be verified, and creating
  // unverifiable entries would dilute exactly the signal the platform
  // exists to provide. The certs section is surfaced as a prompt instead.
  if ((sections.certs ?? "").trim()) {
    warnings.push("Your resume lists certifications — add them under Certifications with their credential IDs so they can be verified.");
  }

  const location = "";

  if (!sections.experience && !sections.education && !sections.skills) {
    warnings.push("Couldn't find standard sections. If your resume uses two columns, the text may have been read out of order — check everything before importing.");
  }

  return {
    fullName, headline, location, email, linkedinUrl, githubUrl,
    skills, experience, education, projects,
    certificates: [],
    warnings,
  };
}
