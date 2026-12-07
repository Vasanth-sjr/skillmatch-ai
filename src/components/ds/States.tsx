// Loading, empty and error states.
//
// Every data-driven block gets all three. The audit found a report page
// whose spinner never resolved — the request had failed, and because
// there was no error branch the page simply span forever. A spinner that
// never stops is worse than an error message, because it tells the user
// to keep waiting.
//
// All three share one shape so a block does not jump as it moves between
// them.

import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/**
 * Nothing here yet, and that is fine.
 *
 * No illustration and no emoji, per the design system. An empty state is
 * a fact, not an apology.
 */
export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center py-2xl px-lg", className)}>
      <p className="text-title-md text-ink">{title}</p>
      {description && (
        <p className="mt-sm text-body-md text-muted-foreground max-w-[42ch]">{description}</p>
      )}
      {action && <div className="mt-lg">{action}</div>}
    </div>
  );
}

/**
 * Turns anything that was thrown into something a person can read.
 *
 * Rendering a caught value straight into JSX is how `[object Object]`
 * reaches a user. Supabase errors in particular are plain objects with a
 * `message`, not Error instances, so `String(err)` alone is not enough.
 */
export function errorText(error: unknown): string {
  if (!error) return "Something went wrong.";
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return "Something went wrong.";
}

/**
 * The same shape as the empty state, carrying a cause and a way out.
 *
 * `onRetry` is optional because not every failure is retryable, but when
 * it is given the button is the point of the component: a dead end with
 * no action is only marginally better than the spinner it replaced.
 */
export function ErrorState({
  title = "Couldn't load this",
  error,
  onRetry,
  className,
}: {
  title?: string;
  error?: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const cause = error ? errorText(error) : undefined;

  return (
    <div
      role="alert"
      className={cn("flex flex-col items-center justify-center text-center py-2xl px-lg", className)}
    >
      <p className="text-title-md text-ink">{title}</p>
      {cause && (
        <p className="mt-sm text-body-md text-muted-foreground max-w-[42ch] [overflow-wrap:anywhere]">
          {cause}
        </p>
      )}
      {onRetry && (
        <Button
          variant="outline"
          onClick={onRetry}
          className="mt-lg rounded-full border-ink text-ink hover:bg-surface-subtle"
        >
          Retry
        </Button>
      )}
    </div>
  );
}

/**
 * A loading placeholder shaped like the thing it replaces.
 *
 * Shape-matching matters more than it looks: a block that loads at a
 * different height than its skeleton shifts everything below it, which
 * is how people end up clicking the wrong row.
 *
 * The pulse is opacity only, and reduced-motion disables it globally.
 */
export function SkeletonBlock({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("bg-surface-subtle rounded-input animate-pulse", className)}
    />
  );
}

/** A few stacked lines, for text that is still loading. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn("space-y-sm", className)} aria-hidden="true">
      {Array.from({ length: lines }).map((_, i) => (
        <SkeletonBlock
          key={i}
          // The last line stops short, the way a paragraph does.
          className={cn("h-4", i === lines - 1 ? "w-2/3" : "w-full")}
        />
      ))}
    </div>
  );
}

/**
 * Announces a loading region to screen readers.
 *
 * Wrap a skeleton in this so the wait is audible, not just visible.
 */
export function LoadingRegion({
  label = "Loading",
  children,
}: {
  label?: string;
  children: ReactNode;
}) {
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      {children}
      <span className="sr-only">{label}</span>
    </div>
  );
}
