import { useState, useEffect, useRef } from "react";
import { StudentLayout } from "@/components/dashboard/StudentLayout";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { CAREER_PATHS, CareerPathKey } from "@/data/careerPaths";
import { SKILL_POOLS } from "@/data/skillPools";
import { CERT_ISSUER_LABELS, getIssuer } from "@/data/certificateIssuers";
import { checkCredentialFormat, manualVerifyUrl } from "@/lib/certificates/certificateValidator";
import {
  loadCachedVerifications, verifyCertificate, cacheKey,
  VerificationResult,
} from "@/lib/certificates/verifyCertificate";
import { CertificateVerificationBadge, BadgeState } from "@/components/profile/CertificateVerificationBadge";
import { CertificateUpload } from "@/components/profile/CertificateUpload";
import { Card, ProgressBar } from "@/components/ds/Primitives";
import {
  extractPdfText, analyzeCertificateDocument, validateCertificateFile,
  DocumentAnalysis,
} from "@/lib/certificates/certificateDocument";
import {
  uploadCertificateFile, saveDocumentAnalysis, loadDocumentAnalyses,
  deleteCertificateFile, removeDocumentAnalysis, getCertificateSignedUrl,
  downloadCertificateFile, StoredCertificateDocument,
} from "@/lib/certificates/certificateStorage";
import { assessCredentialTrust } from "@/lib/certificates/credentialTrust";
import { LinkedInImportPanel } from "@/components/profile/LinkedInImport";
import { SkillDiscovery } from "@/components/profile/SkillDiscovery";
import { ResumeImportPanel } from "@/components/profile/ResumeImport";
import { MergePlan } from "@/lib/linkedin/mergePlan";
import {
  User, MapPin, Briefcase, GraduationCap, Link2,
  Award, Edit3, Check, X, Plus, Trash2,
  Linkedin, Github, Globe, ChevronDown,
  FolderOpen, BadgeCheck, ExternalLink, AlertCircle, FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ExpEntry {
  id: string;
  title: string;
  company: string;
  startMonth: string;
  startYear: string;
  endMonth: string;
  endYear: string;
  current: boolean;
  description: string;
}

interface EduEntry {
  id: string;
  degree: string;
  fieldOfStudy: string;
  institution: string;
  startYear: string;
  endYear: string;
}

interface ProjectEntry {
  id: string;
  title: string;
  description: string;
  techStack: string;
  url: string;
  githubUrl: string;
}

interface CertEntry {
  id: string;
  name: string;
  issuer: string;
  credentialId: string;
  issueDate: string;
  expiryDate: string;
  /** Storage path of the uploaded certificate document, if any. */
  filePath?: string;
  fileName?: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CUR_YEAR = new Date().getFullYear();
const YEARS_PAST = Array.from({ length: 30 }, (_, i) => String(CUR_YEAR - i));
const GRAD_YEARS = [
  ...Array.from({ length: 4 }, (_, i) => String(CUR_YEAR + 1 + i)),
  ...YEARS_PAST,
];
const DEGREES = [
  "B.Tech / B.E.", "B.Sc", "B.Com", "B.A.", "BCA", "BBA",
  "M.Tech / M.E.", "M.Sc", "M.Com", "MBA", "MCA",
  "Ph.D", "Diploma", "12th / HSC", "10th / SSLC", "Other",
];

// Issuer list and per-issuer verification behaviour now live in the shared
// registry at src/data/certificateIssuers.ts, which the server-side
// verifier reads from too.
const CERT_ISSUERS = CERT_ISSUER_LABELS;

function genId() { return Math.random().toString(36).slice(2, 9); }

function normalizeExp(raw: any[]): ExpEntry[] {
  return (raw ?? []).map((e: any, i: number) => ({
    id: e.id ?? String(i),
    title: e.title ?? "",
    company: e.company ?? "",
    startMonth: e.startMonth ?? "",
    startYear: e.startYear ?? "",
    endMonth: e.endMonth ?? "",
    endYear: e.endYear ?? "",
    current: e.current ?? false,
    description: e.description ?? (typeof e.duration === "string" ? e.duration : ""),
  }));
}

function normalizeEdu(raw: any[]): EduEntry[] {
  return (raw ?? []).map((e: any, i: number) => ({
    id: e.id ?? String(i),
    degree: e.degree ?? "",
    fieldOfStudy: e.fieldOfStudy ?? "",
    institution: e.institution ?? "",
    startYear: e.startYear ?? "",
    endYear: e.endYear ?? e.year ?? "",
  }));
}

function normalizeProj(raw: any[]): ProjectEntry[] {
  return (raw ?? []).map((p: any, i: number) => ({
    id: p.id ?? String(i),
    title: p.title ?? "",
    description: p.description ?? "",
    techStack: Array.isArray(p.techStack) ? p.techStack.join(", ") : (p.techStack ?? ""),
    url: p.url ?? "",
    githubUrl: p.githubUrl ?? "",
  }));
}

/** Re-hydrates a persisted document check into the shape the form renders,
 *  so re-opening a saved certificate shows what we found last time rather
 *  than a blank slate. */
function storedAsAnalysis(stored: StoredCertificateDocument | undefined): DocumentAnalysis | null {
  if (!stored) return null;
  return {
    readable: stored.consistency !== "unreadable",
    foundIssuerUrl: Boolean(stored.extractedId),
    extractedCredentialId: stored.extractedId,
    matchesEnteredId: null,
    holderNameMatches: stored.nameMatched,
    expectedTermsFound: [],
    consistency: stored.consistency,
    notes: stored.notes,
  };
}

function normalizeCert(raw: any[]): CertEntry[] {
  return (raw ?? []).map((c: any, i: number) => ({
    id: c.id ?? String(i),
    name: c.name ?? "",
    issuer: c.issuer ?? "",
    credentialId: c.credentialId ?? "",
    issueDate: c.issueDate ?? "",
    expiryDate: c.expiryDate ?? "",
    filePath: c.filePath ?? undefined,
    fileName: c.fileName ?? undefined,
  }));
}

function expDuration(e: ExpEntry) {
  const start = [e.startMonth, e.startYear].filter(Boolean).join(" ");
  const end = e.current ? "Present" : [e.endMonth, e.endYear].filter(Boolean).join(" ");
  if (!start && !end) return "";
  return [start, end].filter(Boolean).join(" – ");
}

function calcCompletion(p: {
  full_name?: string | null; headline?: string | null; bio?: string | null;
  career_goal?: string | null; skills?: string[]; experience?: any[];
  education?: any[]; linkedin_url?: string | null; github_url?: string | null;
  portfolio_url?: string | null; projects?: any[]; certifications?: any[];
}) {
  const items: [boolean, string][] = [
    [!!p.full_name, "Name"],
    [!!p.headline, "Headline"],
    [!!p.bio, "About"],
    [!!p.career_goal, "Career Goal"],
    [(p.skills?.length ?? 0) >= 3, "3+ Skills"],
    [(p.experience?.length ?? 0) >= 1, "Experience"],
    [(p.education?.length ?? 0) >= 1, "Education"],
    [(p.projects?.length ?? 0) >= 1, "Projects"],
    [(p.certifications?.length ?? 0) >= 1, "Certifications"],
    [!!(p.linkedin_url || p.github_url || p.portfolio_url), "Social Link"],
  ];
  const done = items.filter(([v]) => v).length;
  return { score: Math.round((done / items.length) * 100), missing: items.filter(([v]) => !v).map(([, l]) => l) };
}

// ─── Reusable select ─────────────────────────────────────────────────────────

function Sel({ value, onChange, options, placeholder, className }: {
  value: string; onChange: (v: string) => void; options: string[]; placeholder?: string; className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <select value={value} onChange={e => onChange(e.target.value)}
        className={cn(
          "w-full h-11 rounded-input border border-hairline bg-canvas pl-md pr-10",
          "text-body-md text-ink appearance-none cursor-pointer",
          "transition-colors duration-state-change focus:outline-none focus:border-ink",
          "focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
        )}>
        <option value="">{placeholder ?? "Select…"}</option>
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
      <ChevronDown aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
    </div>
  );
}

// ─── Experience form ──────────────────────────────────────────────────────────

function ExpForm({ draft, onChange, saving, onSave, onDelete, onCancel }: {
  draft: ExpEntry; onChange: (d: ExpEntry) => void; saving: boolean;
  onSave: () => void; onDelete: (() => void) | null; onCancel: () => void;
}) {
  const upd = (k: keyof ExpEntry, v: string | boolean) => onChange({ ...draft, [k]: v });
  return (
    <div className="rounded-card border border-hairline bg-surface-subtle p-md space-y-md mt-sm">
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-label-md text-ink">Job Title *</Label>
          <Input value={draft.title} onChange={e => upd("title", e.target.value)} placeholder="e.g. Frontend Intern"
            className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
        </div>
        <div className="space-y-1">
          <Label className="text-label-md text-ink">Company *</Label>
          <Input value={draft.company} onChange={e => upd("company", e.target.value)} placeholder="e.g. Infosys"
            className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
        </div>
        <div className="space-y-1">
          <Label className="text-label-md text-ink">Start Date</Label>
          <div className="flex gap-2">
            <Sel value={draft.startMonth} onChange={v => upd("startMonth", v)} options={MONTHS} placeholder="Month" className="flex-1" />
            <Sel value={draft.startYear} onChange={v => upd("startYear", v)} options={YEARS_PAST} placeholder="Year" className="flex-1" />
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-label-md text-ink">End Date</Label>
          {draft.current ? (
            <div className="h-10 flex items-center"><span className="text-label-md text-ink">Present</span></div>
          ) : (
            <div className="flex gap-2">
              <Sel value={draft.endMonth} onChange={v => upd("endMonth", v)} options={MONTHS} placeholder="Month" className="flex-1" />
              <Sel value={draft.endYear} onChange={v => upd("endYear", v)} options={YEARS_PAST} placeholder="Year" className="flex-1" />
            </div>
          )}
          <label className="flex items-center gap-2 mt-1 text-body-md text-ink cursor-pointer select-none">
            <input type="checkbox" checked={draft.current} onChange={e => upd("current", e.target.checked)} className="accent-portal-text" />
            Currently working here
          </label>
        </div>
        <div className="sm:col-span-2 space-y-1">
          <Label className="text-label-md text-ink">Description</Label>
          <textarea rows={2} value={draft.description} onChange={e => upd("description", e.target.value)}
            placeholder="Key responsibilities or achievements…"
            className="w-full rounded-input border border-hairline bg-canvas px-md py-sm text-body-md text-ink resize-y transition-colors duration-state-change focus:outline-none focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
        </div>
      </div>
      <div className="flex items-center justify-between pt-1">
        <div className="flex gap-2">
          <Button size="sm" onClick={onSave} disabled={saving || !draft.title.trim() || !draft.company.trim()}>
            {saving ? "Saving…" : <><Check className="h-3.5 w-3.5 mr-1" />Save</>}
          </Button>
          <Button size="sm" variant="ghost" onClick={onCancel} className="text-muted-foreground">Cancel</Button>
        </div>
        {onDelete && (
          <button onClick={onDelete} className="inline-flex items-center gap-1.5 text-label-md text-muted-foreground hover:text-attention transition-colors duration-state-change rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2">
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Education form ───────────────────────────────────────────────────────────

function EduForm({ draft, onChange, saving, onSave, onDelete, onCancel }: {
  draft: EduEntry; onChange: (d: EduEntry) => void; saving: boolean;
  onSave: () => void; onDelete: (() => void) | null; onCancel: () => void;
}) {
  const upd = (k: keyof EduEntry, v: string) => onChange({ ...draft, [k]: v });
  return (
    <div className="rounded-card border border-hairline bg-surface-subtle p-md space-y-md mt-sm">
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-label-md text-ink">Degree *</Label>
          <Sel value={draft.degree} onChange={v => upd("degree", v)} options={DEGREES} placeholder="Select degree" />
        </div>
        <div className="space-y-1">
          <Label className="text-label-md text-ink">Field of Study</Label>
          <Input value={draft.fieldOfStudy} onChange={e => upd("fieldOfStudy", e.target.value)} placeholder="e.g. Computer Science"
            className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
        </div>
        <div className="sm:col-span-2 space-y-1">
          <Label className="text-label-md text-ink">Institution *</Label>
          <Input value={draft.institution} onChange={e => upd("institution", e.target.value)} placeholder="e.g. Anna University, Chennai"
            className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
        </div>
        <div className="space-y-1">
          <Label className="text-label-md text-ink">Start Year</Label>
          <Sel value={draft.startYear} onChange={v => upd("startYear", v)} options={GRAD_YEARS} placeholder="Year" />
        </div>
        <div className="space-y-1">
          <Label className="text-label-md text-ink">End / Expected Year</Label>
          <Sel value={draft.endYear} onChange={v => upd("endYear", v)} options={GRAD_YEARS} placeholder="Year" />
        </div>
      </div>
      <div className="flex items-center justify-between pt-1">
        <div className="flex gap-2">
          <Button size="sm" onClick={onSave} disabled={saving || !draft.degree.trim() || !draft.institution.trim()}>
            {saving ? "Saving…" : <><Check className="h-3.5 w-3.5 mr-1" />Save</>}
          </Button>
          <Button size="sm" variant="ghost" onClick={onCancel} className="text-muted-foreground">Cancel</Button>
        </div>
        {onDelete && (
          <button onClick={onDelete} className="inline-flex items-center gap-1.5 text-label-md text-muted-foreground hover:text-attention transition-colors duration-state-change rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2">
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Project form ─────────────────────────────────────────────────────────────

function ProjectForm({ draft, onChange, saving, onSave, onDelete, onCancel }: {
  draft: ProjectEntry; onChange: (d: ProjectEntry) => void; saving: boolean;
  onSave: () => void; onDelete: (() => void) | null; onCancel: () => void;
}) {
  const upd = (k: keyof ProjectEntry, v: string) => onChange({ ...draft, [k]: v });
  return (
    <div className="rounded-card border border-hairline bg-surface-subtle p-md space-y-md mt-sm">
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-label-md text-ink">Project Title *</Label>
          <Input value={draft.title} onChange={e => upd("title", e.target.value)} placeholder="e.g. Job Portal with AI Matching"
            className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-label-md text-ink">Description</Label>
          <textarea rows={2} value={draft.description} onChange={e => upd("description", e.target.value)}
            placeholder="What the project does, your role, key outcomes…"
            className="w-full rounded-input border border-hairline bg-canvas px-md py-sm text-body-md text-ink resize-y transition-colors duration-state-change focus:outline-none focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-label-md text-ink">Tech Stack</Label>
          <Input value={draft.techStack} onChange={e => upd("techStack", e.target.value)}
            placeholder="React, Node.js, PostgreSQL, Supabase…  (comma separated)"
            className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
        </div>
        <div className="space-y-1">
          <Label className="text-label-md text-ink">Live URL</Label>
          <Input value={draft.url} onChange={e => upd("url", e.target.value)} placeholder="https://yourproject.com"
            className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
        </div>
        <div className="space-y-1">
          <Label className="text-label-md text-ink">GitHub URL</Label>
          <Input value={draft.githubUrl} onChange={e => upd("githubUrl", e.target.value)} placeholder="https://github.com/you/repo"
            className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
        </div>
      </div>
      <div className="flex items-center justify-between pt-1">
        <div className="flex gap-2">
          <Button size="sm" onClick={onSave} disabled={saving || !draft.title.trim()}>
            {saving ? "Saving…" : <><Check className="h-3.5 w-3.5 mr-1" />Save</>}
          </Button>
          <Button size="sm" variant="ghost" onClick={onCancel} className="text-muted-foreground">Cancel</Button>
        </div>
        {onDelete && (
          <button onClick={onDelete} className="inline-flex items-center gap-1.5 text-label-md text-muted-foreground hover:text-attention transition-colors duration-state-change rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2">
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Certification form ───────────────────────────────────────────────────────

function CertForm({
  draft, onChange, saving, onSave, onDelete, onCancel,
  profileName, pendingFile, docAnalysis, analyzing, onFileSelect, onFileRemove,
}: {
  draft: CertEntry; onChange: (d: CertEntry) => void; saving: boolean;
  onSave: () => void; onDelete: (() => void) | null; onCancel: () => void;
  profileName: string | null;
  pendingFile: File | null;
  docAnalysis: DocumentAnalysis | null;
  analyzing: boolean;
  onFileSelect: (file: File) => void;
  onFileRemove: () => void;
}) {
  const upd = (k: keyof CertEntry, v: string) => onChange({ ...draft, [k]: v });

  // Instant, offline shape check — runs as the user types so a mistyped or
  // fabricated code is caught before it's ever saved. This is not proof of
  // authenticity; the live check against the issuer happens after saving.
  const format = checkCredentialFormat(draft.issuer, draft.credentialId);
  const issuer = getIssuer(draft.issuer);
  const verifyUrl = manualVerifyUrl(draft.issuer, draft.credentialId);

  return (
    <div className="rounded-card border border-hairline bg-surface-subtle p-md space-y-md mt-sm">
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-label-md text-ink">Certificate Name *</Label>
          <Input value={draft.name} onChange={e => upd("name", e.target.value)}
            placeholder="e.g. Google Data Analytics Professional Certificate"
            className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
        </div>
        <div className="space-y-1">
          <Label className="text-label-md text-ink">Issuing Organization *</Label>
          <Sel value={draft.issuer} onChange={v => upd("issuer", v)} options={CERT_ISSUERS} placeholder="Select issuer" />
        </div>
        <div className="space-y-1">
          <Label className="text-label-md text-ink">Credential ID</Label>
          <Input value={draft.credentialId} onChange={e => upd("credentialId", e.target.value)} placeholder="e.g. ABCD1234"
            className={cn(
              "h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
              format.status === "bad_format" && "border-attention focus:border-attention",
            )} />
          {format.status === "bad_format" && (
            <p className="text-[11px] text-attention flex items-start gap-1 pt-0.5">
              <AlertCircle className="h-3 w-3 mt-px shrink-0" /> {format.message}
            </p>
          )}
          {format.status === "ok" && draft.credentialId && issuer?.supportsAutoVerify && (
            <p className="text-[11px] text-muted-foreground pt-0.5">
              Format looks right — we'll verify it with {issuer.label} after you save.
            </p>
          )}
          {format.status === "ok" && draft.credentialId && issuer && !issuer.supportsAutoVerify && issuer.manualOnlyReason && (
            <p className="text-[11px] text-muted-foreground pt-0.5">{issuer.manualOnlyReason}.</p>
          )}
        </div>
        <div className="space-y-1">
          <Label className="text-label-md text-ink">Issue Date</Label>
          <Input type="month" value={draft.issueDate} onChange={e => upd("issueDate", e.target.value)}
            className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
        </div>
        <div className="space-y-1">
          <Label className="text-label-md text-ink">Expiry Date (if any)</Label>
          <Input type="month" value={draft.expiryDate} onChange={e => upd("expiryDate", e.target.value)}
            className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
        </div>
      </div>
      {/* Certificate document — the printed verify URL is often the only
          handle we get on issuers that can't be checked server-side. */}
      <div className="space-y-1">
        <Label className="text-label-md text-ink">
          Certificate File {issuer && !issuer.supportsAutoVerify && <span className="text-portal-text">— recommended</span>}
        </Label>
        <CertificateUpload
          fileName={pendingFile?.name ?? draft.fileName ?? null}
          analysis={docAnalysis}
          busy={analyzing}
          onSelect={onFileSelect}
          onRemove={onFileRemove}
        />
      </div>

      {verifyUrl && draft.credentialId && format.status === "ok" && (
        <div className="flex items-center gap-2 p-2 border border-hairline bg-surface">
          <BadgeCheck className="h-4 w-4 text-portal-text shrink-0" />
          <a href={verifyUrl} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1 text-label-md text-ink underline underline-offset-4 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2">
            Check for yourself on {issuer?.label ?? draft.issuer} <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}
      <div className="flex items-center justify-between pt-1">
        <div className="flex gap-2">
          <Button size="sm" onClick={onSave}
            disabled={saving || !draft.name.trim() || !draft.issuer || format.status === "bad_format"}>
            {saving ? "Saving…" : <><Check className="h-3.5 w-3.5 mr-1" />Save</>}
          </Button>
          <Button size="sm" variant="ghost" onClick={onCancel} className="text-muted-foreground">Cancel</Button>
        </div>
        {onDelete && (
          <button onClick={onDelete} className="inline-flex items-center gap-1.5 text-label-md text-muted-foreground hover:text-attention transition-colors duration-state-change rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2">
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Section header ───────────────────────────────────────────────────────────

function SectionHeader({ icon: Icon, title, count, onEdit, editing }: {
  icon: React.ElementType; title: string; count?: number; onEdit?: () => void; editing?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-sm mb-md">
      <h3 className="text-title-md text-ink flex items-center gap-2">
        <Icon className="h-4 w-4 text-portal-text" />
        {title}
        {count !== undefined && (
          <span className="font-mono text-mono-score tabular-nums text-muted-foreground">({count})</span>
        )}
      </h3>
      {onEdit && !editing && (
        <button
          onClick={onEdit}
          aria-label={`Edit ${title.toLowerCase()}`}
          className="inline-flex items-center gap-1.5 shrink-0 text-label-md text-muted-foreground hover:text-ink transition-colors duration-state-change rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2"
        >
          <Edit3 aria-hidden="true" className="h-3.5 w-3.5" /> Edit
        </button>
      )}
    </div>
  );
}

// ─── Save button row ──────────────────────────────────────────────────────────

function SaveRow({ saving, onSave, onCancel }: { saving: boolean; onSave: () => void; onCancel: () => void }) {
  return (
    <div className="flex flex-wrap gap-sm mt-md">
      <Button size="sm" onClick={onSave} disabled={saving}>
        {saving ? "Saving…" : <><Check className="h-3.5 w-3.5 mr-1" />Save</>}
      </Button>
      <Button size="sm" variant="ghost" onClick={onCancel} className="text-muted-foreground">Cancel</Button>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Profile() {
  const { user, profile, refreshProfile } = useAuth();
  const { toast } = useToast();

  const [fullName, setFullName] = useState("");
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [location, setLocation] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [experience, setExperience] = useState<ExpEntry[]>([]);
  const [education, setEducation] = useState<EduEntry[]>([]);
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");

  const [editSection, setEditSection] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [skillInput, setSkillInput] = useState("");
  const [skillSuggestions, setSkillSuggestions] = useState<string[]>([]);
  const skillInputRef = useRef<HTMLInputElement>(null);
  const [expDraft, setExpDraft] = useState<ExpEntry | null>(null);
  const [eduDraft, setEduDraft] = useState<EduEntry | null>(null);
  const [projects, setProjects] = useState<ProjectEntry[]>([]);
  const [certifications, setCertifications] = useState<CertEntry[]>([]);
  const [projDraft, setProjDraft] = useState<ProjectEntry | null>(null);
  const [certDraft, setCertDraft] = useState<CertEntry | null>(null);

  // Certificate verification state, keyed by issuer::credentialId.
  const [verifications, setVerifications] = useState<Record<string, VerificationResult>>({});
  const [verifying, setVerifying] = useState<Set<string>>(new Set());

  // Certificate document state. `pendingFile` holds a chosen file until the
  // certificate is saved — we only upload once the entry is committed, so a
  // cancelled edit never leaves an orphan in storage.
  const [certDocs, setCertDocs] = useState<Record<string, StoredCertificateDocument>>({});
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingAnalysis, setPendingAnalysis] = useState<DocumentAnalysis | null>(null);
  const [analyzingDoc, setAnalyzingDoc] = useState(false);
  // Extracted text is kept separately from the analysis because the
  // analysis depends on fields the user can still change (issuer,
  // credential ID). Holding the text lets us re-analyse on every edit
  // without re-parsing the PDF.
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [importingLinkedIn, setImportingLinkedIn] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name ?? "");
    setHeadline(profile.headline ?? "");
    setBio(profile.bio ?? "");
    setLocation(profile.location ?? "");
    setSkills(profile.skills ?? []);
    setExperience(normalizeExp(profile.experience ?? []));
    setEducation(normalizeEdu(profile.education ?? []));
    setProjects(normalizeProj((profile as any).projects ?? []));
    setCertifications(normalizeCert((profile as any).certifications ?? []));
    setLinkedinUrl(profile.linkedin_url ?? "");
    setGithubUrl(profile.github_url ?? "");
    setPortfolioUrl(profile.portfolio_url ?? "");
  }, [profile]);

  // Load whatever verification results are already cached for this user.
  useEffect(() => {
    if (!user) return;
    loadCachedVerifications(user.id).then(setVerifications);
    loadDocumentAnalyses(user.id).then(setCertDocs);
  }, [user]);

  // Reading and analysing the certificate happens the moment a file is
  // chosen — before saving — so the user sees whether it matches while
  // they can still correct the details. Nothing is uploaded yet.
  const handleCertFileSelect = async (file: File) => {
    if (!certDraft) return;

    const problem = validateCertificateFile(file);
    if (problem) {
      toast({ title: "Can't use that file", description: problem, variant: "destructive" });
      return;
    }

    setPendingFile(file);
    setAnalyzingDoc(true);
    try {
      // Only PDFs carry extractable text. An image upload is still stored
      // and shown, but we say plainly that we couldn't read it rather
      // than pretending an OCR result we don't have.
      const text = file.type === "application/pdf" ? await extractPdfText(file) : "";
      setPendingText(text);

      // Analysis itself is handled by the effect below, which re-runs on
      // every change to issuer or credential ID. Here we only do the
      // one-time convenience of filling an empty ID from the document.
      const analysis = analyzeCertificateDocument(
        text, certDraft.issuer, certDraft.credentialId, fullName || null,
      );
      if (analysis.extractedCredentialId && !certDraft.credentialId.trim()) {
        setCertDraft(prev => prev ? { ...prev, credentialId: analysis.extractedCredentialId! } : prev);
        toast({
          title: "Credential ID found",
          description: `Read ${analysis.extractedCredentialId} off the certificate.`,
        });
      }
    } catch (err: any) {
      console.error("Certificate document analysis failed:", err);
      setPendingText(null);
      setPendingAnalysis(null);
      toast({
        title: "Couldn't read that file",
        description: String(err?.message ?? err),
        variant: "destructive",
      });
    } finally {
      setAnalyzingDoc(false);
    }
  };

  // Re-analyse whenever the inputs the analysis depends on change. Without
  // this the result reflects whatever the issuer and credential ID were at
  // the moment the file was picked — so uploading before choosing the
  // issuer silently produced an analysis with no issuer checks at all.
  useEffect(() => {
    if (pendingText === null || !certDraft) {
      return;
    }
    setPendingAnalysis(analyzeCertificateDocument(
      pendingText, certDraft.issuer, certDraft.credentialId, fullName || null,
    ));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingText, certDraft?.issuer, certDraft?.credentialId, fullName]);

  // Re-open an existing certificate for editing: pull its stored file back
  // down so the checks above can run against the current field values
  // rather than replaying a stale saved result.
  const openCertForEdit = async (cert: CertEntry) => {
    setCertDraft({ ...cert });
    setEditSection(`cert_${cert.id}`);
    setPendingFile(null);
    setPendingText(null);
    setPendingAnalysis(storedAsAnalysis(certDocs[cert.id]));

    if (!cert.filePath) return;
    setAnalyzingDoc(true);
    try {
      const file = await downloadCertificateFile(cert.filePath);
      if (file) {
        const text = file.type === "application/pdf" ? await extractPdfText(file) : "";
        setPendingText(text);
      }
    } catch (err) {
      console.error("Couldn't re-read stored certificate:", err);
    } finally {
      setAnalyzingDoc(false);
    }
  };

  const handleCertFileRemove = async () => {
    setPendingFile(null);
    setPendingAnalysis(null);
    setPendingText(null);
    if (!certDraft) return;

    // Clearing a file that was already saved must remove it from storage
    // too, not just detach it from the entry.
    if (certDraft.filePath && user) {
      await deleteCertificateFile(certDraft.filePath);
      await removeDocumentAnalysis(user.id, certDraft.id);
      setCertDocs(prev => {
        const next = { ...prev };
        delete next[certDraft.id];
        return next;
      });
    }
    setCertDraft(prev => prev ? { ...prev, filePath: undefined, fileName: undefined } : prev);
  };

  /** Uploads any pending file and records its analysis. Returns the entry
   *  with storage details attached, ready to persist into the profile. */
  const commitCertDocument = async (cert: CertEntry): Promise<CertEntry> => {
    if (!user) return cert;

    // No new file chosen, but the issuer or credential ID may have been
    // edited since the document was analysed — persist the refreshed
    // result so the saved record isn't stale.
    if (!pendingFile) {
      if (cert.filePath && pendingAnalysis) {
        await saveDocumentAnalysis(
          user.id, cert.id, cert.issuer, cert.filePath, cert.fileName ?? "", pendingAnalysis,
        );
        setCertDocs(prev => ({
          ...prev,
          [cert.id]: {
            certificateId: cert.id,
            issuer: cert.issuer,
            storagePath: cert.filePath!,
            fileName: cert.fileName ?? null,
            consistency: pendingAnalysis.consistency,
            extractedId: pendingAnalysis.extractedCredentialId,
            nameMatched: pendingAnalysis.holderNameMatches,
            notes: pendingAnalysis.notes,
            analyzedAt: new Date().toISOString(),
          },
        }));
      }
      return cert;
    }

    const { path, error } = await uploadCertificateFile(user.id, cert.id, pendingFile);
    if (error || !path) {
      toast({
        title: "Certificate upload failed",
        description: error ?? "Unknown error",
        variant: "destructive",
      });
      return cert;
    }

    if (pendingAnalysis) {
      const saveError = await saveDocumentAnalysis(
        user.id, cert.id, cert.issuer, path, pendingFile.name, pendingAnalysis,
      );
      if (saveError) {
        toast({ title: "Couldn't save document check", description: saveError, variant: "destructive" });
      } else {
        setCertDocs(prev => ({
          ...prev,
          [cert.id]: {
            certificateId: cert.id,
            issuer: cert.issuer,
            storagePath: path,
            fileName: pendingFile.name,
            consistency: pendingAnalysis.consistency,
            extractedId: pendingAnalysis.extractedCredentialId,
            nameMatched: pendingAnalysis.holderNameMatches,
            notes: pendingAnalysis.notes,
            analyzedAt: new Date().toISOString(),
          },
        }));
      }
    }

    return { ...cert, filePath: path, fileName: pendingFile.name };
  };

  const clearCertDraftState = () => {
    setCertDraft(null);
    setPendingFile(null);
    setPendingAnalysis(null);
    setPendingText(null);
  };

  const viewCertificate = async (storagePath: string) => {
    const url = await getCertificateSignedUrl(storagePath);
    if (url) window.open(url, "_blank", "noopener,noreferrer");
    else toast({ title: "Couldn't open the certificate", variant: "destructive" });
  };

  // Automatic verification: any saved certificate whose result is missing
  // or stale gets checked in the background. Results are cached in the DB,
  // so this settles to zero network calls once every credential is known.
  useEffect(() => {
    if (!user || certifications.length === 0) return;

    let cancelled = false;

    (async () => {
      for (const cert of certifications) {
        if (!cert.issuer || !cert.credentialId.trim()) continue;

        const issuer = getIssuer(cert.issuer);
        if (!issuer?.supportsAutoVerify) continue;

        const key = cacheKey(cert.issuer, cert.credentialId);
        // verifyCertificate returns the cached value untouched when it's
        // still fresh, so calling it unconditionally is safe and cheap.
        const cached = verifications[key];

        setVerifying(prev => new Set(prev).add(key));
        try {
          const result = await verifyCertificate(user.id, cert.issuer, cert.credentialId, cached);
          if (cancelled) return;
          setVerifications(prev => ({ ...prev, [key]: result }));
        } catch (err) {
          console.error("Certificate verification failed:", err);
        } finally {
          if (!cancelled) {
            setVerifying(prev => {
              const next = new Set(prev);
              next.delete(key);
              return next;
            });
          }
        }
      }
    })();

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, certifications]);

  const recheckCertificate = async (cert: CertEntry) => {
    if (!user || !cert.issuer || !cert.credentialId.trim()) return;
    const key = cacheKey(cert.issuer, cert.credentialId);

    setVerifying(prev => new Set(prev).add(key));
    try {
      const result = await verifyCertificate(user.id, cert.issuer, cert.credentialId, undefined, true);
      setVerifications(prev => ({ ...prev, [key]: result }));
    } catch (err: any) {
      console.error("Certificate re-check failed:", err);
      toast({
        title: "Couldn't re-check",
        description: String(err?.message ?? err),
        variant: "destructive",
      });
    } finally {
      setVerifying(prev => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  const careerGoal = profile?.career_goal as CareerPathKey | null;
  const goalPath = careerGoal ? CAREER_PATHS[careerGoal] : null;
  const domainSkills = careerGoal ? (SKILL_POOLS[careerGoal] ?? []) : [];

  const { score: completionScore, missing: completionMissing } = calcCompletion({
    full_name: fullName, headline, bio, career_goal: careerGoal,
    skills, experience, education, projects, certifications,
    linkedin_url: linkedinUrl, github_url: githubUrl, portfolio_url: portfolioUrl,
  });

  const updateSkillSuggestions = (input: string) => {
    if (!input.trim()) { setSkillSuggestions([]); return; }
    const q = input.toLowerCase();
    const pool = [...(domainSkills.length > 0 ? domainSkills : []), ...Object.values(SKILL_POOLS).flat()];
    const unique = Array.from(new Set(pool));
    setSkillSuggestions(unique.filter(s => s.toLowerCase().includes(q) && !skills.includes(s)).slice(0, 8));
  };

  const addSkill = (s: string) => {
    const t = s.trim();
    if (t && !skills.includes(t)) setSkills(prev => [...prev, t]);
    setSkillInput(""); setSkillSuggestions([]);
  };

  const save = async (fields: Record<string, unknown>) => {
    if (!user) return;
    setSaving(true);
    const { error } = await (supabase as any)
      .from("profiles")
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq("id", user.id);
    setSaving(false);
    if (error) {
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
    } else {
      await refreshProfile();
      toast({ title: "Saved!" });
      setEditSection(null);
    }
  };

  /**
   * Applies an approved LinkedIn merge plan.
   *
   * Strictly additive: selected items are appended to what's already
   * there, and profile fields are only filled when currently blank. The
   * plan builder already unticks anything that looks like a duplicate,
   * so this doesn't need to de-duplicate again — but it must never
   * replace, because the Resume Context Analyzer reads this text and a
   * silent overwrite would move confidence scores invisibly.
   */
  const applyLinkedInImport = async (plan: MergePlan, extras: { email?: string; linkedinUrl?: string; githubUrl?: string } = {}) => {
    if (!user) return;
    setImportingLinkedIn(true);

    const picked = <T,>(items: { value: T; selected: boolean }[]) =>
      items.filter(i => i.selected).map(i => i.value);

    const fields: Record<string, unknown> = {};
    for (const f of plan.fillable) {
      if (f.selected) fields[f.key] = f.value;
    }

    // Contact details a resume carries. Only filled when currently
    // blank — an import must never replace a link the user set here.
    if (extras.email && !profile?.email) fields.email = extras.email;
    if (extras.linkedinUrl && !linkedinUrl.trim()) fields.linkedin_url = extras.linkedinUrl;
    if (extras.githubUrl && !githubUrl.trim()) fields.github_url = extras.githubUrl;

    const newSkills = picked(plan.skills) as string[];
    if (newSkills.length) {
      // Defensive de-duplication. The merge plan already unticks
      // anything matching the current profile, but a plan built before
      // an earlier import is stale against the profile it then created —
      // which is how a profile ended up listing CSS, Git and Java twice.
      const seen = new Set(skills.map(s => s.toLowerCase().replace(/[^a-z0-9]/g, "")));
      const additions = newSkills.filter(s => {
        const key = s.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      if (additions.length) fields.skills = [...skills, ...additions];
    }

    const newExp = picked(plan.experience);
    if (newExp.length) fields.experience = [...experience, ...newExp];

    const newEdu = picked(plan.education);
    if (newEdu.length) fields.education = [...education, ...newEdu];

    const newProj = picked(plan.projects);
    if (newProj.length) {
      fields.projects = [
        ...projects.map(p => ({ ...p, techStack: p.techStack.split(",").map(s => s.trim()).filter(Boolean) })),
        ...newProj.map((p: any) => ({ ...p, techStack: [] })),
      ];
    }

    const newCerts = picked(plan.certificates);
    if (newCerts.length) fields.certifications = [...certifications, ...newCerts];

    if (Object.keys(fields).length === 0) {
      setImportingLinkedIn(false);
      toast({ title: "Nothing selected to import" });
      return;
    }

    const { error } = await (supabase as any)
      .from("profiles")
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq("id", user.id);

    setImportingLinkedIn(false);

    if (error) {
      console.error("LinkedIn import failed:", error);
      toast({ title: "Import failed", description: error.message, variant: "destructive" });
      return;
    }

    await refreshProfile();
    toast({
      title: "Imported from LinkedIn",
      description: newCerts.length
        ? `${newCerts.length} certificate${newCerts.length === 1 ? "" : "s"} added — verification runs automatically.`
        : "Your profile has been updated.",
    });
  };

  const initials = (fullName || user?.email || "U").charAt(0).toUpperCase();

  return (
    <StudentLayout>
        <div className="max-w-5xl mx-auto space-y-md pb-2xl">

          {/* Header card. The avatar is a circle like every other
              avatar in the product — it was the one square one — and it
              shrinks on a phone, where an 80px block beside a wrapping
              name left the name about nine characters of room. */}
          <Card className="p-lg sm:p-xl">
            <div className="flex items-start gap-md sm:gap-lg">
              <div
                aria-hidden="true"
                className="h-14 w-14 sm:h-20 sm:w-20 rounded-full bg-ink flex items-center justify-center shrink-0"
              >
                <span className="text-headline-lg-mobile sm:text-headline-lg text-surface">{initials}</span>
              </div>
              <div className="flex-1 min-w-0">
                {editSection === "header" ? (
                  <div className="space-y-3">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-label-md text-ink">Full Name *</Label>
                        <Input value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Your full name"
                          className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-label-md text-ink">Headline</Label>
                        <Input value={headline} onChange={e => setHeadline(e.target.value)}
                          placeholder="e.g. Final year CSE student | React dev"
                          className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
                      </div>
                    </div>
                    <SaveRow saving={saving} onSave={() => save({ full_name: fullName, headline: headline || null })} onCancel={() => setEditSection(null)} />
                  </div>
                ) : (
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h1 className="text-page-title-mobile sm:text-page-title text-ink [overflow-wrap:anywhere]">
                          {fullName || <span className="text-muted-foreground">Add your name</span>}
                        </h1>
                        {headline
                          ? <p className="mt-1 text-body-md text-muted-foreground">{headline}</p>
                          : <p className="mt-1 text-body-md text-muted-foreground">Add a headline…</p>}
                        <p className="mt-1 font-mono text-mono-score tabular-nums text-muted-foreground">{user?.email}</p>
                      </div>
                      <button onClick={() => setEditSection("header")}
                        className="inline-flex items-center gap-1.5 shrink-0 mt-1 text-label-md text-muted-foreground hover:text-ink transition-colors duration-state-change rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2">
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                    </div>
                    {goalPath ? (
                      <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 border border-hairline bg-portal-tint">
                        <span>{goalPath.emoji}</span>
                        <span className="text-label-md text-portal-text">{goalPath.label}</span>
                      </div>
                    ) : (
                      <p className="text-body-sm text-muted-foreground mt-2 italic">
                        No career goal set —{" "}
                        <a href="/onboarding/jobseeker" className="text-portal-text underline">update via onboarding</a>
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Completion bar. Its fill used to read
                `completionScore >= 80 ? "bg-ink" : "bg-ink"` — two
                branches, one colour, so the condition had been dead
                since whatever it originally distinguished was removed. */}
            <div className="mt-lg pt-lg border-t border-hairline">
              <div className="flex items-baseline justify-between gap-sm mb-sm">
                <span className="text-label-md text-ink">Profile strength</span>
                <span className="font-mono text-mono-score tabular-nums text-ink">
                  {completionScore}%
                </span>
              </div>
              <ProgressBar value={completionScore} label="Profile strength" />
              {completionMissing.length > 0 && (
                <p className="mt-sm text-body-sm text-muted-foreground">
                  Still missing: <span className="text-ink">{completionMissing.join(" · ")}</span>
                </p>
              )}
            </div>
          </Card>

          <ResumeImportPanel
            currentProfile={{
              full_name: fullName, headline, location,
              skills, experience, education,
              projects, certifications,
            }}
            onApply={applyLinkedInImport}
            applying={importingLinkedIn}
          />

          <LinkedInImportPanel
            currentProfile={{
              full_name: fullName, headline, location,
              skills, experience, education,
              projects, certifications,
            }}
            onApply={applyLinkedInImport}
            applying={importingLinkedIn}
          />

          <div className="grid lg:grid-cols-3 gap-5">
            {/* Left column */}
            <div className="space-y-5">

              {/* About */}
              <div className="bg-surface rounded-card border border-hairline p-lg min-w-0">
                <SectionHeader icon={User} title="About" onEdit={() => setEditSection("about")} editing={editSection === "about"} />
                {editSection === "about" ? (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <Label className="text-label-md text-ink">Bio</Label>
                      <textarea rows={4} value={bio} onChange={e => setBio(e.target.value)}
                        placeholder="A short intro — background, interests, what you're building toward…"
                        className="w-full rounded-input border border-hairline bg-canvas px-md py-sm text-body-md text-ink resize-y transition-colors duration-state-change focus:outline-none focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-label-md text-ink">Location</Label>
                      <Input value={location} onChange={e => setLocation(e.target.value)} placeholder="e.g. Chennai, India"
                        className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
                    </div>
                    <SaveRow saving={saving} onSave={() => save({ bio: bio || null, location: location || null })} onCancel={() => setEditSection(null)} />
                  </div>
                ) : (
                  <div className="space-y-2">
                    {bio
                      ? <p className="text-body-md text-muted-foreground">{bio}</p>
                      : <p className="text-body-md text-muted-foreground">Add a short bio…</p>}
                    {location && (
                      <p className="text-body-sm text-muted-foreground flex items-center gap-1.5 mt-2">
                        <MapPin className="h-3.5 w-3.5" /> {location}
                      </p>
                    )}
                    {profile?.career_status && (
                      <p className="text-body-sm text-muted-foreground mt-1">
                        Status: <span className="text-ink">{profile.career_status}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Links */}
              <div className="bg-surface rounded-card border border-hairline p-lg min-w-0">
                <SectionHeader icon={Link2} title="Links" onEdit={() => setEditSection("links")} editing={editSection === "links"} />
                {editSection === "links" ? (
                  <div className="space-y-3">
                    {[
                      { label: "LinkedIn", val: linkedinUrl, set: setLinkedinUrl, ph: "linkedin.com/in/yourname" },
                      { label: "GitHub", val: githubUrl, set: setGithubUrl, ph: "github.com/yourname" },
                      { label: "Portfolio", val: portfolioUrl, set: setPortfolioUrl, ph: "yourportfolio.com" },
                    ].map(({ label, val, set, ph }) => (
                      <div key={label} className="space-y-1">
                        <Label className="text-label-md text-ink">{label}</Label>
                        <Input value={val} onChange={e => set(e.target.value)} placeholder={ph}
                          className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2" />
                      </div>
                    ))}
                    <SaveRow saving={saving}
                      onSave={() => save({ linkedin_url: linkedinUrl || null, github_url: githubUrl || null, portfolio_url: portfolioUrl || null })}
                      onCancel={() => setEditSection(null)} />
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {linkedinUrl && <a href={linkedinUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-body-md text-ink underline underline-offset-4 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2"><Linkedin className="h-4 w-4" /> LinkedIn</a>}
                    {githubUrl && <a href={githubUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-body-md text-ink underline underline-offset-4 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2"><Github className="h-4 w-4" /> GitHub</a>}
                    {portfolioUrl && <a href={portfolioUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-body-md text-ink underline underline-offset-4 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2"><Globe className="h-4 w-4" /> Portfolio</a>}
                    {!linkedinUrl && !githubUrl && !portfolioUrl && (
                      <p className="text-body-md text-muted-foreground">Add links to stand out to employers</p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right column */}
            <div className="lg:col-span-2 space-y-5">

              {/* Skills */}
              <div className="bg-surface rounded-card border border-hairline p-lg min-w-0">
                <SectionHeader icon={Award} title="Skills" count={skills.length} onEdit={() => setEditSection("skills")} editing={editSection === "skills"} />
                {editSection === "skills" ? (
                  <div className="space-y-4">
                    <SkillDiscovery
                      narrativeText={[
                        ...experience.map(e => `${e.title} ${e.description}`),
                        ...projects.map(p => `${p.title} ${p.description} ${p.techStack}`),
                      ].join(" ")}
                      currentSkills={skills}
                      onAddSkills={async (added) => {
                        const next = [...skills, ...added];
                        setSkills(next);
                        await save({ skills: next });
                      }}
                    />
                    <div className="flex flex-wrap gap-2 min-h-8">
                      {skills.map(s => (
                        <span key={s} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-subtle text-label-md text-ink">
                          {s}
                          <button onClick={() => setSkills(p => p.filter(x => x !== s))} className="hover:text-attention transition-colors">
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                      {skills.length === 0 && <p className="text-body-sm text-muted-foreground italic">No skills yet — add from suggestions below or type your own</p>}
                    </div>

                    {domainSkills.length > 0 && (
                      <div>
                        <p className="text-label-md text-muted-foreground mb-sm">
                          Suggested for {goalPath?.emoji} {goalPath?.label}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {domainSkills.filter(s => !skills.includes(s)).slice(0, 14).map(s => (
                            <button key={s} onClick={() => addSkill(s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-dashed border-hairline text-label-md text-muted-foreground transition-colors duration-state-change hover:border-ink hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2">
                              <Plus className="h-2.5 w-2.5" /> {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Input
                          ref={skillInputRef}
                          value={skillInput}
                          onChange={e => { setSkillInput(e.target.value); updateSkillSuggestions(e.target.value); }}
                          onKeyDown={e => {
                            if (e.key === "Enter") { e.preventDefault(); if (skillInput.trim()) addSkill(skillInput); }
                            if (e.key === "Escape") { setSkillInput(""); setSkillSuggestions([]); }
                          }}
                          onBlur={() => setTimeout(() => setSkillSuggestions([]), 150)}
                          placeholder="Type any skill + Enter"
                          className="h-11 rounded-input border-hairline bg-canvas text-body-md focus:border-ink focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2"
                        />
                        {skillSuggestions.length > 0 && (
                          <div className="absolute top-full left-0 right-0 z-20 bg-surface border border-hairline shadow-lg mt-0.5">
                            {skillSuggestions.map(s => (
                              <button key={s} onMouseDown={e => { e.preventDefault(); addSkill(s); }}
                                className="w-full text-left px-md py-sm text-body-md text-ink hover:bg-surface-subtle transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-inset">
                                {s}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <Button onClick={() => { if (skillInput.trim()) addSkill(skillInput); }}
                        className="bg-ink text-white hover:brightness-110 px-4">
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>

                    <SaveRow saving={saving} onSave={() => save({ skills })} onCancel={() => setEditSection(null)} />
                  </div>
                ) : (
                  skills.length === 0 ? (
                    <p className="text-body-md text-muted-foreground">Add skills to improve your job match score</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {skills.map(s => {
                        const inDomain = domainSkills.includes(s);
                        return (
                          <span key={s} className={cn(
                            "inline-flex items-center px-2.5 py-1 rounded-full text-label-md",
                            inDomain
                              ? "bg-portal-tint text-portal-text"
                              : "bg-surface-subtle text-muted-foreground"
                          )}>
                            {s}
                          </span>
                        );
                      })}
                    </div>
                  )
                )}
              </div>

              {/* Experience */}
              <div className="bg-surface rounded-card border border-hairline p-lg min-w-0">
                <SectionHeader icon={Briefcase} title="Experience" count={experience.length} />
                <div className="space-y-4">
                  {experience.map(exp => {
                    const isEditing = editSection === `exp_${exp.id}`;
                    if (isEditing && expDraft) {
                      return (
                        <ExpForm key={exp.id} draft={expDraft} onChange={setExpDraft} saving={saving}
                          onSave={async () => {
                            const updated = experience.map(e => e.id === expDraft.id ? expDraft : e);
                            await save({ experience: updated });
                            setExperience(updated); setExpDraft(null);
                          }}
                          onDelete={async () => {
                            const updated = experience.filter(e => e.id !== exp.id);
                            await save({ experience: updated });
                            setExperience(updated); setExpDraft(null);
                          }}
                          onCancel={() => { setEditSection(null); setExpDraft(null); }}
                        />
                      );
                    }
                    return (
                      <div key={exp.id} className="border-l-2 border-hairline pl-4 group py-0.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="text-title-md text-ink">{exp.title || "Untitled"}</p>
                            <p className="text-label-md text-portal-text">{exp.company}</p>
                            {expDuration(exp) && <p className="text-body-sm text-muted-foreground mt-0.5 font-mono">{expDuration(exp)}</p>}
                            {exp.description && <p className="text-body-sm text-muted-foreground mt-1.5 leading-relaxed">{exp.description}</p>}
                          </div>
                          <button onClick={() => { setExpDraft({ ...exp }); setEditSection(`exp_${exp.id}`); }}
                            className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-portal-text transition-all shrink-0">
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {editSection === "experience_new" && expDraft ? (
                    <ExpForm draft={expDraft} onChange={setExpDraft} saving={saving}
                      onSave={async () => {
                        const updated = [...experience, expDraft];
                        await save({ experience: updated });
                        setExperience(updated); setExpDraft(null);
                      }}
                      onDelete={null}
                      onCancel={() => { setEditSection(null); setExpDraft(null); }}
                    />
                  ) : (
                    <button
                      onClick={() => {
                        setExpDraft({ id: genId(), title: "", company: "", startMonth: "", startYear: "", endMonth: "", endYear: "", current: false, description: "" });
                        setEditSection("experience_new");
                      }}
                      className="inline-flex items-center gap-2 mt-1 text-label-md text-muted-foreground hover:text-ink transition-colors duration-state-change rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2">
                      <Plus className="h-3.5 w-3.5" /> Add Experience
                    </button>
                  )}
                </div>
              </div>

              {/* Education */}
              <div className="bg-surface rounded-card border border-hairline p-lg min-w-0">
                <SectionHeader icon={GraduationCap} title="Education" count={education.length} />
                <div className="space-y-4">
                  {education.map(edu => {
                    const isEditing = editSection === `edu_${edu.id}`;
                    if (isEditing && eduDraft) {
                      return (
                        <EduForm key={edu.id} draft={eduDraft} onChange={setEduDraft} saving={saving}
                          onSave={async () => {
                            const updated = education.map(e => e.id === eduDraft.id ? eduDraft : e);
                            await save({ education: updated });
                            setEducation(updated); setEduDraft(null);
                          }}
                          onDelete={async () => {
                            const updated = education.filter(e => e.id !== edu.id);
                            await save({ education: updated });
                            setEducation(updated); setEduDraft(null);
                          }}
                          onCancel={() => { setEditSection(null); setEduDraft(null); }}
                        />
                      );
                    }
                    return (
                      <div key={edu.id} className="border-l-2 border-hairline pl-4 group py-0.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="text-title-md text-ink">
                              {edu.degree}{edu.fieldOfStudy ? ` — ${edu.fieldOfStudy}` : ""}
                            </p>
                            <p className="text-label-md text-portal-text">{edu.institution}</p>
                            {(edu.startYear || edu.endYear) && (
                              <p className="text-body-sm text-muted-foreground mt-0.5 font-mono">
                                {[edu.startYear, edu.endYear].filter(Boolean).join(" – ")}
                              </p>
                            )}
                          </div>
                          <button onClick={() => { setEduDraft({ ...edu }); setEditSection(`edu_${edu.id}`); }}
                            className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-portal-text transition-all shrink-0">
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {editSection === "education_new" && eduDraft ? (
                    <EduForm draft={eduDraft} onChange={setEduDraft} saving={saving}
                      onSave={async () => {
                        const updated = [...education, eduDraft];
                        await save({ education: updated });
                        setEducation(updated); setEduDraft(null);
                      }}
                      onDelete={null}
                      onCancel={() => { setEditSection(null); setEduDraft(null); }}
                    />
                  ) : (
                    <button
                      onClick={() => {
                        setEduDraft({ id: genId(), degree: "", fieldOfStudy: "", institution: "", startYear: "", endYear: "" });
                        setEditSection("education_new");
                      }}
                      className="inline-flex items-center gap-2 mt-1 text-label-md text-muted-foreground hover:text-ink transition-colors duration-state-change rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2">
                      <Plus className="h-3.5 w-3.5" /> Add Education
                    </button>
                  )}
                </div>
              </div>

              {/* Projects */}
              <div className="bg-surface rounded-card border border-hairline p-lg min-w-0">
                <SectionHeader icon={FolderOpen} title="Projects" count={projects.length} />
                <div className="space-y-4">
                  {projects.map(proj => {
                    const isEditing = editSection === `proj_${proj.id}`;
                    if (isEditing && projDraft) {
                      return (
                        <ProjectForm key={proj.id} draft={projDraft} onChange={setProjDraft} saving={saving}
                          onSave={async () => {
                            const updated = projects.map(p => p.id === projDraft.id ? projDraft : p);
                            await save({ projects: updated.map(p => ({ ...p, techStack: p.techStack.split(",").map(s => s.trim()).filter(Boolean) })) });
                            setProjects(updated); setProjDraft(null);
                          }}
                          onDelete={async () => {
                            const updated = projects.filter(p => p.id !== proj.id);
                            await save({ projects: updated.map(p => ({ ...p, techStack: p.techStack.split(",").map(s => s.trim()).filter(Boolean) })) });
                            setProjects(updated); setProjDraft(null);
                          }}
                          onCancel={() => { setEditSection(null); setProjDraft(null); }}
                        />
                      );
                    }
                    const stack = proj.techStack ? proj.techStack.split(",").map(s => s.trim()).filter(Boolean) : [];
                    return (
                      <div key={proj.id} className="border-l-2 border-hairline pl-4 group py-0.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-0.5">
                              <p className="text-title-md text-ink">{proj.title}</p>
                              {proj.url && (
                                <a href={proj.url} target="_blank" rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-label-md text-ink underline underline-offset-4 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2">
                                  <Globe className="h-3 w-3" /> Live
                                </a>
                              )}
                              {proj.githubUrl && (
                                <a href={proj.githubUrl} target="_blank" rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-label-md text-ink underline underline-offset-4 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2">
                                  <Github className="h-3 w-3" /> GitHub
                                </a>
                              )}
                            </div>
                            {proj.description && <p className="text-body-sm text-muted-foreground leading-relaxed mb-2">{proj.description}</p>}
                            {stack.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {stack.map(t => (
                                  <span key={t} className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-subtle text-body-sm text-muted-foreground">{t}</span>
                                ))}
                              </div>
                            )}
                          </div>
                          <button onClick={() => { setProjDraft({ ...proj }); setEditSection(`proj_${proj.id}`); }}
                            className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-portal-text transition-all shrink-0">
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {editSection === "project_new" && projDraft ? (
                    <ProjectForm draft={projDraft} onChange={setProjDraft} saving={saving}
                      onSave={async () => {
                        const updated = [...projects, projDraft];
                        await save({ projects: updated.map(p => ({ ...p, techStack: p.techStack.split(",").map(s => s.trim()).filter(Boolean) })) });
                        setProjects(updated); setProjDraft(null);
                      }}
                      onDelete={null}
                      onCancel={() => { setEditSection(null); setProjDraft(null); }}
                    />
                  ) : (
                    <button
                      onClick={() => {
                        setProjDraft({ id: genId(), title: "", description: "", techStack: "", url: "", githubUrl: "" });
                        setEditSection("project_new");
                      }}
                      className="inline-flex items-center gap-2 mt-1 text-label-md text-muted-foreground hover:text-ink transition-colors duration-state-change rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2">
                      <Plus className="h-3.5 w-3.5" /> Add Project
                    </button>
                  )}
                </div>
              </div>

              {/* Certifications */}
              <div className="bg-surface rounded-card border border-hairline p-lg min-w-0">
                <SectionHeader icon={BadgeCheck} title="Certifications" count={certifications.length} />
                <div className="space-y-4">
                  {certifications.map(cert => {
                    const isEditing = editSection === `cert_${cert.id}`;
                    if (isEditing && certDraft) {
                      return (
                        <CertForm key={cert.id} draft={certDraft} onChange={setCertDraft} saving={saving}
                          profileName={fullName || null}
                          pendingFile={pendingFile}
                          docAnalysis={pendingAnalysis}
                          analyzing={analyzingDoc}
                          onFileSelect={handleCertFileSelect}
                          onFileRemove={handleCertFileRemove}
                          onSave={async () => {
                            const withDoc = await commitCertDocument(certDraft);
                            const updated = certifications.map(c => c.id === withDoc.id ? withDoc : c);
                            await save({ certifications: updated });
                            setCertifications(updated); clearCertDraftState();
                          }}
                          onDelete={async () => {
                            if (cert.filePath) await deleteCertificateFile(cert.filePath);
                            if (user) await removeDocumentAnalysis(user.id, cert.id);
                            const updated = certifications.filter(c => c.id !== cert.id);
                            await save({ certifications: updated });
                            setCertifications(updated); clearCertDraftState();
                          }}
                          onCancel={() => { setEditSection(null); clearCertDraftState(); }}
                        />
                      );
                    }
                    const certIssuer = getIssuer(cert.issuer);
                    const certKey = cacheKey(cert.issuer, cert.credentialId);
                    const result = verifications[certKey];
                    const badgeState: BadgeState = verifying.has(certKey)
                      ? "checking"
                      : result?.status ?? (certIssuer?.supportsAutoVerify ? "unchecked" : "unsupported");
                    return (
                      <div key={cert.id} className="border-l-2 border-hairline pl-4 group py-0.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="text-title-md text-ink">{cert.name}</p>
                            <p className="text-label-md text-portal-text">{cert.issuer}</p>
                            <div className="flex items-center gap-3 mt-0.5 text-body-sm text-muted-foreground font-mono">
                              {cert.issueDate && <span>Issued {cert.issueDate}</span>}
                              {cert.credentialId && <span>ID: {cert.credentialId}</span>}
                            </div>
                            {cert.credentialId && (
                              <CertificateVerificationBadge
                                state={badgeState}
                                message={result?.message}
                                manualUrl={manualVerifyUrl(cert.issuer, cert.credentialId)}
                                issuerLabel={certIssuer?.label ?? cert.issuer}
                                onRecheck={certIssuer?.supportsAutoVerify ? () => recheckCertificate(cert) : undefined}
                              />
                            )}

                            {/* Combined trust level — what the issuer said AND
                                what the uploaded document showed. Suppressed
                                when it would only restate the verification
                                badge above: issuer confirmation is the sole
                                route to "verified", so the two agree exactly. */}
                            {(result || certDocs[cert.id]) && (() => {
                              const trust = assessCredentialTrust(
                                result?.status ?? null,
                                certDocs[cert.id]?.consistency ?? null,
                              );
                              if (trust.level === "verified") return null;
                              return (
                                <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                                  <span className={cn(
                                    "inline-flex items-center px-2 py-0.5 rounded-full text-body-sm",
                                    trust.level === "verified"     ? "bg-ink text-surface" :
                                    trust.level === "corroborated" ? "bg-surface-subtle text-ink" :
                                    trust.level === "disputed"     ? "bg-attention-bg text-attention" :
                                                                     "bg-surface-subtle text-muted-foreground",
                                  )}>
                                    {trust.label}
                                  </span>
                                  <span className="text-[11px] text-muted-foreground">{trust.detail}</span>
                                </div>
                              );
                            })()}

                            {cert.filePath && (
                              <button
                                onClick={() => viewCertificate(cert.filePath!)}
                                className="mt-1.5 inline-flex items-center gap-1 text-body-sm text-muted-foreground hover:text-portal-text transition-colors"
                              >
                                <FileText className="h-3 w-3" /> {cert.fileName ?? "View certificate"}
                              </button>
                            )}
                          </div>
                          <button onClick={() => openCertForEdit(cert)}
                            className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-portal-text transition-all shrink-0">
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {editSection === "cert_new" && certDraft ? (
                    <CertForm draft={certDraft} onChange={setCertDraft} saving={saving}
                      profileName={fullName || null}
                      pendingFile={pendingFile}
                      docAnalysis={pendingAnalysis}
                      analyzing={analyzingDoc}
                      onFileSelect={handleCertFileSelect}
                      onFileRemove={handleCertFileRemove}
                      onSave={async () => {
                        const withDoc = await commitCertDocument(certDraft);
                        const updated = [...certifications, withDoc];
                        await save({ certifications: updated });
                        setCertifications(updated); clearCertDraftState();
                      }}
                      onDelete={null}
                      onCancel={() => { setEditSection(null); clearCertDraftState(); }}
                    />
                  ) : (
                    <button
                      onClick={() => {
                        setCertDraft({ id: genId(), name: "", issuer: "", credentialId: "", issueDate: "", expiryDate: "" });
                        setEditSection("cert_new");
                      }}
                      className="inline-flex items-center gap-2 mt-1 text-label-md text-muted-foreground hover:text-ink transition-colors duration-state-change rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2">
                      <Plus className="h-3.5 w-3.5" /> Add Certification
                    </button>
                  )}
                </div>
              </div>

            </div>
          </div>
        </div>
  </StudentLayout>
  );
}
