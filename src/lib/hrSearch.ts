// Workspace search for the employer portal.
//
// This replaces a mock implementation that searched a hardcoded list of
// invented US candidates ("Sarah Johnson", "Senior Frontend Engineer,
// San Francisco"). That search bar sits in the HR layout, so it appeared
// on every employer page — anyone typing into it saw fabricated people.
//
// Scoping matters here: an employer may only find candidates who applied
// to one of THEIR OWN postings. Searching every profile on the platform
// would turn a convenience feature into a candidate directory nobody
// consented to appear in.

import { supabase } from "@/integrations/supabase/client";

export interface SearchHit {
  id: string;
  title: string;
  subtitle?: string;
  /** Where clicking the result should go. */
  href: string;
}

export type SearchResults = Record<string, SearchHit[]>;

const MIN_QUERY_LENGTH = 2;
const MAX_PER_CATEGORY = 5;

function matches(haystack: string | null | undefined, needle: string): boolean {
  return Boolean(haystack && haystack.toLowerCase().includes(needle));
}

export async function searchWorkspace(
  employerId: string | undefined,
  rawQuery: string,
): Promise<SearchResults> {
  const query = rawQuery.trim().toLowerCase();
  if (!employerId || query.length < MIN_QUERY_LENGTH) return {};

  const [jobsRes, appsRes] = await Promise.all([
    (supabase as any)
      .from("job_postings")
      .select("id, title, location, job_type, is_active")
      .eq("employer_id", employerId),
    (supabase as any)
      .from("applications")
      .select("id, applicant:profiles!applicant_id(id, full_name, email, headline), job:job_postings!job_id(id, title, employer_id)")
      .order("applied_at", { ascending: false }),
  ]);

  if (jobsRes.error) console.error("Job search failed:", jobsRes.error);
  if (appsRes.error) console.error("Candidate search failed:", appsRes.error);

  const results: SearchResults = {};

  // ── Jobs ────────────────────────────────────────────────────────────
  const jobs: SearchHit[] = (jobsRes.data ?? [])
    .filter((j: any) => matches(j.title, query) || matches(j.location, query))
    .slice(0, MAX_PER_CATEGORY)
    .map((j: any) => ({
      id: j.id,
      title: j.title,
      subtitle: [j.location, j.job_type, j.is_active ? null : "closed"]
        .filter(Boolean).join(" · ") || undefined,
      href: "/hr/jobs",
    }));
  if (jobs.length) results["Job Openings"] = jobs;

  // ── Candidates ──────────────────────────────────────────────────────
  // Only applicants to this employer's own postings, de-duplicated: a
  // candidate who applied to three roles should appear once.
  const seen = new Set<string>();
  const candidates: SearchHit[] = [];

  for (const app of appsRes.data ?? []) {
    const p = app.applicant;
    if (!p || app.job?.employer_id !== employerId) continue;
    if (seen.has(p.id)) continue;
    if (!matches(p.full_name, query) && !matches(p.email, query) && !matches(p.headline, query)) continue;

    seen.add(p.id);
    candidates.push({
      id: p.id,
      title: p.full_name || p.email || "Unnamed candidate",
      subtitle: p.headline || app.job?.title || undefined,
      href: `/hr/candidates/${p.id}`,
    });
    if (candidates.length >= MAX_PER_CATEGORY) break;
  }
  if (candidates.length) results["Candidates"] = candidates;

  return results;
}
