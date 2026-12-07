// The hiring pipeline as one segmented bar.
//
// All five stages, always, including Rejected. The previous version
// tracked four and dropped rejections, so the segments never added up to
// the applicant total and a recruiter comparing the two numbers would
// find them short with no explanation. A pipeline that hides its
// rejections also hides its conversion rate, which is the main thing a
// pipeline is for.
//
// Any applicant whose status is none of the five is counted under
// "Other" rather than discarded, so the total always reconciles.

import { cn } from "@/lib/utils";
import { pluralize } from "@/lib/design/presentation";
import { ApplicationStatus, normalizeStatus } from "@/components/ds/StatusPill";

const STAGES: { key: ApplicationStatus | "other"; label: string; shade: string }[] = [
  // Tonal steps of the portal accent, darkest at the end of the funnel,
  // with rejected in neutral gray — it is an outcome, not an alarm.
  { key: "applied", label: "Applied", shade: "var(--heat-1)" },
  { key: "reviewing", label: "Reviewing", shade: "var(--heat-2)" },
  { key: "shortlisted", label: "Shortlisted", shade: "var(--heat-3)" },
  { key: "hired", label: "Hired", shade: "var(--heat-4)" },
  { key: "rejected", label: "Rejected", shade: "#A7A7A7" },
  { key: "other", label: "Other", shade: "#E6E6E6" },
];

export function PipelineBar({
  statuses,
  className,
}: {
  /** Raw status strings, one per applicant. */
  statuses: (string | null | undefined)[];
  className?: string;
}) {
  const counts = new Map<string, number>();
  for (const raw of statuses) {
    const key = normalizeStatus(raw) ?? "other";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  // "Awaiting review" is a view of reviewing, not a separate stage here.
  if (counts.has("awaiting-review")) {
    counts.set("reviewing", (counts.get("reviewing") ?? 0) + counts.get("awaiting-review")!);
    counts.delete("awaiting-review");
  }

  const total = statuses.length;
  const present = STAGES.filter(s => (counts.get(s.key) ?? 0) > 0);

  if (total === 0) {
    return (
      <p className={cn("text-body-md text-muted-foreground", className)}>
        No applicants yet, so there is no pipeline to show.
      </p>
    );
  }

  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex items-center justify-between gap-md mb-sm">
        <h2 className="text-title-lg text-ink">Hiring pipeline</h2>
        <span className="font-mono text-mono-score tabular-nums text-muted-foreground shrink-0">
          {total} total
        </span>
      </div>

      <div
        className="flex h-1.5 w-full rounded-full overflow-hidden bg-surface-subtle"
        role="img"
        aria-label={
          present.map(s => `${counts.get(s.key)} ${s.label.toLowerCase()}`).join(", ")
          + `, ${pluralize(total, "applicant")} in total`
        }
      >
        {present.map(stage => (
          <span
            key={stage.key}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{
              width: `${((counts.get(stage.key) ?? 0) / total) * 100}%`,
              background: stage.shade,
            }}
          />
        ))}
      </div>

      <ul className="mt-md flex flex-wrap gap-x-lg gap-y-sm">
        {present.map(stage => (
          <li key={stage.key} className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
            <span
              aria-hidden="true"
              className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
              style={{ background: stage.shade }}
            />
            {stage.label}
            <span className="font-mono text-mono-score tabular-nums text-ink">
              {counts.get(stage.key)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
