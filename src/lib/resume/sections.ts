// Section header patterns for resume text.
//
// Extracted from ATSChecker so the resume importer and the ATS analysis
// agree on what counts as an "Experience" heading. Two copies would
// drift, and a parser that disagreed with the scorer about where a
// section starts would quietly import the wrong text.

export const SECTION_PATTERNS: Record<string, RegExp> = {
  experience:   /\b(experience|work history|employment|professional|career history|internship)\b/i,
  education:    /\b(education|academic|qualification|degree|university|college|school)\b/i,
  skills:       /\b(skills|technologies|tech stack|technical skills|tools|competencies)\b/i,
  summary:      /\b(summary|objective|profile|about|overview|introduction)\b/i,
  projects:     /\b(projects|portfolio|personal projects|academic projects)\b/i,
  certs:        /\b(certifications?|certificates?|courses?|training|credentials?)\b/i,
  // "Achievments" and "Acheivements" are both common enough in real
  // resumes that missing them pushes the whole section into whatever
  // came before it.
  achievements: /\b(achiev(e)?ments?|acheiv(e)?ments?|awards?|honors?|accomplishments?|recognition)\b/i,
};

export type SectionKey = keyof typeof SECTION_PATTERNS;

/**
 * A line is treated as a heading when it is short, carries a section
 * keyword in a heading-like position, and is not a sentence.
 *
 * The positional rule matters more than it looks. "Telecom Training
 * Centre, Chennai" — part of an employer's name — matched the
 * certifications keyword and was promoted to a heading, which cut the
 * experience section off halfway through the entry and left the role
 * with no description. A genuine heading either starts or ends with its
 * keyword ("Projects", "Technical Skills", "Work Experience"); a keyword
 * buried mid-phrase belongs to a sentence.
 */
export function headingFor(line: string): SectionKey | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 40) return null;
  if (/[.!?,;]$/.test(trimmed)) return null;
  // Headings do not contain commas; addresses and org names do.
  if (trimmed.includes(",")) return null;

  const words = trimmed.split(/\s+/);
  if (words.length > 3) return null;

  const first = words[0].toLowerCase().replace(/[^a-z]/g, "");
  const last = words[words.length - 1].toLowerCase().replace(/[^a-z]/g, "");

  for (const [key, pattern] of Object.entries(SECTION_PATTERNS)) {
    if (!pattern.test(trimmed)) continue;
    // The keyword must anchor the line, not sit inside a longer phrase.
    if (words.length === 1 || pattern.test(first) || pattern.test(last)) {
      return key as SectionKey;
    }
  }
  return null;
}

/**
 * Splits resume text into named sections.
 *
 * Text appearing before the first recognised heading is returned under
 * "header". In a single-column resume that is where the name and
 * contact details sit; in a two-column one it is often empty, because
 * the left column opens with a heading before the right column's header
 * block is reached.
 */
export function splitSections(text: string): Record<string, string> {
  const lines = (text ?? "").split(/\r?\n/);
  const sections: Record<string, string[]> = { header: [] };
  let current = "header";

  for (const line of lines) {
    const heading = headingFor(line);
    if (heading) {
      current = heading;
      sections[current] ??= [];
      continue;
    }
    (sections[current] ??= []).push(line);
  }

  const out: Record<string, string> = {};
  for (const [key, body] of Object.entries(sections)) {
    out[key] = body.join("\n").trim();
  }
  return out;
}
