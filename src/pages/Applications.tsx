// The student's own applications.
//
// Every row is a real application against a real posting. The page shows
// a status and a date and nothing else, because nothing else is known:
// this app has no interview scheduling, so a "next step" column would be
// invention.

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { StudentLayout } from "@/components/dashboard/StudentLayout";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { Building2, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PageHeader, Card, FilterPill, Tag } from "@/components/ds/Primitives";
import { StatusPill } from "@/components/ds/StatusPill";
import { EmptyState, SkeletonBlock, LoadingRegion } from "@/components/ds/States";
import { pluralize } from "@/lib/design/presentation";

interface ApplicationRow {
  id: string;
  status: string;
  applied_at: string;
  cover_note: string | null;
  job: {
    id: string;
    title: string;
    career_domain: string | null;
    job_type: string;
    work_mode: string | null;
    salary_range: string | null;
    location: string | null;
    is_active: boolean;
    employer: { company_name: string | null; full_name: string | null } | null;
  } | null;
}

function relativeDate(iso: string) {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "—";
  const days = Math.floor((Date.now() - t) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

const ALL_STATUSES = ["all", "applied", "reviewing", "shortlisted", "hired", "rejected"];
const sentenceCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function Applications() {
  const { user } = useAuth();
  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      setLoading(true);
      const { data } = await (supabase as any)
        .from("applications")
        .select(`id, status, applied_at, cover_note,
          job:job_postings!job_id(
            id, title, career_domain, job_type, work_mode, salary_range, location, is_active,
            employer:profiles!employer_id(company_name, full_name)
          )`)
        .eq("applicant_id", user.id)
        .order("applied_at", { ascending: false });
      if (data) setApplications(data);
      setLoading(false);
    };
    load();
  }, [user]);

  const filtered = filter === "all" ? applications : applications.filter(a => a.status === filter);

  const counts: Record<string, number> = { all: applications.length };
  for (const s of ALL_STATUSES.slice(1)) {
    counts[s] = applications.filter(a => a.status === s).length;
  }

  return (
    <StudentLayout>
      <PageHeader
        title="My applications"
        subtitle={
          loading
            ? undefined
            : applications.length === 0
              ? "Nothing yet"
              : `${pluralize(applications.length, "application")} to date`
        }
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/careers">Browse roles</Link>
          </Button>
        }
      />

      <div className="space-y-md">
        {/* Only offer a filter once there is something to filter, and only
            for statuses this student actually has. */}
        {!loading && applications.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            {ALL_STATUSES.filter(s => s === "all" || counts[s] > 0).map(s => (
              <FilterPill key={s} selected={filter === s} onClick={() => setFilter(s)}>
                {s === "all" ? "All" : sentenceCase(s)}
                <span className="ml-1.5 font-mono tabular-nums opacity-70">{counts[s] ?? 0}</span>
              </FilterPill>
            ))}
          </div>
        )}

        {loading ? (
          <LoadingRegion label="Loading your applications">
            <div className="space-y-sm">
              {[0, 1, 2, 3].map(i => <SkeletonBlock key={i} className="h-24 w-full rounded-card" />)}
            </div>
          </LoadingRegion>
        ) : filtered.length === 0 ? (
          <Card>
            <EmptyState
              title={filter === "all" ? "No applications yet" : `No ${filter} applications`}
              description={
                filter === "all"
                  ? "Roles you apply to appear here, with the employer's current status on each one."
                  : "Your other applications are still listed under the remaining filters."
              }
              action={
                filter === "all"
                  ? <Button asChild><Link to="/careers">Browse open roles</Link></Button>
                  : <Button variant="outline" onClick={() => setFilter("all")}>Show all</Button>
              }
            />
          </Card>
        ) : (
          <ul className="space-y-sm">
            {filtered.map(app => {
              const company = app.job?.employer?.company_name || app.job?.employer?.full_name || "Employer not named";
              const isActive = app.job?.is_active !== false;

              return (
                <li key={app.id}>
                  <Card className={cn("flex items-start justify-between gap-md", !isActive && "opacity-70")}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-sm flex-wrap">
                        <h2 className="text-title-lg text-ink">{app.job?.title ?? "A removed posting"}</h2>
                        {!isActive && (
                          <span className="text-label-md text-muted-foreground border border-hairline rounded-full px-2 py-0.5">
                            Closed
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex items-center gap-x-lg gap-y-1 text-body-sm text-muted-foreground flex-wrap">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <Building2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate" title={company}>{company}</span>
                        </span>
                        {app.job?.location && (
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin aria-hidden="true" className="h-3.5 w-3.5" /> {app.job.location}
                          </span>
                        )}
                        {app.job?.salary_range && (
                          <span className="font-mono text-mono-score text-ink">{app.job.salary_range}</span>
                        )}
                      </div>

                      {(app.job?.job_type || app.job?.work_mode) && (
                        <div className="mt-sm flex flex-wrap gap-1.5">
                          {app.job?.job_type && <Tag>{app.job.job_type}</Tag>}
                          {app.job?.work_mode && <Tag>{app.job.work_mode}</Tag>}
                        </div>
                      )}

                      {app.cover_note && (
                        <blockquote className="mt-sm border-l-2 border-portal pl-md text-body-sm text-muted-foreground line-clamp-2">
                          {app.cover_note}
                        </blockquote>
                      )}
                    </div>

                    <div className="shrink-0 flex flex-col items-end gap-2">
                      <StatusPill status={app.status} />
                      <span className="font-mono text-mono-score text-muted-foreground whitespace-nowrap">
                        {relativeDate(app.applied_at)}
                      </span>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}

        {!loading && applications.length > 0 && filter !== "all" && (
          <p className="text-body-sm text-muted-foreground">
            Showing {filtered.length} of {pluralize(applications.length, "application")}.
          </p>
        )}
      </div>
    </StudentLayout>
  );
}
