// How many applicants nobody has touched yet.
//
// This is the one sidebar badge in the product with an honest
// definition. "applied" is the status every application starts at, so a
// row still sitting there has not been looked at by anyone — no guess,
// no notion of "unseen" that the schema does not record.
//
// The nav config also declared badges for the student's applications
// ("needing your attention") and for the employer's reviews ("awaiting
// your verdict"). Neither exists in the data: nothing records whether a
// student has seen a status change, and a review is either written or
// it is not. Those two were removed rather than filled with a number
// that looks authoritative and means nothing.

import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export function useUnreviewedCount(employerId: string | undefined): number | undefined {
  const [count, setCount] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (!employerId) return;
    let cancelled = false;

    (async () => {
      // Count only — the rows themselves are never needed here.
      const { data, error } = await (supabase as any)
        .from("job_postings")
        .select("applications:applications(id, status)")
        .eq("employer_id", employerId);

      if (cancelled) return;
      if (error) {
        // A badge is not worth an error message. Leaving it undefined
        // hides it, which is the same as having no news.
        console.error("Couldn't count unreviewed applicants:", error);
        return;
      }

      const total = (data ?? []).reduce(
        (sum: number, job: any) =>
          sum + (job.applications ?? []).filter((a: any) => a.status === "applied").length,
        0,
      );
      setCount(total);
    })();

    return () => { cancelled = true; };
  }, [employerId]);

  return count;
}
