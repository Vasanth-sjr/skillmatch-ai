import { useState, useRef, ReactNode } from "react";
import { Link } from "react-router-dom";
import { StudentLayout } from "@/components/dashboard/StudentLayout";
import { useAuth } from "@/components/AuthProvider";
import { VOCAB, SYNONYMS, canonical } from "@/lib/skillVocabulary";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PageHeader, Card, Inset, Tag, ProgressBar } from "@/components/ds/Primitives";
import { EmptyState } from "@/components/ds/States";
import {
  ClipboardCheck, AlertCircle, Upload, FileText,
  Loader2, Scan, RefreshCw, Check, Plus,
} from "lucide-react";

// ─── PDF.js (lazy-imported inside async function to avoid SSR issues) ─────────
// Worker configured at call time to ensure Vite handles it correctly.

async function extractTextFromPDF(file: File): Promise<string> {
  const pdfjsLib = await import("pdfjs-dist");
  // Use ?url to let Vite bundle the worker correctly
  const { default: workerUrl } = await import(
    /* @vite-ignore */ "pdfjs-dist/build/pdf.worker.min.mjs?url"
  );
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  let fullText = "";
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const pageText = (content.items as Array<{ str?: string; hasEOL?: boolean }>)
      .map(item => (item.hasEOL ? (item.str || "") + "\n" : (item.str || "") + " "))
      .join("");
    fullText += pageText + "\n";
  }
  return fullText;
}

// ─── ATS Analysis engine ──────────────────────────────────────────────────────
// Tech vocabulary, synonym mapping, and canonicalization now live in
// src/lib/skillVocabulary.ts, shared with AMSCE's Interview Analyzer.
// NOT keyword matching — structural + linguistic + semantic scoring.

const ACTION_VERBS = [
  "built","designed","developed","implemented","created","architected","engineered",
  "led","managed","coordinated","mentored","supervised","directed","owned",
  "optimized","improved","reduced","increased","enhanced","accelerated","boosted",
  "automated","deployed","integrated","migrated","refactored","scaled","containerized",
  "analyzed","researched","evaluated","assessed","diagnosed","identified",
  "collaborated","partnered","contributed","delivered","launched","shipped",
  "fixed","debugged","resolved","troubleshot","maintained","monitored",
  "tested","validated","documented","presented","trained","onboarded",
  "designed","prototyped","wireframed","published","open-sourced",
];

const SECTION_PATTERNS: Record<string, RegExp> = {
  experience: /\b(experience|work history|employment|professional|career history|internship)\b/i,
  education:  /\b(education|academic|qualification|degree|university|college|school)\b/i,
  skills:     /\b(skills|technologies|tech stack|technical skills|tools|competencies)\b/i,
  summary:    /\b(summary|objective|profile|about|overview|introduction)\b/i,
  projects:   /\b(projects|portfolio|personal projects|academic projects)\b/i,
  certs:      /\b(certifications?|certificates?|courses?|training|credentials?)\b/i,
  achievements:/\b(achievements?|awards?|honors?|accomplishments?|recognition)\b/i,
};

const QUANT_PATTERNS: RegExp[] = [
  /\d+(\.\d+)?%/g,
  /\$[\d,k.]+/gi,
  /\d[\d,]*\+?\s*(users?|customers?|clients?|members?|people)/gi,
  /\d[\d,]*\+?\s*(projects?|apps?|applications?|features?|services?)/gi,
  /\b(reduced|improved|increased|decreased|optimized|grew|saved)[\w\s,]+\d+/gi,
  /\b(#\d+|first|second|third|top\s\d+|1st|2nd|3rd|rank\s\d+)\b/gi,
  /\d+[x×]\s*(faster|improvement|reduction|increase)/gi,
];

interface CategoryItem { label: string; passed: boolean; detail: string }
interface Category     { name: string; score: number; max: number; items: CategoryItem[] }

export interface ATSReport {
  overall: number;
  grade: "A" | "B" | "C" | "D" | "F";
  categories: Category[];
  foundSkills: string[];
  experienceSkills: string[];
  actionVerbs: string[];
  wordCount: number;
  issues: string[];
  recommendations: string[];
}

function analyzeResumeText(text: string): ATSReport {
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);

  // ── Section detection ──────────────────────────────────────────────────────
  const foundSections: Record<string, boolean> = {};
  let experienceText = "";
  let currentSection = "";
  for (const line of lines) {
    if (line.length < 50) {
      for (const [sec, pat] of Object.entries(SECTION_PATTERNS)) {
        if (pat.test(line)) {
          foundSections[sec] = true;
          currentSection = sec;
          break;
        }
      }
    }
    if (currentSection === "experience") experienceText += " " + line;
  }

  // ── Contact detection ──────────────────────────────────────────────────────
  const hasEmail    = /[\w.+\-]+@[\w\-]+\.\w{2,}/i.test(text);
  const hasPhone    = /(\+91[\s\-]?)?\b[6-9]\d{9}\b|\b\d{3}[\s\-]\d{3}[\s\-]\d{4}\b/.test(text);
  const hasLinkedIn = /linkedin\.com\//i.test(text);
  const hasGitHub   = /github\.com\//i.test(text);

  // ── Action verbs ───────────────────────────────────────────────────────────
  const foundVerbs = ACTION_VERBS.filter(v =>
    new RegExp(`\\b${v}(?:ed|ing|s|d)?\\b`, "i").test(text),
  );

  // ── Quantification ─────────────────────────────────────────────────────────
  let quantCount = 0;
  for (const pat of QUANT_PATTERNS) {
    const matches = text.match(new RegExp(pat.source, "gi"));
    if (matches) quantCount += matches.length;
  }

  // ── Skill extraction ───────────────────────────────────────────────────────
  const lowerText = " " + text.toLowerCase().replace(/[^a-z0-9+#.\s]/g, " ") + " ";
  const lowerExp  = " " + experienceText.toLowerCase().replace(/[^a-z0-9+#.\s]/g, " ") + " ";

  const foundSkills: string[] = [];
  const experienceSkills: string[] = [];

  for (const term of VOCAB) {
    const esc = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re  = new RegExp(`(?<=[^a-z0-9+#]|^)${esc}(?=[^a-z0-9+#]|$)`);
    if (re.test(lowerText)) {
      foundSkills.push(term);
      if (re.test(lowerExp)) experienceSkills.push(term);
    }
  }

  // ── Word count ─────────────────────────────────────────────────────────────
  const wordCount = text.split(/\s+/).filter(Boolean).length;

  // ── Scoring ────────────────────────────────────────────────────────────────

  // Structure (25 pts)
  const structItems: CategoryItem[] = [
    { label: "Experience / Work section",  passed: !!foundSections.experience, detail: "8 pts" },
    { label: "Education section",          passed: !!foundSections.education,  detail: "6 pts" },
    { label: "Skills / Technologies section", passed: !!foundSections.skills,  detail: "6 pts" },
    { label: "Summary / Objective section",   passed: !!foundSections.summary, detail: "5 pts" },
  ];
  const structScore = [8, 6, 6, 5].reduce((sum, pts, i) => sum + (structItems[i].passed ? pts : 0), 0);

  // Impact language (25 pts)
  const verbScore  = Math.min(12, foundVerbs.length * 2);
  const quantScore = Math.min(13, quantCount >= 3 ? 13 : quantCount * 5);
  const impactItems: CategoryItem[] = [
    { label: `Action verbs — ${foundVerbs.length} detected`, passed: foundVerbs.length >= 5, detail: `${verbScore}/12 pts` },
    { label: `Quantified achievements — ${quantCount} found`, passed: quantCount >= 2, detail: `${quantScore}/13 pts` },
  ];
  const impactScore = verbScore + quantScore;

  // Skills (30 pts)
  const rawSkillPts = Math.min(20, foundSkills.length);
  const expSkillPts = Math.min(10, experienceSkills.length * 2);
  const skillItems: CategoryItem[] = [
    { label: `${foundSkills.length} tech skills / tools identified`, passed: foundSkills.length >= 10, detail: `${rawSkillPts}/20 pts` },
    { label: `${experienceSkills.length} skills used in experience context`, passed: experienceSkills.length >= 3, detail: `${expSkillPts}/10 pts` },
  ];
  const skillScore = rawSkillPts + expSkillPts;

  // Contact (20 pts)
  const contactItems: CategoryItem[] = [
    { label: "Email address",          passed: hasEmail,    detail: "5 pts" },
    { label: "Phone number",           passed: hasPhone,    detail: "5 pts" },
    { label: "LinkedIn profile URL",   passed: hasLinkedIn, detail: "5 pts" },
    { label: "GitHub / Portfolio URL", passed: hasGitHub,   detail: "5 pts" },
  ];
  const contactScore = [hasEmail, hasPhone, hasLinkedIn, hasGitHub].filter(Boolean).length * 5;

  const overall = structScore + impactScore + skillScore + contactScore;
  const grade =
    overall >= 85 ? "A" : overall >= 70 ? "B" : overall >= 55 ? "C" : overall >= 40 ? "D" : "F";

  // ── Feedback ───────────────────────────────────────────────────────────────
  const issues: string[] = [];
  const recommendations: string[] = [];

  if (!foundSections.experience) issues.push('Missing "Experience" section heading — ATS parsers look for this keyword');
  if (!foundSections.education)  issues.push('Missing "Education" section heading');
  if (!foundSections.skills)     issues.push('Missing "Skills" or "Technologies" section heading');
  if (!hasEmail)                 issues.push("No email address detected — essential for ATS contact parsing");
  if (foundVerbs.length < 4)     issues.push(`Only ${foundVerbs.length} action verbs found. ATS favors verbs like: built, developed, optimized, deployed`);
  if (quantCount < 2)            issues.push('No quantified achievements. Add metrics: "Reduced load time by 40%", "Served 1000+ users"');
  if (wordCount < 200)           issues.push("Resume seems too short — typical ATS expects 300–1200 words");
  if (!foundSections.summary)    recommendations.push('Add a 2–3 line "Summary" or "Objective" at the top for quick scanning');
  if (!foundSections.projects)   recommendations.push('Add a "Projects" section to demonstrate hands-on work');
  if (!hasLinkedIn)              recommendations.push("Add your LinkedIn profile URL");
  if (!hasGitHub)                recommendations.push("Add your GitHub URL to link your code portfolio");
  if (experienceSkills.length < 3) recommendations.push("Mention specific technologies within your experience descriptions, not only in a skills list");
  if (foundSkills.length < 8)    recommendations.push("Add more specific tech tools/skills to pass automated keyword screening");
  if (wordCount > 1500)          recommendations.push("Resume might be over 2 pages — ATS often prefers 1–2 pages (350–900 words)");

  return {
    overall, grade,
    categories: [
      { name: "Resume Structure",  score: structScore,  max: 25, items: structItems  },
      { name: "Impact Language",   score: impactScore,  max: 25, items: impactItems  },
      { name: "Skills & Keywords", score: skillScore,   max: 30, items: skillItems   },
      { name: "Contact & Links",   score: contactScore, max: 20, items: contactItems },
    ],
    foundSkills, experienceSkills, actionVerbs: foundVerbs,
    wordCount, issues, recommendations,
  };
}

// ─── JD matching (existing feature — unchanged logic) ─────────────────────────

function extractTechKeywords(jdText: string): string[] {
  const jdLower = " " + jdText.toLowerCase().replace(/[^a-z0-9+#.\s/-]/g, " ") + " ";
  const found = new Set<string>();
  for (const term of VOCAB) {
    const esc = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re  = new RegExp(`(?<=[^a-z0-9+#]|^)${esc}(?=[^a-z0-9+#]|$)`);
    if (re.test(jdLower)) found.add(term);
  }
  for (const phrase of Object.keys(SYNONYMS)) {
    if (phrase.includes(" ") && jdLower.includes(phrase)) found.add(phrase);
  }
  return Array.from(found).sort();
}

function isMatch(jdTerm: string, userSkills: string[]): boolean {
  const jdC = canonical(jdTerm);
  return userSkills.some(s => {
    const sc = canonical(s);
    return jdC === sc || jdC.includes(sc) || sc.includes(jdC);
  });
}

// ─── UI sub-components ────────────────────────────────────────────────────────

// One ladder, not two.
//
// The page used to compute a word for the score ("Excellent", "Average")
// from its own set of thresholds, sitting right next to the letter grade
// the engine computes from a different set. Two ladders for one number
// drift the moment either is edited, so the word is now derived from the
// engine's grade and the engine owns the cut-offs.
const GRADE_LABEL: Record<ATSReport["grade"], string> = {
  A: "Excellent",
  B: "Strong",
  C: "Average",
  D: "Weak",
  F: "Poor",
};

function ScoreReadout({ score, grade }: { score: number; grade: ATSReport["grade"] }) {
  return (
    <div className="flex flex-col items-center gap-md text-center">
      <p className="font-mono tabular-nums text-ink leading-none">
        <span className="text-[44px] sm:text-[56px] tracking-tight">{score}</span>
        <span className="text-mono-kpi text-muted-foreground">/100</span>
      </p>
      <Tag>Grade {grade} · {GRADE_LABEL[grade]}</Tag>
    </div>
  );
}

function CategoryCard({ cat }: { cat: Category }) {
  const pct = Math.round((cat.score / cat.max) * 100);

  return (
    <Card className="space-y-md">
      <div className="flex items-baseline justify-between gap-sm">
        <h3 className="text-title-md text-ink">{cat.name}</h3>
        <span className="font-mono text-mono-score tabular-nums text-ink shrink-0">
          {cat.score}<span className="text-muted-foreground">/{cat.max}</span>
        </span>
      </div>

      <ProgressBar value={pct} label={`${cat.name}: ${cat.score} of ${cat.max} points`} />

      <ul className="space-y-sm">
        {cat.items.map(item => (
          <li key={item.label} className="flex items-start gap-sm">
            {item.passed
              ? <Check aria-hidden="true" className="h-4 w-4 text-ink shrink-0 mt-0.5" />
              : <AlertCircle aria-hidden="true" className="h-4 w-4 text-attention shrink-0 mt-0.5" />}
            <span className="sr-only">{item.passed ? "Passed:" : "Not met:"}</span>
            <span className={cn("flex-1 min-w-0 text-body-sm", item.passed ? "text-muted-foreground" : "text-ink")}>
              {item.label}
            </span>
            <span className="font-mono text-body-sm text-muted-foreground tabular-nums shrink-0">
              {item.detail}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** A labelled panel of chips, used for both skill lists and keyword lists. */
function ChipPanel({
  title, caption, chips, tone = "neutral",
}: {
  title: string;
  caption?: ReactNode;
  chips: string[];
  tone?: "neutral" | "attention";
}) {
  return (
    <Card className="space-y-md">
      <div>
        <h3 className="text-title-md text-ink">{title}</h3>
        {caption && <p className="mt-1 text-body-sm text-muted-foreground">{caption}</p>}
      </div>
      <ul className="flex flex-wrap gap-sm">
        {chips.map(chip => (
          <li key={chip}>
            <Tag className={tone === "attention" ? "bg-attention-bg text-attention" : undefined}>
              {chip}
            </Tag>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ─── Main page ─────────────────────────────────────────────────────────────────

const TABS = [
  { key: "scanner",  label: "Resume scan",           icon: Scan },
  { key: "jd_match", label: "Job description match", icon: ClipboardCheck },
] as const;

type TabKey = typeof TABS[number]["key"];

export default function ATSChecker() {
  const { profile } = useAuth();

  const [activeTab, setActiveTab] = useState<TabKey>("scanner");

  // ── Scanner state ──────────────────────────────────────────────────────────
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeText, setResumeText] = useState("");
  const [textMode, setTextMode]     = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [analyzing,  setAnalyzing]  = useState(false);
  const [report, setReport]         = useState<ATSReport | null>(null);
  const [pdfError, setPdfError]     = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── JD match state ─────────────────────────────────────────────────────────
  const [jdText, setJdText]   = useState("");
  const [jdResult, setJdResult] = useState<{ score: number; matched: string[]; missing: string[]; total: number } | null>(null);

  const userSkills: string[] = profile?.skills ?? [];

  // The paste box is the fallback for a PDF we could not read, so it is
  // open whenever that happened — and otherwise only when asked for. It
  // used to be rendered permanently with `pointer-events-none` and an
  // opacity change that applied at `lg:` only, so on a phone it looked
  // like a working textarea that silently swallowed every keystroke.
  const pasteOpen = textMode || !!pdfError;

  const extractedWords = resumeText.split(/\s+/).filter(Boolean).length;

  // ── PDF upload handler ─────────────────────────────────────────────────────
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setResumeFile(file);
    setReport(null);
    setPdfError("");

    if (file.type === "application/pdf") {
      setExtracting(true);
      try {
        const text = await extractTextFromPDF(file);
        if (text.trim().length < 50) {
          setPdfError("We could not get any text out of this PDF — it is probably a scan or an image. Paste the text instead.");
          setTextMode(true);
        } else {
          setResumeText(text);
          setPdfError("");
        }
      } catch {
        setPdfError("That PDF could not be read. Paste your resume text instead.");
        setTextMode(true);
      } finally {
        setExtracting(false);
      }
    } else {
      // Plain text file
      const text = await file.text();
      setResumeText(text);
    }
  };

  const runScan = async () => {
    if (!resumeText.trim()) return;
    setAnalyzing(true);
    // Small delay so the loading state is visible rather than flashing.
    await new Promise(r => setTimeout(r, 400));
    setReport(analyzeResumeText(resumeText));
    setAnalyzing(false);
  };

  const resetScan = () => {
    setResumeFile(null);
    setResumeText("");
    setReport(null);
    setPdfError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // ── JD match handler ───────────────────────────────────────────────────────
  const runJdMatch = () => {
    if (!jdText.trim()) return;
    const keywords = extractTechKeywords(jdText);
    if (keywords.length === 0) { setJdResult({ score: 0, matched: [], missing: [], total: 0 }); return; }
    const matched: string[] = [], missing: string[] = [];
    for (const kw of keywords) { (isMatch(kw, userSkills) ? matched : missing).push(kw); }
    setJdResult({ score: Math.round((matched.length / keywords.length) * 100), matched, missing, total: keywords.length });
  };

  const matchedSkillSet = new Set(
    jdResult?.matched.flatMap(kw => userSkills.filter(s => isMatch(kw, [s]))) ?? [],
  );

  return (
    <StudentLayout>
      <div className="pb-2xl">
        <PageHeader
          title="ATS checker"
          subtitle="Score a resume against the rules an applicant tracking system parses by, or match your profile skills against a job description."
        />

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="ATS tools"
          className="flex gap-sm overflow-x-auto pb-1 mb-lg [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`tab-${key}`}
              aria-selected={activeTab === key}
              aria-controls={`panel-${key}`}
              onClick={() => setActiveTab(key)}
              className={cn(
                "inline-flex items-center gap-2 h-10 px-4 rounded-full text-label-md whitespace-nowrap shrink-0",
                "transition-colors duration-state-change ease-state-change",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
                activeTab === key
                  ? "bg-ink text-surface"
                  : "bg-surface border border-hairline text-ink hover:bg-surface-subtle",
              )}
            >
              <Icon aria-hidden="true" className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        {/* ── Tab: Resume scan ── */}
        {activeTab === "scanner" && (
          <div id="panel-scanner" role="tabpanel" aria-labelledby="tab-scanner" className="space-y-lg">

            {/* What the score is.
                This panel used to be headed "AI Resume Analysis". Nothing
                on this page is a model: it is section detection, a verb
                list, seven quantification patterns and the shared skill
                vocabulary. Saying otherwise oversells it and makes the
                real explanation harder to trust. */}
            <Inset>
              <p className="text-body-sm text-muted-foreground">
                <span className="text-ink">How this is scored.</span>{" "}
                No model is involved. Your text is checked against four things: whether the
                section headings an ATS looks for are present, whether your achievements carry
                action verbs and real numbers, which tools from our skill vocabulary appear —
                and whether they appear inside your experience rather than only in a list — and
                whether your contact details can be parsed. 100 points, four categories.
              </p>
            </Inset>

            {!report && (
              <div className="grid lg:grid-cols-2 gap-lg items-start">
                {/* Upload zone. A button, not a clickable div: the old
                    version could not be reached from the keyboard at all. */}
                <div className="space-y-md">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={cn(
                      "w-full rounded-card border border-dashed border-hairline bg-surface",
                      "p-xl flex flex-col items-center gap-sm text-center",
                      "transition-colors duration-state-change hover:border-ink",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
                    )}
                  >
                    {extracting
                      ? <Loader2 aria-hidden="true" className="h-7 w-7 text-portal-text animate-spin" />
                      : resumeFile
                        ? <FileText aria-hidden="true" className="h-7 w-7 text-ink" />
                        : <Upload aria-hidden="true" className="h-7 w-7 text-muted-foreground" />}
                    <span className="block text-title-md text-ink [overflow-wrap:anywhere]">
                      {extracting ? "Reading the PDF…"
                        : resumeFile ? resumeFile.name
                        : "Choose your resume file"}
                    </span>
                    <span className="block text-body-sm text-muted-foreground">
                      PDF or plain text
                    </span>
                    {resumeFile && !extracting && extractedWords > 0 && (
                      <Tag className="mt-xs">
                        <span className="font-mono tabular-nums">{extractedWords}</span> words read
                      </Tag>
                    )}
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.txt"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  {pdfError && (
                    <div
                      role="status"
                      className="rounded-input border border-attention-border bg-attention-bg p-md flex items-start gap-sm"
                    >
                      <AlertCircle aria-hidden="true" className="h-4 w-4 text-attention shrink-0 mt-0.5" />
                      <p className="text-body-sm text-attention">{pdfError}</p>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setTextMode(m => !m)}
                    aria-expanded={pasteOpen}
                    aria-controls="resume-paste"
                    className="text-label-md text-ink underline underline-offset-4 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2"
                  >
                    {pasteOpen ? "Hide the paste box" : "Or paste the text instead"}
                  </button>
                </div>

                {/* Paste fallback */}
                {pasteOpen && (
                  <div id="resume-paste" className="space-y-sm">
                    <label htmlFor="resume-text" className="block text-label-md text-ink">
                      Paste your resume text
                    </label>
                    <textarea
                      id="resume-text"
                      value={resumeText}
                      onChange={e => setResumeText(e.target.value)}
                      placeholder="Copy everything out of your resume document and paste it here…"
                      rows={14}
                      className={cn(
                        "w-full rounded-input border border-hairline bg-canvas px-md py-sm",
                        "font-mono text-body-sm text-ink placeholder:text-muted-foreground resize-y",
                        "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
                      )}
                    />
                    <p className="text-body-sm text-muted-foreground">
                      <span className="font-mono tabular-nums">{extractedWords}</span> words ready to scan
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Run / reset */}
            {!report && (
              <div className="flex flex-wrap gap-sm">
                <Button onClick={runScan} disabled={!resumeText.trim() || analyzing}>
                  {analyzing
                    ? <><Loader2 aria-hidden="true" className="animate-spin" /> Scanning…</>
                    : <><Scan aria-hidden="true" /> Run the scan</>}
                </Button>
                {(resumeFile || resumeText) && (
                  <Button variant="outline" onClick={resetScan}>
                    <RefreshCw aria-hidden="true" /> Clear
                  </Button>
                )}
              </div>
            )}

            {/* ── Report ── */}
            {report && (
              <div className="space-y-lg">
                <div className="flex flex-wrap gap-sm">
                  <Button variant="outline" size="sm" onClick={resetScan}>
                    <RefreshCw aria-hidden="true" /> Scan another resume
                  </Button>
                </div>

                {/* The highest-intent moment in the app: they have just
                    uploaded the resume we would otherwise ask them to
                    retype. Scoring it and saying nothing about the
                    profile is what left that work on the floor. */}
                <Link
                  to="/profile"
                  className={cn(
                    "flex items-start gap-sm rounded-card border border-hairline bg-surface-subtle p-md",
                    "transition-colors duration-state-change hover:border-ink",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
                  )}
                >
                  <Upload aria-hidden="true" className="h-4 w-4 text-portal-text shrink-0 mt-0.5" />
                  <span className="min-w-0">
                    <span className="block text-title-md text-ink">
                      Put this resume on your profile
                    </span>
                    <span className="block mt-1 text-body-sm text-muted-foreground">
                      Import it under “Import from your resume” so employers, and your skill
                      scores, can actually use what is in it.
                    </span>
                  </span>
                </Link>

                <div className="grid lg:grid-cols-[300px_1fr] gap-lg items-start">
                  {/* Score column */}
                  <div className="space-y-md">
                    <Card className="space-y-lg">
                      <p className="text-label-md text-muted-foreground text-center">ATS score</p>
                      <ScoreReadout score={report.overall} grade={report.grade} />
                      <dl className="space-y-sm pt-md border-t border-hairline">
                        {[
                          { label: "Words",                 value: report.wordCount },
                          { label: "Skills found",          value: report.foundSkills.length },
                          { label: "Used in experience",    value: report.experienceSkills.length },
                          { label: "Action verbs",          value: report.actionVerbs.length },
                        ].map(({ label, value }) => (
                          <div key={label} className="flex items-baseline justify-between gap-sm">
                            <dt className="text-body-sm text-muted-foreground">{label}</dt>
                            <dd className="font-mono text-mono-score tabular-nums text-ink">{value}</dd>
                          </div>
                        ))}
                      </dl>
                    </Card>

                    {report.issues.length > 0 && (
                      <Card className="space-y-sm border-attention-border">
                        <h3 className="text-title-md text-attention">
                          Fix these ({report.issues.length})
                        </h3>
                        <ul className="space-y-sm">
                          {report.issues.map(issue => (
                            <li key={issue} className="flex items-start gap-sm">
                              <AlertCircle aria-hidden="true" className="h-4 w-4 text-attention shrink-0 mt-0.5" />
                              <p className="text-body-sm text-ink">{issue}</p>
                            </li>
                          ))}
                        </ul>
                      </Card>
                    )}

                    {/* Suggestions are not faults, so this panel is not
                        amber. The two used to look identical. */}
                    {report.recommendations.length > 0 && (
                      <Card className="space-y-sm">
                        <h3 className="text-title-md text-ink">
                          Worth adding ({report.recommendations.length})
                        </h3>
                        <ul className="space-y-sm">
                          {report.recommendations.map(rec => (
                            <li key={rec} className="flex items-start gap-sm">
                              <Plus aria-hidden="true" className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                              <p className="text-body-sm text-muted-foreground">{rec}</p>
                            </li>
                          ))}
                        </ul>
                      </Card>
                    )}
                  </div>

                  {/* Category breakdown */}
                  <div className="space-y-md">
                    {report.categories.map(cat => (
                      <CategoryCard key={cat.name} cat={cat} />
                    ))}

                    {/* Skills detected.
                        Deliberately no evidence markers here. A word
                        appearing in a PDF is not evidence of a skill —
                        the markers elsewhere in the product stand for
                        checked certificates and employer corroboration,
                        and borrowing them for a regex hit would cheapen
                        them. Weight and a written legend instead. */}
                    {report.foundSkills.length > 0 && (
                      <Card className="space-y-md">
                        <div>
                          <h3 className="text-title-md text-ink">
                            Skills detected ({report.foundSkills.length})
                          </h3>
                          <p className="mt-1 text-body-sm text-muted-foreground">
                            Filled chips appear inside your experience; outlined chips appear
                            only in a list. Recruiters weigh the first kind far more heavily.
                          </p>
                        </div>
                        <ul className="flex flex-wrap gap-sm">
                          {report.foundSkills.map(skill => {
                            const inExp = report.experienceSkills.includes(skill);
                            return (
                              <li key={skill}>
                                <Tag className={inExp ? undefined : "bg-surface border border-hairline text-muted-foreground"}>
                                  {skill}
                                  <span className="sr-only">
                                    {inExp ? " — used in your experience" : " — listed only"}
                                  </span>
                                </Tag>
                              </li>
                            );
                          })}
                        </ul>
                      </Card>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Tab: JD match ── */}
        {activeTab === "jd_match" && (
          <div id="panel-jd_match" role="tabpanel" aria-labelledby="tab-jd_match" className="space-y-lg">
            <Inset>
              <p className="text-body-sm text-muted-foreground">
                <span className="text-ink">Your profile against a posting.</span>{" "}
                Paste a job description and we pull out only the technical terms — "team player"
                is not one — then match them against the skills on your profile, allowing for
                synonyms: JS counts as JavaScript, Node as Node.js, k8s as Kubernetes.
              </p>
            </Inset>

            {!userSkills.length && (
              <Card className="border-attention-border flex items-start gap-sm">
                <AlertCircle aria-hidden="true" className="h-4 w-4 text-attention shrink-0 mt-0.5" />
                <p className="text-body-md text-ink">
                  There are no skills on your profile yet, so every term will come back as
                  missing.{" "}
                  <Link to="/profile" className="text-ink underline underline-offset-4">
                    Add your skills first
                  </Link>.
                </p>
              </Card>
            )}

            <div className="grid lg:grid-cols-2 gap-lg items-start">
              {/* JD input */}
              <Card className="space-y-md">
                <label htmlFor="jd-text" className="block text-title-md text-ink">
                  Paste the job description
                </label>
                <textarea
                  id="jd-text"
                  value={jdText}
                  onChange={e => { setJdText(e.target.value); setJdResult(null); }}
                  placeholder="The whole posting — requirements, stack, responsibilities…"
                  rows={14}
                  className={cn(
                    "w-full rounded-input border border-hairline bg-canvas px-md py-sm",
                    "font-mono text-body-sm text-ink placeholder:text-muted-foreground resize-y",
                    "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
                  )}
                />
                <Button onClick={runJdMatch} disabled={!jdText.trim()} className="w-full">
                  <ClipboardCheck aria-hidden="true" /> Match it
                </Button>
              </Card>

              {/* Results */}
              <div className="space-y-md">
                <Card className="space-y-md">
                  <h3 className="text-title-md text-ink">
                    Your profile skills ({userSkills.length})
                  </h3>
                  {userSkills.length === 0 ? (
                    <p className="text-body-sm text-muted-foreground">Nothing added yet.</p>
                  ) : (
                    <ul className="flex flex-wrap gap-sm">
                      {userSkills.map(s => (
                        <li key={s}>
                          <Tag className={matchedSkillSet.has(s) ? undefined : "bg-surface border border-hairline text-muted-foreground"}>
                            {s}
                            {jdResult && (
                              <span className="sr-only">
                                {matchedSkillSet.has(s) ? " — asked for in this posting" : " — not asked for"}
                              </span>
                            )}
                          </Tag>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                {jdResult ? (
                  jdResult.total === 0 ? (
                    <Card>
                      <EmptyState
                        title="No technical terms in that text"
                        description="We only match tools, languages and platforms we recognise. Try a posting that spells out its stack."
                      />
                    </Card>
                  ) : (
                    <>
                      <Card className="space-y-md">
                        <p className="text-label-md text-muted-foreground text-center">
                          Profile match
                        </p>
                        <p className="font-mono tabular-nums text-ink text-center leading-none">
                          <span className="text-[44px] sm:text-[56px] tracking-tight">{jdResult.score}</span>
                          <span className="text-mono-kpi text-muted-foreground">%</span>
                        </p>
                        <ProgressBar
                          value={jdResult.score}
                          label={`${jdResult.matched.length} of ${jdResult.total} terms matched`}
                        />
                        <p className="text-body-sm text-muted-foreground text-center">
                          <span className="font-mono tabular-nums">{jdResult.matched.length}</span>
                          {" "}of{" "}
                          <span className="font-mono tabular-nums">{jdResult.total}</span>
                          {" "}technical terms in the posting are on your profile
                        </p>
                      </Card>

                      {jdResult.missing.length > 0 && (
                        <ChipPanel
                          title={`Missing (${jdResult.missing.length})`}
                          caption={
                            <>
                              Asked for in the posting, not on your profile.{" "}
                              <Link to="/profile" className="text-ink underline underline-offset-4">
                                Add the ones you actually have
                              </Link>.
                            </>
                          }
                          chips={jdResult.missing}
                          tone="attention"
                        />
                      )}

                      {jdResult.matched.length > 0 && (
                        <ChipPanel
                          title={`Matched (${jdResult.matched.length})`}
                          caption="On your profile and asked for in the posting."
                          chips={jdResult.matched}
                        />
                      )}
                    </>
                  )
                ) : (
                  <Card>
                    <EmptyState
                      title="Nothing matched yet"
                      description="Paste a posting on the left and choose Match it."
                    />
                  </Card>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </StudentLayout>
  );
}
