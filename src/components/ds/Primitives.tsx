// Small shared pieces: tags, stat blocks, progress, filter pills,
// pagination, selects, definition lists and the page header.
//
// These are here rather than inlined on pages because the first pass of
// this design drifted — the same stat block was hand-rolled on four
// screens with four different label sizes. One definition each.

import { ReactNode } from "react";
import { ArrowUp, ChevronDown, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { EvidenceSquare } from "@/components/ds/EvidenceMarker";
import { EvidenceTier } from "@/lib/design/presentation";

/**
 * A skill chip, optionally carrying how well that skill is evidenced.
 *
 * The marker is prefixed rather than appended so a column of chips lines
 * up on the evidence state, which is the thing worth scanning.
 */
export function Tag({
  children,
  tier,
  className,
}: {
  children: ReactNode;
  tier?: EvidenceTier;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full",
        "bg-surface-subtle text-label-md text-ink",
        className,
      )}
    >
      {tier && <EvidenceSquare tier={tier} />}
      {children}
    </span>
  );
}

/**
 * One KPI: a big mono numeral, a sentence-case label, an optional delta.
 *
 * `delta` is plain text ("3 more than last week") rather than a
 * percentage, and the arrow only appears when the change is positive —
 * a down arrow on "2 fewer applications" would read as a reprimand for
 * something the student may not control.
 */
export function StatBlock({
  label,
  value,
  delta,
  deltaPositive = false,
  children,
  className,
}: {
  label: string;
  /** Pre-formatted. Pass "—" when the figure is genuinely unknown. */
  value: ReactNode;
  delta?: string;
  deltaPositive?: boolean;
  /** Extra content under the delta, e.g. evidence marker counts. */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="font-mono text-mono-kpi-mobile sm:text-mono-kpi tabular-nums text-ink">
        {value}
      </p>
      <p className="mt-1 text-label-md text-muted-foreground">{label}</p>
      {delta && (
        <p className="mt-0.5 flex items-center gap-1 text-body-sm text-muted-foreground">
          {deltaPositive && <ArrowUp className="h-3 w-3 shrink-0" aria-hidden="true" />}
          {delta}
        </p>
      )}
      {children && <div className="mt-sm">{children}</div>}
    </div>
  );
}

/**
 * A 6px pill track.
 *
 * `value` is a percentage. It is clamped because a progress bar wider
 * than its track is a layout bug, not a signal.
 */
export function ProgressBar({
  value,
  label,
  className,
}: {
  value: number;
  /** Required: a bare bar conveys its meaning by length alone. */
  label: string;
  className?: string;
}) {
  const pct = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn("h-1.5 w-full rounded-full bg-surface-subtle overflow-hidden", className)}
    >
      <div
        className="h-full rounded-full bg-portal transition-[width] duration-state-change ease-state-change"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** A full-pill toggle. Selected reads as a black fill. */
export function FilterPill({
  selected,
  onClick,
  children,
  className,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "px-3 py-1.5 rounded-full text-label-md whitespace-nowrap",
        "transition-colors duration-state-change ease-state-change",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
        selected
          ? "bg-ink text-surface"
          : "bg-surface border border-hairline text-ink hover:bg-surface-subtle",
        className,
      )}
    >
      {children}
    </button>
  );
}

/**
 * "Showing 5 of 42" with Prev / Next.
 *
 * When `total` is unknown the count renders alone and the buttons are
 * omitted, per the brief: controls that cannot work should not be drawn.
 */
export function Pagination({
  shown,
  total,
  onPrev,
  onNext,
  canPrev = false,
  canNext = false,
  className,
}: {
  shown: number;
  total: number | null | undefined;
  onPrev?: () => void;
  onNext?: () => void;
  canPrev?: boolean;
  canNext?: boolean;
  className?: string;
}) {
  const knowsTotal = typeof total === "number" && Number.isFinite(total);
  const hasControls = Boolean(onPrev || onNext);

  return (
    <div className={cn("flex items-center justify-between gap-md flex-wrap", className)}>
      <p className="text-body-sm text-muted-foreground">
        Showing <span className="font-mono text-mono-score tabular-nums text-ink">{shown}</span>
        {knowsTotal && (
          <>
            {" of "}
            <span className="font-mono text-mono-score tabular-nums text-ink">{total}</span>
          </>
        )}
      </p>

      {hasControls && (
        <div className="flex items-center gap-sm">
          <PageButton onClick={onPrev} disabled={!canPrev}>Previous</PageButton>
          <PageButton onClick={onNext} disabled={!canNext}>Next</PageButton>
        </div>
      )}
    </div>
  );
}

function PageButton({
  onClick, disabled, children,
}: {
  onClick?: () => void; disabled: boolean; children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-disabled={disabled}
      className={cn(
        "px-3 py-1.5 rounded-full text-label-md border transition-colors duration-state-change",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
        disabled
          ? "border-hairline text-muted-foreground cursor-not-allowed"
          : "border-ink text-ink hover:bg-surface-subtle",
      )}
    >
      {children}
    </button>
  );
}

/**
 * The page header every portal screen opens with.
 *
 * Renders the one `<h1>` for the page. Pages must not add another.
 */
export function PageHeader({
  title,
  subtitle,
  actions,
  className,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex items-start justify-between gap-md flex-wrap mb-lg", className)}>
      <div className="min-w-0">
        <h1 className="text-page-title-mobile sm:text-page-title text-ink [overflow-wrap:anywhere]">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-body-md text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-sm shrink-0">{actions}</div>}
    </header>
  );
}

/** A white card with the design system's radius and padding. */
export function Card({
  children,
  bordered = true,
  className,
}: {
  children: ReactNode;
  bordered?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "bg-surface rounded-card p-lg min-w-0",
        bordered && "border border-hairline",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * An inset block inside a card.
 *
 * The design system forbids nested cards, so anything that would have
 * been a card-within-a-card becomes one of these.
 */
export function Inset({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-input bg-surface-subtle p-md min-w-0", className)}>
      {children}
    </div>
  );
}

/**
 * A native `<select>` wearing the design system.
 *
 * Native on purpose: a Radix listbox is better looking but a status
 * dropdown that lives inside a scrolling list of candidates is exactly
 * where a portalled popover misbehaves, and on a phone the OS picker is
 * genuinely the better control.
 *
 * ── IT GUARANTEES THE CURRENT VALUE IS SELECTABLE ───────────────────
 *
 * The audit found a status dropdown reading "Applied" for a candidate
 * whose stored status was something else: the component rendered a
 * fixed option list, the real value was not in it, and the browser fell
 * back to showing the first option. A recruiter then saw the wrong
 * current state and could overwrite it by touching nothing. So any
 * value not present in `options` is appended as its own option rather
 * than silently dropped.
 */
export function Select({
  value,
  onChange,
  options,
  label,
  disabled,
  size = "md",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  /** Required: an unlabelled select is unusable to a screen reader. */
  label: string;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  const known = options.some(o => o.value === value);
  const all = known
    ? options
    : [...options, { value, label: value === "" ? "Not set" : value }];

  return (
    <div className={cn("relative min-w-0", className)}>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        disabled={disabled}
        aria-label={label}
        className={cn(
          "w-full appearance-none rounded-input border border-hairline bg-surface text-ink",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]",
          "disabled:opacity-50 disabled:cursor-not-allowed",
          "transition-colors duration-state-change",
          size === "sm" ? "h-8 pl-2.5 pr-8 text-label-md" : "h-10 pl-3 pr-9 text-body-md",
        )}
      >
        {all.map(o => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {/* One caret, ours. The old markup kept the native arrow and drew
          a second chevron on top of it. */}
      <ChevronDown
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground",
          size === "sm" ? "right-2 h-3.5 w-3.5" : "right-3 h-4 w-4",
        )}
      />
    </div>
  );
}

/**
 * Label/value rows, for the read-only facts on settings and profile
 * screens.
 *
 * A value of `null` renders "Not set" in muted text rather than an empty
 * cell, so a missing field reads as missing rather than as a layout
 * glitch. `mono` is for values that are data — emails, IDs, counts.
 */
export function DefinitionList({
  rows,
  className,
}: {
  rows: { label: string; value: ReactNode; mono?: boolean }[];
  className?: string;
}) {
  return (
    <dl className={cn("space-y-sm", className)}>
      {rows.map(row => (
        <div key={row.label} className="flex justify-between gap-md min-w-0">
          <dt className="text-body-md text-muted-foreground shrink-0">{row.label}</dt>
          <dd
            className={cn(
              "min-w-0 text-right truncate",
              row.mono ? "font-mono text-mono-score text-ink" : "text-body-md text-ink",
            )}
          >
            {row.value ?? <span className="text-muted-foreground">Not set</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The sign-out control, identical in both portals.
 *
 * It carries the attention colour on hover only. A permanently amber
 * button would read as a warning about the account rather than as the
 * ordinary end of a session.
 */
export function SignOutButton({
  onSignOut,
  pending = false,
  className,
}: {
  onSignOut: () => void | Promise<void>;
  /** Signing out can take a round trip; say so rather than sit inert. */
  pending?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => { void onSignOut(); }}
      disabled={pending}
      className={cn(
        "inline-flex items-center gap-2 h-10 px-4 rounded-cta",
        "border border-hairline bg-surface text-label-lg text-ink",
        "hover:border-attention-border hover:text-attention",
        "transition-colors duration-state-change",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)] focus-visible:ring-offset-2",
        "disabled:opacity-50",
        className,
      )}
    >
      <LogOut aria-hidden="true" className="h-4 w-4" />
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
