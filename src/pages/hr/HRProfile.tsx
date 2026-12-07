import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/hr/DashboardLayout";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Building2, User, Globe, Edit3, Check, MapPin, Mail } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader, Card, Select } from "@/components/ds/Primitives";
import { initials as toInitials } from "@/lib/design/presentation";

// ─── Constants ────────────────────────────────────────────────────────────────

const INDUSTRIES = [
  "Technology / Software", "Fintech", "E-commerce", "Healthcare / MedTech", "EdTech",
  "SaaS / B2B", "Gaming", "Media & Entertainment", "Consulting", "Manufacturing",
  "Logistics / Supply Chain", "Cybersecurity", "AI / ML", "Blockchain / Web3", "Other",
];
const COMPANY_SIZES = ["1–10", "11–50", "51–200", "201–500", "501–1000", "1000+"];

// ─── Section header ───────────────────────────────────────────────────────────

function SectionHeader({ icon: Icon, title, onEdit, editing }: {
  icon: React.ElementType; title: string; onEdit?: () => void; editing?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-md mb-md">
      <h2 className="text-title-lg text-ink flex items-center gap-2">
        <Icon aria-hidden="true" className="h-4 w-4 text-portal-text" />
        {title}
      </h2>
      {onEdit && !editing && (
        <button
          type="button"
          onClick={onEdit}
          className={cn(
            "inline-flex items-center gap-1 text-label-md text-muted-foreground hover:text-ink",
            "transition-colors duration-state-change rounded-cta",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
          )}
        >
          <Edit3 aria-hidden="true" className="h-3.5 w-3.5" /> Edit {title.toLowerCase()}
        </button>
      )}
    </div>
  );
}

/** One field, so the two-column grid lines up across both sections. */
function Field({ label, children, className }: {
  label: string; children: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn("space-y-1.5 min-w-0", className)}>
      <Label className="text-label-md text-ink">{label}</Label>
      {children}
    </div>
  );
}

/** A read-only fact. "Not set" rather than an empty line. */
function Fact({ label, value, className }: {
  label: string; value: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="text-label-md text-muted-foreground mb-1">{label}</p>
      <div className="text-body-md text-ink [overflow-wrap:anywhere]">
        {value ?? <span className="text-muted-foreground">Not set</span>}
      </div>
    </div>
  );
}

const inputClass = "h-10 rounded-input border-hairline bg-surface";
const textareaClass = "w-full rounded-input border border-hairline bg-surface px-3 py-2 text-body-md text-ink resize-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]";

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function HRProfile() {
  const { user, profile, refreshProfile } = useAuth();
  const { toast } = useToast();

  // Personal
  const [fullName, setFullName] = useState("");
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [location, setLocation] = useState("");

  // Company
  const [companyName, setCompanyName] = useState("");
  const [companyIndustry, setCompanyIndustry] = useState("");
  const [companySize, setCompanySize] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [companyDescription, setCompanyDescription] = useState("");

  const [editSection, setEditSection] = useState<"personal" | "company" | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name ?? "");
    setHeadline(profile.headline ?? "");
    setBio(profile.bio ?? "");
    setLocation(profile.location ?? "");
    setCompanyName(profile.company_name ?? "");
    setCompanyIndustry(profile.company_industry ?? "");
    setCompanySize(profile.company_size ?? "");
    setCompanyWebsite(profile.company_website ?? "");
    setCompanyDescription(profile.company_description ?? "");
  }, [profile]);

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
      toast({ title: "Profile updated!" });
      setEditSection(null);
    }
  };

  const avatarInitials = toInitials(fullName || user?.email || "Hiring");
  const hasCompany = !!companyName;

  return (
    <DashboardLayout>
      <div className="max-w-3xl">
        <PageHeader
          title="My profile"
          subtitle="What candidates see about you and your company"
        />

        <div className="space-y-md">
          {/* ── Identity ───────────────────────────────────────────── */}
          <Card className="flex items-start gap-md flex-wrap">
            <span
              aria-hidden="true"
              className="shrink-0 inline-flex items-center justify-center h-16 w-16 rounded-full bg-surface-subtle text-section-title text-ink"
            >
              {avatarInitials}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-section-title text-ink">
                {fullName || <span className="text-muted-foreground">No name set</span>}
              </p>
              {headline && <p className="mt-0.5 text-body-md text-muted-foreground">{headline}</p>}
              <p className="mt-1 font-mono text-mono-score text-muted-foreground flex items-center gap-1.5 min-w-0">
                <Mail aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{user?.email}</span>
              </p>
            </div>
            {hasCompany && (
              <div className="shrink-0 text-right">
                <p className="text-title-md text-ink">{companyName}</p>
                {companyIndustry && <p className="mt-0.5 text-body-sm text-muted-foreground">{companyIndustry}</p>}
                {companySize && <p className="text-body-sm text-muted-foreground">{companySize} employees</p>}
              </div>
            )}
          </Card>

        {/* Company info */}
        <Card>
          <SectionHeader icon={Building2} title="Company" onEdit={() => setEditSection("company")} editing={editSection === "company"} />

          {editSection === "company" ? (
            <div className="space-y-md">
              <div className="grid sm:grid-cols-2 gap-md">
                <Field label="Company name">
                  <Input value={companyName} onChange={e => setCompanyName(e.target.value)} placeholder="e.g. Acme Technologies" className={inputClass} />
                  <p className="text-body-sm text-muted-foreground">Required.</p>
                </Field>
                <Field label="Industry">
                  <Select
                    label="Industry"
                    value={companyIndustry}
                    onChange={setCompanyIndustry}
                    options={[{ value: "", label: "Not stated" }, ...INDUSTRIES.map(i => ({ value: i, label: i }))]}
                  />
                </Field>
                <Field label="Company size">
                  <Select
                    label="Company size"
                    value={companySize}
                    onChange={setCompanySize}
                    options={[{ value: "", label: "Not stated" }, ...COMPANY_SIZES.map(c => ({ value: c, label: `${c} employees` }))]}
                  />
                </Field>
                <Field label="Website">
                  <Input value={companyWebsite} onChange={e => setCompanyWebsite(e.target.value)} placeholder="https://yourcompany.com" className={inputClass} />
                </Field>
                <Field label="What your company does" className="sm:col-span-2">
                  <textarea rows={4} value={companyDescription} onChange={e => setCompanyDescription(e.target.value)}
                    placeholder="What the company does, what the culture is like, and why someone would want to work there."
                    className={textareaClass} />
                </Field>
              </div>
              <div className="flex gap-sm pt-md border-t border-hairline">
                <Button onClick={() => save({
                  company_name: companyName.trim() || null,
                  company_industry: companyIndustry || null,
                  company_size: companySize || null,
                  company_website: companyWebsite.trim() || null,
                  company_description: companyDescription.trim() || null,
                })} disabled={saving || !companyName.trim()} className="gap-1.5">
                  {saving ? "Saving…" : <><Check aria-hidden="true" className="h-4 w-4" />Save company</>}
                </Button>
                <Button variant="ghost" onClick={() => setEditSection(null)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-md">
              {hasCompany ? (
                <>
                  <div className="grid sm:grid-cols-2 gap-md">
                    <Fact label="Company" value={companyName} />
                    <Fact label="Industry" value={companyIndustry || null} />
                    <Fact label="Team size" value={companySize ? `${companySize} employees` : null} />
                    <Fact
                      label="Website"
                      value={companyWebsite ? (
                        <a href={companyWebsite} target="_blank" rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-ink underline underline-offset-4">
                          <Globe aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> {companyWebsite}
                        </a>
                      ) : null}
                    />
                  </div>
                  {companyDescription && (
                    <div>
                      <p className="text-label-md text-muted-foreground mb-sm">About the company</p>
                      <p className="text-body-md text-muted-foreground leading-relaxed">{companyDescription}</p>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-body-md text-muted-foreground">
                  Nothing added yet. Candidates see this on every posting you publish.
                </p>
              )}
            </div>
          )}
        </Card>

        {/* Personal info */}
        <Card>
          <SectionHeader icon={User} title="Personal details" onEdit={() => setEditSection("personal")} editing={editSection === "personal"} />

          {editSection === "personal" ? (
            <div className="space-y-md">
              <div className="grid sm:grid-cols-2 gap-md">
                <Field label="Full name">
                  <Input value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Your full name" className={inputClass} />
                </Field>
                <Field label="Job title">
                  <Input value={headline} onChange={e => setHeadline(e.target.value)} placeholder="e.g. Head of Talent Acquisition" className={inputClass} />
                </Field>
                <Field label="Location">
                  <Input value={location} onChange={e => setLocation(e.target.value)} placeholder="e.g. Mumbai, India" className={inputClass} />
                </Field>
                <Field label="Email">
                  <Input value={user?.email ?? ""} disabled className={cn(inputClass, "text-muted-foreground")} />
                  <p className="text-body-sm text-muted-foreground">
                    Your sign-in address. It cannot be changed here.
                  </p>
                </Field>
                <Field label="Bio" className="sm:col-span-2">
                  <textarea rows={3} value={bio} onChange={e => setBio(e.target.value)}
                    placeholder="A short introduction to your role and what you look for in candidates."
                    className={textareaClass} />
                </Field>
              </div>
              <div className="flex gap-sm pt-md border-t border-hairline">
                <Button onClick={() => save({
                  full_name: fullName.trim() || null,
                  headline: headline.trim() || null,
                  bio: bio.trim() || null,
                  location: location.trim() || null,
                })} disabled={saving} className="gap-1.5">
                  {saving ? "Saving…" : <><Check aria-hidden="true" className="h-4 w-4" />Save details</>}
                </Button>
                <Button variant="ghost" onClick={() => setEditSection(null)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-md">
              <div className="grid sm:grid-cols-2 gap-md">
                <Fact label="Name" value={fullName || null} />
                <Fact label="Job title" value={headline || null} />
                <Fact
                  label="Email"
                  value={<span className="font-mono text-mono-score">{user?.email}</span>}
                />
                <Fact
                  label="Location"
                  value={location ? (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground" /> {location}
                    </span>
                  ) : null}
                />
              </div>
              {bio && (
                <div>
                  <p className="text-label-md text-muted-foreground mb-sm">Bio</p>
                  <p className="text-body-md text-muted-foreground leading-relaxed">{bio}</p>
                </div>
              )}
            </div>
          )}
        </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
