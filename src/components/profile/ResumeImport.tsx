// Import an existing resume into the profile.
//
// The ATS Checker already read uploaded resumes and discarded the
// content, so a student with a finished CV still had to retype all of
// it — and until they did, AMSCE's heaviest evidence module scored them
// zero for a history it had already parsed.
//
// Parsing free-form resumes is genuinely unreliable, so the review step
// is not politeness. Everything found is shown, low-confidence fields
// are flagged, and nothing is written until the user confirms. Same
// rules as the LinkedIn importer, and the same review component, so the
// two cannot drift apart.

import { useState, useRef } from "react";
import {
  FileText, Upload, Loader2, ChevronDown, AlertCircle, Info, Check,
} from "lucide-react";
import { parseResume, ParsedResume } from "@/lib/resume/resumeParser";
import { validateCertificateFile } from "@/lib/certificates/certificateDocument";
import { extractResumeText } from "@/lib/resume/pdfLayout";
import { buildMergePlan, MergePlan, countSelected } from "@/lib/linkedin/mergePlan";
import { PlanSection, Section, Row } from "@/components/profile/ImportReview";
import { CERT_ISSUER_LABELS } from "@/data/certificateIssuers";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ResumeImportPanel({
  currentProfile, onApply, applying,
}: {
  currentProfile: any;
  onApply: (plan: MergePlan, extras: { email?: string; linkedinUrl?: string; githubUrl?: string }) => Promise<void>;
  applying: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState<ParsedResume | null>(null);
  const [plan, setPlan] = useState<MergePlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setError(null);

    if (file.type !== "application/pdf") {
      setError("Upload a PDF. Text can't be read reliably from Word files or images.");
      return;
    }
    const sizeProblem = validateCertificateFile(file);
    if (sizeProblem && sizeProblem.includes("limit")) { setError(sizeProblem); return; }

    setParsing(true);
    try {
      const { text, columns } = await extractResumeText(file);
      if (text.trim().length < 50) {
        setError("Couldn't read any text — this looks like a scanned image rather than a text PDF.");
        setParsed(null); setPlan(null);
        return;
      }
      const result = parseResume(text, columns);
      setParsed(result);
      setPlan(buildMergePlan(result, currentProfile ?? {}, CERT_ISSUER_LABELS));
    } catch (err: any) {
      console.error("Resume parsing failed:", err);
      setError(err?.message ?? "Couldn't read that file.");
      setParsed(null); setPlan(null);
    } finally {
      setParsing(false);
    }
  };

  const toggle = (section: keyof MergePlan, index: number) => {
    setPlan(prev => {
      if (!prev) return prev;
      const next = { ...prev };
      const list = [...(next[section] as any[])];
      list[index] = { ...list[index], selected: !list[index].selected };
      (next as any)[section] = list;
      return next;
    });
  };

  const reset = () => { setParsed(null); setPlan(null); setError(null); };

  return (
    <div className="bg-[--ag-surface] border border-[--ag-border]">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center gap-2 p-4 text-left">
        <FileText className="h-4 w-4 text-[--ag-accent]" />
        <span className="font-['Syne'] font-bold text-[--ag-text] text-sm uppercase tracking-wide flex-1">
          Import from your resume
        </span>
        <ChevronDown className={cn("h-4 w-4 text-[--ag-muted] transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-3 border-t border-[--ag-border] pt-3">
          {!plan && (
            <>
              <p className="text-[11px] text-[--ag-muted] flex items-start gap-1.5">
                <Info className="h-3 w-3 mt-0.5 shrink-0" />
                Already have a resume? Upload it and we'll fill in what we can — you
                review everything before it's saved. Nothing is sent anywhere; the
                file is read in your browser.
              </p>

              <div
                onClick={() => inputRef.current?.click()}
                onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) handleFile(f); }}
                className="border border-dashed border-[--ag-border] hover:border-[--ag-accent]/50 p-5 text-center cursor-pointer transition-colors"
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
                />
                {parsing ? (
                  <div className="flex items-center justify-center gap-2 text-[--ag-muted] text-xs">
                    <Loader2 className="h-4 w-4 animate-spin" /> Reading your resume…
                  </div>
                ) : (
                  <>
                    <Upload className="h-4 w-4 text-[--ag-muted] mx-auto mb-1.5" />
                    <p className="text-xs text-[--ag-text] font-medium">Upload your resume</p>
                    <p className="text-[11px] text-[--ag-muted] mt-0.5">PDF only — not a scan or photo</p>
                  </>
                )}
              </div>
            </>
          )}

          {error && (
            <p className="text-[11px] text-[--ag-danger] flex items-start gap-1.5">
              <AlertCircle className="h-3 w-3 mt-0.5 shrink-0" /> {error}
            </p>
          )}

          {parsed?.warnings.map((w, i) => (
            <p key={i} className="text-[11px] text-[--ag-warning] flex items-start gap-1.5">
              <AlertCircle className="h-3 w-3 mt-0.5 shrink-0" /> {w}
            </p>
          ))}

          {plan && parsed && (
            <div className="space-y-3">
              <p className="text-[11px] text-[--ag-muted] flex items-start gap-1.5 border border-[--ag-border] bg-[--ag-bg] p-2">
                <Info className="h-3 w-3 mt-0.5 shrink-0" />
                Resume layouts vary, so check this before saving — especially dates and
                job titles. Items already on your profile are unticked, and nothing you
                have is overwritten.
              </p>

              {plan.fillable.length > 0 && (
                <Section title="Profile details">
                  {plan.fillable.map((f, i) => (
                    <Row key={f.key} label={f.label} sublabel={f.value}
                      selected={f.selected} duplicate={false}
                      onToggle={() => toggle("fillable" as any, i)} />
                  ))}
                </Section>
              )}

              <PlanSection title="Experience" items={plan.experience} onToggle={i => toggle("experience", i)} />
              <PlanSection title="Education" items={plan.education} onToggle={i => toggle("education", i)} />
              <PlanSection title="Projects" items={plan.projects} onToggle={i => toggle("projects", i)} />
              <PlanSection title="Skills" items={plan.skills} onToggle={i => toggle("skills", i)} compact />

              <div className="flex items-center gap-2 pt-1">
                <Button
                  size="sm"
                  onClick={async () => {
                    await onApply(plan, {
                      email: parsed.email || undefined,
                      linkedinUrl: parsed.linkedinUrl || undefined,
                      githubUrl: parsed.githubUrl || undefined,
                    });
                    // Clearing the plan stops a second click re-adding
                    // everything: the items stay ticked otherwise, and
                    // the duplicate check ran against the profile as it
                    // was before the first import.
                    reset();
                  }}
                  disabled={applying || countSelected(plan) === 0}
                  className="rounded-none bg-[--ag-accent] text-white font-bold uppercase tracking-widest text-xs"
                >
                  {applying
                    ? <><Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Importing…</>
                    : <><Check className="h-3.5 w-3.5 mr-1" /> Import {countSelected(plan)} items</>}
                </Button>
                <Button size="sm" variant="ghost" onClick={reset} className="rounded-none text-[--ag-muted]">
                  Start over
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
