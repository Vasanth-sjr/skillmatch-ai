// Posting management: create, edit, pause and delete the employer's own
// job postings, and jump from each to its applicants.

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/hr/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/hooks/use-toast";
import { CAREER_PATHS, CareerPathKey } from "@/data/careerPaths";
import { SKILL_POOLS } from "@/data/skillPools";
import {
  MapPin, Clock, Users, Plus, Search,
  X, ToggleLeft, ToggleRight, Pencil, Trash2, FileText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader, Card, Tag, Select } from "@/components/ds/Primitives";
import { EmptyState, SkeletonBlock, LoadingRegion } from "@/components/ds/States";
import { pluralize } from "@/lib/design/presentation";

// ─── Constants ────────────────────────────────────────────────────────────────

const JOB_TYPES = ["Full-time", "Part-time", "Internship", "Contract", "Freelance"];
const EXPERIENCE_LEVELS = ["Fresher (0 yrs)", "Junior (1–2 yrs)", "Mid-level (3–5 yrs)", "Senior (5–8 yrs)", "Lead / Principal (8+ yrs)"];
const WORK_MODES = ["On-site", "Hybrid", "Remote"];
const SALARY_RANGES = [
  "Under ₹3 LPA", "₹3–5 LPA", "₹5–8 LPA", "₹8–12 LPA",
  "₹12–18 LPA", "₹18–25 LPA", "₹25–35 LPA", "₹35+ LPA",
  "Under ₹10K/mo", "₹10K–20K/mo", "₹20K–40K/mo", "₹40K+/mo",
  "Negotiable",
];

const asOptions = (values: string[]) => values.map(v => ({ value: v, label: v }));

// ─── Types ────────────────────────────────────────────────────────────────────

interface JobPosting {
  id: string;
  employer_id: string;
  title: string;
  description: string | null;
  required_skills: string[];
  location: string | null;
  salary_range: string | null;
  job_type: string;
  experience_level: string | null;
  work_mode: string | null;
  career_domain: string | null;
  is_active: boolean;
  created_at: string;
  _app_count?: number;
}

const emptyForm = {
  title: "",
  description: "",
  career_domain: "" as CareerPathKey | "",
  job_type: "Full-time",
  experience_level: "",
  work_mode: "On-site",
  location: "",
  salary_range: "",
  required_skills: [] as string[],
};

function relativeDate(iso: string) {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "—";
  const days = Math.floor((Date.now() - t) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function getDescriptionTemplate(domain: CareerPathKey | "", jobType: string, title: string): string {
  const path = domain ? CAREER_PATHS[domain] : null;
  const roleLabel = title.trim() || (path?.label ?? "Professional");
  const skills = path?.coreSkills.slice(0, 3).join(", ") ?? "Relevant technical skills";
  const expLine = jobType === "Internship"
    ? "Currently pursuing or recently completed a relevant degree"
    : "2+ years of relevant hands-on experience";

  return `We are looking for a talented ${roleLabel} to join our growing team.

Responsibilities:
- [Key responsibility 1]
- [Key responsibility 2]
- [Key responsibility 3]
- Collaborate effectively with cross-functional teams

Requirements:
- Strong proficiency in ${skills}
- ${expLine}
- Strong problem-solving and communication skills

What we offer:
- Competitive salary and performance bonuses
- ${jobType === "Remote" ? "Fully remote" : "Flexible"} work environment
- Mentorship, growth, and learning opportunities`;
}

/** A labelled form field. One definition, so the four columns line up. */
function Field({
  label,
  children,
  className,
  htmlFor,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={cn("space-y-1.5 min-w-0", className)}>
      <Label htmlFor={htmlFor} className="text-label-md text-ink">{label}</Label>
      {children}
    </div>
  );
}

const inputClass = "h-10 rounded-input border-hairline bg-surface";

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Jobs() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [skillInput, setSkillInput] = useState("");
  const [skillSuggestions, setSkillSuggestions] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const domainSkills = form.career_domain ? (SKILL_POOLS[form.career_domain as CareerPathKey] ?? []) : [];

  const fetchJobs = async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await (supabase as any)
      .from("job_postings")
      .select("*, applications(id)")
      .eq("employer_id", user.id)
      .order("created_at", { ascending: false });
    if (!error && data) {
      setJobs(data.map((j: any) => ({ ...j, _app_count: j.applications?.length ?? 0 })));
    }
    setLoading(false);
  };

  useEffect(() => { fetchJobs(); }, [user]);

  const openCreate = () => {
    setEditId(null);
    setForm(emptyForm);
    setSkillInput("");
    setSkillSuggestions([]);
    setShowForm(true);
  };

  const openEdit = (job: JobPosting) => {
    setEditId(job.id);
    setForm({
      title: job.title,
      description: job.description ?? "",
      career_domain: (job.career_domain as CareerPathKey) ?? "",
      job_type: job.job_type,
      experience_level: job.experience_level ?? "",
      work_mode: job.work_mode ?? "On-site",
      location: job.location ?? "",
      salary_range: job.salary_range ?? "",
      required_skills: job.required_skills ?? [],
    });
    setSkillInput("");
    setSkillSuggestions([]);
    setShowForm(true);
  };

  const updateSkillSuggestions = (input: string) => {
    if (!input.trim()) { setSkillSuggestions([]); return; }
    const q = input.toLowerCase();
    const pool = [...domainSkills, ...Object.values(SKILL_POOLS).flat()];
    const unique = Array.from(new Set(pool));
    setSkillSuggestions(
      unique.filter(s => s.toLowerCase().includes(q) && !form.required_skills.includes(s)).slice(0, 8)
    );
  };

  const addSkill = (s: string) => {
    const t = s.trim();
    if (t && !form.required_skills.includes(t)) {
      setForm(f => ({ ...f, required_skills: [...f.required_skills, t] }));
    }
    setSkillInput(""); setSkillSuggestions([]);
  };

  const removeSkill = (s: string) =>
    setForm(f => ({ ...f, required_skills: f.required_skills.filter(x => x !== s) }));

  const handleSubmit = async () => {
    if (!form.title.trim() || !user) return;
    setSubmitting(true);
    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      career_domain: form.career_domain || null,
      job_type: form.job_type,
      experience_level: form.experience_level || null,
      work_mode: form.work_mode || null,
      location: form.location.trim() || null,
      salary_range: form.salary_range || null,
      required_skills: form.required_skills,
      updated_at: new Date().toISOString(),
    };
    if (editId) {
      const { error } = await (supabase as any).from("job_postings").update(payload).eq("id", editId);
      if (error) toast({ title: "Update failed", description: error.message, variant: "destructive" });
      else toast({ title: "Posting updated" });
    } else {
      const { error } = await (supabase as any).from("job_postings").insert({ ...payload, employer_id: user.id });
      if (error) toast({ title: "Post failed", description: error.message, variant: "destructive" });
      else toast({ title: "Posting published", description: "Candidates can apply to it now." });
    }
    setSubmitting(false);
    setShowForm(false);
    fetchJobs();
  };

  const toggleActive = async (job: JobPosting) => {
    await (supabase as any).from("job_postings").update({ is_active: !job.is_active }).eq("id", job.id);
    setJobs(prev => prev.map(j => j.id === job.id ? { ...j, is_active: !j.is_active } : j));
  };

  const deleteJob = async (job: JobPosting) => {
    // The old prompt was "Delete this job posting?", which told the
    // employer neither which posting nor what else goes with it.
    const applicants = job._app_count ?? 0;
    const warning = applicants > 0
      ? `\n\n${pluralize(applicants, "application")} sits against it and will go too.`
      : "";
    if (!confirm(`Delete "${job.title}"?${warning}\n\nThis cannot be undone.`)) return;
    await (supabase as any).from("job_postings").delete().eq("id", job.id);
    setJobs(prev => prev.filter(j => j.id !== job.id));
    toast({ title: "Posting deleted" });
  };

  const filtered = jobs.filter(j =>
    j.title.toLowerCase().includes(search.toLowerCase()) ||
    (j.location ?? "").toLowerCase().includes(search.toLowerCase())
  );

  const domainLabel = (key: string | null) =>
    key && CAREER_PATHS[key as CareerPathKey] ? CAREER_PATHS[key as CareerPathKey].label : null;

  const activeCount = jobs.filter(j => j.is_active).length;

  return (
    <DashboardLayout>
      <PageHeader
        title="Job postings"
        subtitle={
          loading
            ? undefined
            : jobs.length === 0
              ? "Nothing posted yet"
              : `${pluralize(activeCount, "posting")} open of ${jobs.length}`
        }
        actions={
          <Button onClick={openCreate} className="gap-2">
            <Plus aria-hidden="true" className="h-4 w-4" /> Post a job
          </Button>
        }
      />

      <div className="space-y-md">
        {/* ── Create / edit ────────────────────────────────────────── */}
        {showForm && (
          <Card className="space-y-lg border-ink">
            <div className="flex items-center justify-between gap-md">
              <h2 className="text-section-title text-ink">
                {editId ? "Edit posting" : "Post a job"}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label="Close the form"
                className="text-muted-foreground hover:text-ink rounded-full p-1 transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-md">
              <Field label="Job title" htmlFor="job-title" className="sm:col-span-2">
                <Input
                  id="job-title"
                  placeholder="e.g. Senior Backend Developer"
                  value={form.title}
                  onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  className={inputClass}
                />
                <p className="text-body-sm text-muted-foreground">Required.</p>
              </Field>

              <Field label="Career domain">
                <Select
                  label="Career domain"
                  value={form.career_domain}
                  onChange={v => setForm(f => ({ ...f, career_domain: v as CareerPathKey | "" }))}
                  options={[
                    { value: "", label: "Not specified" },
                    ...Object.values(CAREER_PATHS).map(p => ({ value: p.key, label: p.label })),
                  ]}
                />
              </Field>

              <Field label="Job type">
                <Select
                  label="Job type"
                  value={form.job_type}
                  onChange={v => setForm(f => ({ ...f, job_type: v }))}
                  options={asOptions(JOB_TYPES)}
                />
              </Field>

              <Field label="Experience level">
                <Select
                  label="Experience level"
                  value={form.experience_level}
                  onChange={v => setForm(f => ({ ...f, experience_level: v }))}
                  options={[{ value: "", label: "Any level" }, ...asOptions(EXPERIENCE_LEVELS)]}
                />
              </Field>

              <Field label="Work mode">
                <Select
                  label="Work mode"
                  value={form.work_mode}
                  onChange={v => setForm(f => ({ ...f, work_mode: v }))}
                  options={asOptions(WORK_MODES)}
                />
              </Field>

              <Field label="Location" htmlFor="job-location">
                <Input
                  id="job-location"
                  placeholder="e.g. Bangalore, India"
                  value={form.location}
                  onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
                  className={inputClass}
                />
              </Field>

              <Field label="Salary or stipend">
                <Select
                  label="Salary or stipend"
                  value={form.salary_range}
                  onChange={v => setForm(f => ({ ...f, salary_range: v }))}
                  options={[{ value: "", label: "Not stated" }, ...asOptions(SALARY_RANGES)]}
                />
              </Field>

              {/* ── Required skills ───────────────────────────────── */}
              <Field label="Required skills" htmlFor="skill-input" className="sm:col-span-2">
                {domainSkills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-sm">
                    {domainSkills.filter(s => !form.required_skills.includes(s)).slice(0, 10).map(s => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => addSkill(s)}
                        className={cn(
                          "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-label-md",
                          "border border-dashed border-hairline text-muted-foreground",
                          "hover:border-ink hover:text-ink transition-colors duration-state-change",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]",
                        )}
                      >
                        <Plus aria-hidden="true" className="h-2.5 w-2.5" /> {s}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex gap-sm">
                  <div className="relative flex-1 min-w-0">
                    <Input
                      id="skill-input"
                      placeholder="Type a skill, then press Enter"
                      value={skillInput}
                      onChange={e => { setSkillInput(e.target.value); updateSkillSuggestions(e.target.value); }}
                      onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (skillInput.trim()) addSkill(skillInput); } }}
                      onBlur={() => setTimeout(() => setSkillSuggestions([]), 150)}
                      className={inputClass}
                      role="combobox"
                      aria-expanded={skillSuggestions.length > 0}
                      aria-autocomplete="list"
                    />
                    {skillSuggestions.length > 0 && (
                      <ul className="absolute top-full left-0 right-0 z-popover mt-1 overflow-hidden rounded-input border border-hairline bg-surface shadow-lg">
                        {skillSuggestions.map(s => (
                          <li key={s}>
                            <button
                              type="button"
                              onMouseDown={e => { e.preventDefault(); addSkill(s); }}
                              className="w-full text-left px-3 py-2 text-body-md text-ink hover:bg-surface-subtle transition-colors duration-state-change"
                            >
                              {s}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <Button
                    type="button"
                    onClick={() => { if (skillInput.trim()) addSkill(skillInput); }}
                    aria-label="Add this skill"
                    className="px-4 shrink-0"
                  >
                    <Plus aria-hidden="true" className="h-4 w-4" />
                  </Button>
                </div>

                {form.required_skills.length > 0 && (
                  <ul className="flex flex-wrap gap-2 mt-sm">
                    {form.required_skills.map(s => (
                      <li key={s}>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-portal-tint text-label-md text-ink">
                          {s}
                          <button
                            type="button"
                            onClick={() => removeSkill(s)}
                            aria-label={`Remove ${s}`}
                            className="hover:text-attention transition-colors duration-state-change"
                          >
                            <X aria-hidden="true" className="h-3 w-3" />
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Field>

              {/* ── Description ───────────────────────────────────── */}
              <div className="sm:col-span-2 space-y-1.5">
                <div className="flex items-center justify-between gap-sm flex-wrap">
                  <Label htmlFor="job-description" className="text-label-md text-ink">
                    Job description
                  </Label>
                  <button
                    type="button"
                    onClick={() => setForm(f => ({ ...f, description: getDescriptionTemplate(f.career_domain, f.job_type, f.title) }))}
                    className="inline-flex items-center gap-1.5 text-label-md text-ink underline underline-offset-4"
                  >
                    <FileText aria-hidden="true" className="h-3.5 w-3.5" /> Insert a template
                  </button>
                </div>
                <textarea
                  id="job-description"
                  rows={6}
                  placeholder="Describe the role, the responsibilities, and what you are looking for."
                  value={form.description}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  className={cn(
                    "w-full rounded-input border border-hairline bg-surface px-3 py-2 text-body-md text-ink resize-y",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]",
                  )}
                />
              </div>
            </div>

            <div className="flex justify-end gap-sm pt-md border-t border-hairline">
              <Button variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button onClick={handleSubmit} disabled={submitting || !form.title.trim()}>
                {submitting ? "Saving…" : editId ? "Save changes" : "Publish posting"}
              </Button>
            </div>
          </Card>
        )}

        {/* ── Search ──────────────────────────────────────────────── */}
        {(jobs.length > 0 || loading) && (
          <div className="relative">
            <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              aria-label="Search your postings"
              placeholder="Search by title or location"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className={cn(inputClass, "pl-9")}
            />
          </div>
        )}

        {/* ── Postings ────────────────────────────────────────────── */}
        {loading ? (
          <LoadingRegion label="Loading your postings">
            <div className="space-y-sm">
              {[0, 1, 2].map(i => <SkeletonBlock key={i} className="h-32 w-full rounded-card" />)}
            </div>
          </LoadingRegion>
        ) : filtered.length === 0 ? (
          <Card>
            <EmptyState
              title={search ? "No postings match that search" : "No postings yet"}
              description={
                search
                  ? "Try a shorter search, or clear it to see everything."
                  : "A posting is what candidates apply to, and what their fit score is measured against."
              }
              action={
                search
                  ? <Button variant="outline" onClick={() => setSearch("")}>Clear search</Button>
                  : <Button onClick={openCreate}>Post your first job</Button>
              }
            />
          </Card>
        ) : (
          <ul className="space-y-sm">
            {filtered.map(job => (
              <li key={job.id}>
                <Card className={cn(!job.is_active && "opacity-70")}>
                  <div className="flex items-start justify-between gap-md flex-wrap">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-sm flex-wrap">
                        <h2 className="text-title-lg text-ink">{job.title}</h2>
                        <span className={cn(
                          "px-2.5 py-0.5 rounded-full text-label-md",
                          job.is_active ? "bg-portal-tint text-ink" : "bg-surface-subtle text-muted-foreground",
                        )}>
                          {job.is_active ? "Open" : "Paused"}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap gap-x-lg gap-y-1 text-body-sm text-muted-foreground">
                        {job.career_domain && <span className="text-portal-text">{domainLabel(job.career_domain)}</span>}
                        {job.location && (
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin aria-hidden="true" className="h-3.5 w-3.5" />{job.location}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1.5">
                          <Clock aria-hidden="true" className="h-3.5 w-3.5" />{job.job_type}
                        </span>
                        {job.experience_level && <span>{job.experience_level}</span>}
                        {job.salary_range && (
                          <span className="font-mono text-mono-score text-ink">{job.salary_range}</span>
                        )}
                      </div>

                      {(job.work_mode || job.required_skills?.length > 0) && (
                        <div className="mt-sm flex flex-wrap gap-1.5">
                          {job.work_mode && job.work_mode !== "On-site" && <Tag>{job.work_mode}</Tag>}
                          {job.required_skills?.map(s => <Tag key={s}>{s}</Tag>)}
                        </div>
                      )}

                      {job.description && (
                        <p className="mt-sm text-body-md text-muted-foreground line-clamp-2">{job.description}</p>
                      )}
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="inline-flex items-center gap-1.5 text-body-sm text-muted-foreground">
                        <Users aria-hidden="true" className="h-3.5 w-3.5" />
                        <span className="font-mono text-mono-score tabular-nums text-ink">{job._app_count ?? 0}</span>
                        {(job._app_count ?? 0) === 1 ? "applicant" : "applicants"}
                      </p>
                      <p className="mt-0.5 font-mono text-mono-score text-muted-foreground">
                        {relativeDate(job.created_at)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-md pt-md border-t border-hairline flex items-center justify-between gap-md flex-wrap">
                    <button
                      type="button"
                      onClick={() => navigate(`/hr/candidates?job=${job.id}`)}
                      className="text-label-md text-ink underline underline-offset-4"
                    >
                      View {pluralize(job._app_count ?? 0, "applicant")}
                    </button>

                    <div className="flex items-center gap-lg">
                      <button
                        type="button"
                        onClick={() => toggleActive(job)}
                        className="inline-flex items-center gap-1.5 text-label-md text-muted-foreground hover:text-ink transition-colors duration-state-change"
                      >
                        {job.is_active
                          ? <><ToggleRight aria-hidden="true" className="h-4 w-4 text-ink" /> Pause</>
                          : <><ToggleLeft aria-hidden="true" className="h-4 w-4" /> Reopen</>}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(job)}
                        className="inline-flex items-center gap-1.5 text-label-md text-muted-foreground hover:text-ink transition-colors duration-state-change"
                      >
                        <Pencil aria-hidden="true" className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteJob(job)}
                        className="inline-flex items-center gap-1.5 text-label-md text-muted-foreground hover:text-attention transition-colors duration-state-change"
                      >
                        <Trash2 aria-hidden="true" className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DashboardLayout>
  );
}
