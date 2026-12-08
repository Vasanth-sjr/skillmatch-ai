// Application status, rendered one way everywhere.
//
// Amber is the only colour here with meaning, and it is spent on exactly
// one thing: work waiting on the person looking at the screen. If
// "Rejected" were also amber, amber would stop meaning anything.
//
// Rejected is deliberately NOT red. The palette has no red, and more to
// the point a rejection is an outcome, not a fault — it does not warrant
// the loudest colour in the product.

import { cn } from "@/lib/utils";

export type ApplicationStatus =
  | "applied"
  | "reviewing"
  | "shortlisted"
  | "hired"
  | "rejected"
  | "awaiting-review";

const STATUS_LABELS: Record<ApplicationStatus, string> = {
  applied: "Applied",
  reviewing: "Reviewing",
  shortlisted: "Shortlisted",
  hired: "Hired",
  rejected: "Rejected",
  "awaiting-review": "Awaiting review",
};

const STATUS_STYLES: Record<ApplicationStatus, string> = {
  // Live states carry the portal tint.
  applied: "bg-surface-subtle text-ink",
  reviewing: "bg-portal-tint text-ink",
  shortlisted: "bg-portal-tint text-ink",
  hired: "bg-ink text-surface",
  // Settled and inactive: quiet, not alarming.
  rejected: "bg-surface-subtle text-muted-foreground",
  // The one state that is a request for action.
  "awaiting-review": "bg-attention-bg text-attention border border-attention-border",
};

/**
 * Maps whatever the database holds onto a known status.
 *
 * Status strings in the data are inconsistent ("in_review", "In Review",
 * "reviewing"), so this normalises rather than trusting the value. An
 * unrecognised status falls back to `applied` and is rendered with its
 * original text, which keeps an unexpected value visible instead of
 * silently relabelling it as something it is not.
 */
export function normalizeStatus(raw: string | null | undefined): ApplicationStatus | null {
  const key = (raw ?? "").toLowerCase().replace(/[\s_-]+/g, "");
  switch (key) {
    case "applied":
    case "submitted":
    case "pending":
      return "applied";
    case "reviewing":
    case "inreview":
    case "underreview":
      return "reviewing";
    case "shortlisted":
    case "interview":
    case "interviewing":
      return "shortlisted";
    case "hired":
    case "accepted":
    case "offered":
      return "hired";
    case "rejected":
    case "declined":
    case "notselected":
      return "rejected";
    case "awaitingreview":
    case "needsreview":
      return "awaiting-review";
    default:
      return null;
  }
}

export function StatusPill({
  status,
  className,
}: {
  /** The raw value from the database. */
  status: string | null | undefined;
  className?: string;
}) {
  const known = normalizeStatus(status);
  const label = known ? STATUS_LABELS[known] : (status ?? "").trim();

  // Nothing to show rather than an empty pill.
  if (!label) return null;

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-label-md whitespace-nowrap",
        known ? STATUS_STYLES[known] : "bg-surface-subtle text-muted-foreground",
        className,
      )}
    >
      {label}
    </span>
  );
}
