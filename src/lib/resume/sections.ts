// Section header patterns for resume text.
//
// Extracted from ATSChecker so the resume importer and the ATS analysis
// agree on what counts as an "Experience" heading. Two copies would
// drift, and a parser that disagrees with the scorer about where a
// section starts would quietly import the wrong text.

export const SECTION_PATTERNS: Record<string, RegExp> = {
  experience:   /\b(experience|work history|employment|professional|career history|internship)\b/i,
  education:    /\b(education|academic|qualification|degree|university|college|school)\b/i,
  skills:       /\b(skills|technologies|tech stack|technical skills|tools|competencies)\b/i,
  summary:      /\b(summary|objective|profile|about|overview|introduction)\b/i,
  projects:     /\b(projects|portfolio|personal projects|academic projects)\b/i,
  certs:        /\b(certifications?|certificates?|courses?|training|credentials?)\b/i,
  achievements: /\b(achievements?|awards?|honors?|accomplishments?|recognition)\b/i,
};

export type SectionKey = keyof typeof SECTION_PATTERNS;

/**
 * A line is treated as a heading when it is short, carries a section
 * keyword, and is not a sentence.
 *
 * Length is the discriminator that matters: "EXPERIENCE" is a heading,
 * while "I have four years of experience building APIs" is prose that
 * happens to contain the same word. Without the length bound, that
 * sentence would start a section mid-paragraph and swallow everything
 * after it.
 */
export function headingFor(line: string): SectionKey | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 40) return null;
  // Headings rarely end in sentence punctuation.
  if (/[.!?,;]$/.test(trimmed)) return null;

  const words = trimmed.split(/\s+/).length;
  if (words > 4) return null;

  for (const [key, pattern] of Object.entries(SECTION_PATTERNS)) {
    if (pattern.test(trimmed)) return key as SectionKey;
  }
  return null;
}

/**
 * Splits resume text into named sections.
 *
 * Text appearing before the first recognised heading is returned under
 * "header" — that is where a name and contact details normally sit.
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
