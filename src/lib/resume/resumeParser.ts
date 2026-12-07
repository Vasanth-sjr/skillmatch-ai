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
import { splitSections, headingFor } from "./sections";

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

/** "Jan 2024" / "2024" to a month abbreviation and year. */
function parseDateToken(token: string): { month: string; year: string } {
  const m = /([A-Za-z]{3,9})\.?\s*(\d{4})/.exec(token);
  if (m) {
    const idx = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    return { month: idx >= 0 ? m[1].slice(0, 3) : "", year: m[2] };
  }
  const y = /\b(19|20)\d{2}\b/.exec(token);
  return { month: "", year: y ? y[0] : "" };
}

const DATE_RANGE_RE = /((?:[A-Za-z]{3,9}\.?\s*)?(?:19|20)\d{2})\s*(?:–|—|-|to|until)\s*((?:[A-Za-z]{3,9}\.?\s*)?(?:19|20)\d{2}|present|current|now|ongoing)/i;

/**
 * A lone date, for engagements that don't span a range.
 *
 * Student resumes are full of these — a real one dated a BSNL internship
 * "Dec 2025 | 1 Week Internship", which the range pattern cannot match,
 * so the line was filed as description text and the role came out
 * undated.
 *
 * The guard is what keeps this from firing on prose: the date must sit at
 * one END of the line, and what remains after removing it must be short
 * enough to be a qualifier ("1 Week Internship", "Remote") rather than a
 * sentence that happens to mention a year.
 */
const SINGLE_DATE_RE = /(?:[A-Za-z]{3,9}\.?\s*)?(?:19|20)\d{2}/;
const MAX_QUALIFIER_LENGTH = 40;

function findSingleDate(line: string): { start: string; end: string; current: boolean } | null {
  const m = SINGLE_DATE_RE.exec(line);
  if (!m) return null;

  const atStart = m.index === 0;
  const atEnd = m.index + m[0].length === line.trim().length;
  if (!atStart && !atEnd) return null;

  const remainder = line.replace(SINGLE_DATE_RE, "").replace(/^[|•·,–—\s-]+|[|•·,–—\s-]+$/g, "");
  if (remainder.length > MAX_QUALIFIER_LENGTH) return null;

  // Start and end are the same point: a one-week internship in December
  // 2025 both began and ended then, and saying so is more useful than
  // leaving the dates blank.
  return { start: m[0], end: m[0], current: false };
}

function findDateRange(line: string): { start: string; end: string; current: boolean } | null {
  const m = DATE_RANGE_RE.exec(line);
  if (!m) return findSingleDate(line);
  const current = /present|current|now|ongoing/i.test(m[2]);
  return { start: m[1], end: current ? "" : m[2], current };
}

function stripDates(line: string): string {
  const stripped = DATE_RANGE_RE.test(line)
    ? line.replace(DATE_RANGE_RE, "")
    : findSingleDate(line) ? line.replace(SINGLE_DATE_RE, "") : line;
  return stripped.replace(/^[|•·,–—\s-]+/, "").replace(/[|•·,–—-]\s*$/, "").trim();
}

/**
 * Rejects fragments that are not entry titles.
 *
 * Without this, a scrambled extraction produced entries titled "n" and
 * "r", and every wrapped line of a summary paragraph became its own
 * project: 23 of them from a resume listing three.
 */
function looksLikeTitle(line: string): boolean {
  const t = line.trim();
  if (t.length < 3 || t.length > 90) return false;
  if (/^[a-z]/.test(t)) return false;              // sentence continuation
  if (/[,;:]$/.test(t)) return false;              // cut mid-clause
  if (endsWithConnective(t)) return false;
  // A long line closing on a full stop is prose, not a heading. Short
  // ones survive so "B.E." and similar abbreviations still read as titles.
  if (t.length > 30 && /\.$/.test(t)) return false;
  return true;
}

const CONNECTIVES = ["and", "or", "with", "the", "a", "an", "of", "for", "to", "in", "on", "is", "are", "that"];

function endsWithConnective(line: string): boolean {
  const last = line.trim().split(/\s+/).pop()?.toLowerCase() ?? "";
  return CONNECTIVES.includes(last);
}

/**
 * Rejoins lines a PDF broke mid-sentence.
 *
 * A degree wrapped across "B.E. Computer Science and" / "Engineering
 * (AI & ML)" arrived as two fragments, and the first was discarded for
 * ending in a conjunction. Joining them first keeps the whole title.
 */
function mergeWrappedLines(lines: string[]): string[] {
  const out: string[] = [];
  for (const line of lines) {
    if (out.length > 0 && endsWithConnective(out[out.length - 1])) {
      out[out.length - 1] = `${out[out.length - 1]} ${line}`.trim();
    } else {
      out.push(line);
    }
  }
  return out;
}

interface RawEntry { lines: string[]; dates: ReturnType<typeof findDateRange> }

/**
 * Splits a section body into entries.
 *
 * Resumes place dates in two incompatible positions and both must work:
 *
 *   Analyst — Acme      Jan 2025 - Jun 2025   date beside the title
 *   B.E. Computer Science                      title first, date below
 *   Sri Sairam Institute
 *   2024 - 2028
 *
 * So a line carrying BOTH a date and text opens a new entry, while a
 * line that is only a date closes whatever came before it. Treating
 * every date as an opener attached one role's bullet points to the next
 * role; treating every date as a closer did the reverse.
 */
function splitEntries(body: string): RawEntry[] {
  const lines = mergeWrappedLines(
    body.split(/\r?\n/).map(l => l.trim()).filter(Boolean),
  );

  const entries: RawEntry[] = [];
  let pending: string[] = [];

  const attachPending = () => {
    if (pending.length === 0) return;
    if (entries.length > 0) entries[entries.length - 1].lines.push(...pending);
    else entries.push({ lines: [...pending], dates: null });
    pending = [];
  };

  for (const line of lines) {
    const dates = findDateRange(line);
    if (!dates) { pending.push(line); continue; }

    const remainder = stripDates(line);
    // Leftover text only opens a new entry if it PRECEDES the date.
    //
    // A title comes before its dates ("Analyst — Acme   Jan 2025 - Jun
    // 2025"); text after them is a qualifier. A real resume dated an
    // internship "Dec 2025 | 1 Week Internship", and treating that
    // remainder as a title split one role into two, the second titled
    // "1 Week Internship". Shape alone can't separate the two cases —
    // "1 Week Internship" passes looksLikeTitle — but position can.
    const textPrecedesDate = remainder.length > 0
      && line.trim().indexOf(remainder) === 0;
    if (remainder.length >= 4 && textPrecedesDate) {
      // Title and date together: the pending lines described the entry above.
      attachPending();
      entries.push({ lines: [remainder], dates });
    } else {
      // Date alone: it dates the block that preceded it.
      if (pending.length > 0) {
        entries.push({ lines: [...pending], dates });
        pending = [];
      } else if (entries.length > 0) {
        entries[entries.length - 1].dates ??= dates;
      }
    }
  }

  attachPending();
  return entries;
}

/** Splits "Senior Engineer — Acme Corp" into its two halves. */
function splitTitleAndOrg(headline: string): { first: string; second: string } {
  const parts = headline.split(/\s+(?:–|—|-|@|\bat\b|\||,)\s+/i).map(p => p.trim()).filter(Boolean);
  return { first: parts[0] ?? headline.trim(), second: parts[1] ?? "" };
}

export function parseResume(text: string, columns = 1): ParsedResume {
  const warnings: string[] = [];
  const sections = splitSections(text ?? "");
  const header = sections.header ?? "";

  // ── Contact: anchored to patterns, so reliable ──────────────────────
  const email = EMAIL_RE.exec(text)?.[0] ?? "";
  const linkedinUrl = LINKEDIN_RE.exec(text)?.[0] ?? "";
  const githubUrl = GITHUB_RE.exec(text)?.[0] ?? "";

  // Finding the name.
  //
  // In a single-column resume it is the first line, above the contact
  // block. In a two-column one the header section is often EMPTY — the
  // left column opens with a heading before the right column's name is
  // reached — so falling back to a search anchored on the contact
  // details is what makes multi-column resumes work at all.
  const allLines = (text ?? "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const headerLines = header.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  const nameShaped = (l: string) =>
    Boolean(l) &&
    !EMAIL_RE.test(l) && !URL_RE.test(l) &&
    !/\d/.test(l) &&
    l.split(/\s+/).length <= 5 &&
    l.length <= 40 &&
    !headingFor(l);

  let nameLine = headerLines.find(nameShaped);

  // The email address usually spells the name out, and that beats every
  // positional guess. Position alone cannot separate a name from the job
  // title directly beneath it: on a real two-column resume, searching
  // outward from the contact block returned "Software Developer", and
  // taking the topmost candidate in a wider window returned "Hindi",
  // because the languages list sits above the name. Matching
  // "sjrvasanth@gmail.com" against the page picks "SJR VASANTH" with no
  // layout reasoning at all.
  const emailLocal = email.split("@")[0].replace(/[^a-z]/gi, "").toLowerCase();
  if (emailLocal.length >= 4) {
    nameLine = allLines.find(l => {
      if (!nameShaped(l)) return false;
      const squashed = l.replace(/[^a-z]/gi, "").toLowerCase();
      return squashed.length >= 4
        && (emailLocal.includes(squashed) || squashed.includes(emailLocal));
    }) ?? nameLine;
  }

  if (!nameLine) {
    // No usable email, so fall back to position: a name sits beside its
    // own contact details.
    const anchor = allLines.findIndex(l => EMAIL_RE.test(l) || LINKEDIN_RE.test(l));
    if (anchor >= 0) {
      for (let offset = 1; offset <= 5 && !nameLine; offset++) {
        nameLine = [allLines[anchor - offset], allLines[anchor + offset]].find(nameShaped);
      }
    }
  }

  const fullName = nameLine ?? "";
  if (!fullName) warnings.push("Couldn't identify your name — add it manually.");

  // The line under the name is usually a professional title.
  const source = headerLines.includes(nameLine ?? "") ? headerLines : allLines;
  const nameIdx = nameLine ? source.indexOf(nameLine) : -1;
  const headlineCandidate = nameIdx >= 0 ? source[nameIdx + 1] ?? "" : "";
  const headline = (nameShaped(headlineCandidate) || (headlineCandidate.length < 60 && !EMAIL_RE.test(headlineCandidate) && !URL_RE.test(headlineCandidate)))
    ? headlineCandidate : "";

  // ── Skills: the fixed vocabulary makes this dependable ──────────────
  const skills = extractVocabTerms(sections.skills || text);
  if (skills.length === 0) warnings.push("No recognised skills found — add them by hand.");

  // ── Experience ──────────────────────────────────────────────────────
  const experience: ParsedExperience[] = splitEntries(sections.experience ?? "").map(e => {
    const titleLine = e.lines.find(looksLikeTitle) ?? "";
    const { first, second } = splitTitleAndOrg(titleLine);
    const rest = e.lines.filter(l => l !== titleLine);
    const start = parseDateToken(e.dates?.start ?? "");
    const end = parseDateToken(e.dates?.end ?? "");

    return {
      title: first,
      company: second || (rest.find(looksLikeTitle) ?? ""),
      startMonth: start.month, startYear: start.year,
      endMonth: end.month, endYear: end.year,
      current: e.dates?.current ?? false,
      description: rest.filter(l => !looksLikeTitle(l)).join(" ").trim(),
    };
  }).filter(e => looksLikeTitle(e.title));

  if ((sections.experience ?? "").trim() && experience.length === 0) {
    warnings.push("Found an experience section but couldn't split it into roles — add them by hand.");
  }

  // ── Education ───────────────────────────────────────────────────────
  const education: ParsedEducation[] = splitEntries(sections.education ?? "").map(e => {
    const titles = e.lines.filter(looksLikeTitle);
    let degree = titles[0] ?? "";
    let institution = titles[1] ?? "";
    // One line carrying both, e.g. "B.E. Computer Science — Sri Sai Ram".
    if (!institution && degree) {
      const split = splitTitleAndOrg(degree);
      degree = split.first;
      institution = split.second;
    }
    return {
      degree,
      fieldOfStudy: "",
      institution,
      startYear: parseDateToken(e.dates?.start ?? "").year,
      endYear: parseDateToken(e.dates?.end ?? "").year,
    };
  }).filter(e => e.degree);

  // ── Projects ────────────────────────────────────────────────────────
  // Projects are usually undated, so there is no date to split on. A
  // short, heading-shaped line opens a project; everything after it is
  // description until the next such line.
  const projects: ParsedProject[] = [];
  for (const raw of (sections.projects ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    const url = URL_RE.exec(line)?.[0] ?? "";
    const cleaned = stripDates(line.replace(URL_RE, "")).replace(/^[•\-*–—]\s*/, "").trim();
    if (!cleaned) continue;

    const isHeading = looksLikeTitle(cleaned) && cleaned.length <= 60 && !/\.$/.test(cleaned);

    if (isHeading) {
      projects.push({ title: cleaned, description: "", url });
    } else if (projects.length > 0) {
      const last = projects[projects.length - 1];
      last.description = `${last.description} ${cleaned}`.trim();
      if (url && !last.url) last.url = url;
    }
  }

  if ((sections.projects ?? "").trim() && projects.length === 0) {
    warnings.push("Found a projects section but couldn't read individual projects.");
  }

  // Certificates are deliberately not auto-imported: one without its
  // credential ID cannot be verified, and unverifiable entries would
  // dilute exactly the signal this platform exists to provide.
  if ((sections.certs ?? "").trim()) {
    warnings.push("Your resume lists certifications — add them under Certifications with their credential IDs so they can be verified.");
  }

  if (columns > 1) {
    warnings.push("Your resume uses two columns. We read them in order, but check the dates and titles — multi-column layouts are the hardest to get right.");
  }

  if (!sections.experience && !sections.education && !sections.skills) {
    warnings.push("Couldn't find the usual section headings, so very little could be read. If your resume uses two columns the text may be out of order — add your details by hand.");
  }

  return {
    fullName, headline, location: "", email, linkedinUrl, githubUrl,
    skills, experience, education, projects,
    certificates: [],
    warnings,
  };
}
