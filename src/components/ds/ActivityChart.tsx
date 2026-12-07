// Twelve weeks of activity, as a heat grid or isometric bars.
//
// One component for both portals: the student's own events and the
// employer's incoming applications are the same shape of data, and the
// --heat-* variables colour it per role.
//
// ── IT WILL NOT INVENT A HISTORY ──────────────────────────────────────
//
// If the caller has no dated events, this renders the empty state. A
// heat grid is unusually good at looking authoritative — twelve weeks of
// plausible squares reads as a record even when it is noise — so the
// failure mode of filling it with zeros or samples is worse here than
// almost anywhere else in the product.

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { Inset } from "@/components/ds/Primitives";
import { EmptyState } from "@/components/ds/States";
import { pluralize } from "@/lib/design/presentation";

export interface ActivityEvent {
  /** Anything Date can parse. Unparseable values are dropped. */
  date: string | Date;
}

const WEEKS = 12;
const DAYS = 7;
const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

interface Cell {
  key: string;
  date: Date;
  count: number;
  /** 0–4, indexing --heat-0 … --heat-4. */
  level: number;
}

/** Midnight, so two timestamps on the same day land in one bucket. */
function startOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

/** The Monday on or before a date, since the grid's rows are Mon–Sun. */
function startOfWeek(d: Date): Date {
  const copy = startOfDay(d);
  const weekday = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - weekday);
  return copy;
}

function buildGrid(events: ActivityEvent[], today: Date) {
  const counts = new Map<string, number>();
  for (const e of events) {
    const d = e.date instanceof Date ? e.date : new Date(e.date);
    if (Number.isNaN(d.getTime())) continue;      // unparseable, not zero
    const key = startOfDay(d).toDateString();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const firstMonday = startOfWeek(today);
  firstMonday.setDate(firstMonday.getDate() - (WEEKS - 1) * 7);

  const columns: Cell[][] = [];
  let total = 0;
  let busiest: Cell | null = null;

  for (let w = 0; w < WEEKS; w++) {
    const column: Cell[] = [];
    for (let d = 0; d < DAYS; d++) {
      const date = new Date(firstMonday);
      date.setDate(firstMonday.getDate() + w * 7 + d);
      const count = counts.get(date.toDateString()) ?? 0;
      total += count;
      const cell: Cell = { key: date.toDateString(), date, count, level: 0 };
      if (!busiest || count > busiest.count) busiest = cell;
      column.push(cell);
    }
    columns.push(column);
  }

  // Levels are relative to this person's own busiest day. An absolute
  // scale would leave a light user's grid uniformly pale and tell them
  // nothing about their own rhythm.
  const peak = busiest?.count ?? 0;
  if (peak > 0) {
    for (const col of columns) {
      for (const cell of col) {
        cell.level = cell.count === 0 ? 0 : Math.max(1, Math.ceil((cell.count / peak) * 4));
      }
    }
  }

  // Streaks, counted over elapsed days only — tomorrow is not a gap.
  const flat = columns.flat().filter(c => c.date <= today);
  let longest = 0, running = 0;
  for (const cell of flat) {
    running = cell.count > 0 ? running + 1 : 0;
    longest = Math.max(longest, running);
  }
  let current = 0;
  for (let i = flat.length - 1; i >= 0; i--) {
    if (flat[i].count > 0) current++;
    else break;
  }

  return { columns, total, busiest, longest, current };
}

export function ActivityChart({
  title,
  noun,
  nounPlural,
  events,
  emptyMessage,
  staleMessage,
  showStreaks = true,
  className,
}: {
  title: string;
  /** Singular noun for the counted thing, e.g. "application". */
  noun: string;
  nounPlural?: string;
  events: ActivityEvent[];
  /** Shown when there are no events at all. */
  emptyMessage: string;
  /**
   * Shown when events exist but all fall outside the window.
   *
   * Without this the page contradicted itself: the stat strip read
   * "4 applications sent" while the chart below said "activity appears
   * here once you start applying".
   */
  staleMessage?: string;
  /**
   * Whether to show the two streak figures.
   *
   * A streak measures a habit, so it belongs on the student's own
   * activity. On the employer's chart it counts days that applications
   * happened to arrive — nothing they did, and "current streak 0d"
   * under a single application reads as a reprimand.
   */
  showStreaks?: boolean;
  className?: string;
}) {
  const [mode, setMode] = useState<"2d" | "3d">("2d");
  const today = useMemo(() => startOfDay(new Date()), []);
  const grid = useMemo(() => buildGrid(events, today), [events, today]);

  // Events exist, but none of them land inside the window.
  const outsideWindow = grid.total === 0 && events.length > 0;

  if (grid.total === 0) {
    return (
      <div className={cn("bg-surface rounded-card border border-hairline p-lg", className)}>
        <h2 className="text-title-lg text-ink">{title}</h2>
        <EmptyState
          title={outsideWindow ? "Nothing in the last 12 weeks" : "Nothing to show yet"}
          description={outsideWindow ? (staleMessage ?? emptyMessage) : emptyMessage}
        />
      </div>
    );
  }

  // Always the WINDOWED count, never the caller's total.
  const subtitle = `${pluralize(grid.total, noun, nounPlural)} in the last 12 weeks`;

  return (
    <section className={cn("bg-surface rounded-card border border-hairline p-lg min-w-0", className)}>
      <div className="flex items-start justify-between gap-md flex-wrap">
        <div className="min-w-0">
          <h2 className="text-title-lg text-ink">{title}</h2>
          <p className="mt-0.5 text-body-sm text-muted-foreground">{subtitle}</p>
        </div>

        {/* "2D" and "3D" named the rendering technique, which is not
            something the reader has any reason to care about. These
            name what they will see. */}
        <div
          role="group"
          aria-label="Chart style"
          className="shrink-0 inline-flex items-center gap-1 p-1 rounded-full bg-surface-subtle"
        >
          {([["2d", "Grid"], ["3d", "Bars"]] as const).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={cn(
                "px-3 py-1 rounded-full text-label-md transition-colors duration-state-change",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-ring)]",
                mode === m ? "bg-ink text-surface" : "text-muted-foreground hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={cn(
        "mt-lg grid gap-sm",
        showStreaks ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2",
      )}>
        <Callout label="In the last 12 weeks" value={String(grid.total)} />
        {/* "Busiest day: 1" read as a date. This is a count. */}
        <Callout
          label="Most in one day"
          value={grid.busiest && grid.busiest.count > 0 ? String(grid.busiest.count) : "—"}
        />
        {showStreaks && <Callout label="Longest streak" value={`${grid.longest}d`} />}
        {showStreaks && <Callout label="Current streak" value={`${grid.current}d`} />}
      </div>

      <div className="mt-lg overflow-x-auto">
        {mode === "2d"
          ? <HeatGrid columns={grid.columns} today={today} />
          : <IsoBars columns={grid.columns} />}
      </div>

      <div className="mt-md flex items-center justify-between gap-md flex-wrap">
        <p className="text-body-sm text-muted-foreground">Mon · Wed · Fri</p>
        <div className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
          Less
          {[0, 1, 2, 3, 4].map(level => (
            <span
              key={level}
              aria-hidden="true"
              className="inline-block w-2.5 h-2.5 rounded-[2px]"
              style={{ background: `var(--heat-${level})` }}
            />
          ))}
          More
        </div>
      </div>

      {/* The grid is decorative to a screen reader; this sentence is the
          part that carries the information. */}
      <p className="sr-only">
        {pluralize(grid.total, "activity", "activities")} in the last 12 weeks.
        {showStreaks && ` Longest streak ${grid.longest} days, current streak ${grid.current} days.`}
      </p>
    </section>
  );
}

function Callout({ label, value }: { label: string; value: string }) {
  return (
    <Inset>
      <p className="font-mono text-mono-kpi-mobile tabular-nums text-portal-text">{value}</p>
      <p className="mt-0.5 text-label-md text-muted-foreground">{label}</p>
    </Inset>
  );
}

function HeatGrid({ columns, today }: { columns: Cell[][]; today: Date }) {
  return (
    <div className="flex gap-1 min-w-max" aria-hidden="true">
      <div className="flex flex-col gap-1 pr-1">
        {DAY_LABELS.map((d, i) => (
          <span key={d} className="h-3 text-[10px] leading-3 text-muted-foreground">
            {i % 2 === 0 ? d : ""}
          </span>
        ))}
      </div>
      {columns.map((col, w) => (
        <div key={w} className="flex flex-col gap-1">
          {col.map(cell => (
            <span
              key={cell.key}
              title={`${cell.date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}: ${pluralize(cell.count, "activity", "activities")}`}
              className={cn("w-3 h-3 rounded-[2px]", cell.date > today && "opacity-40")}
              style={{ background: `var(--heat-${cell.level})` }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * The isometric variant: one bar per week, height by volume.
 *
 * Same data array as the grid, a different read of it — weekly shape
 * rather than daily detail.
 */
function IsoBars({ columns }: { columns: Cell[][] }) {
  const weekly = columns.map(col => col.reduce((sum, c) => sum + c.count, 0));
  const peak = Math.max(1, ...weekly);

  return (
    <div className="flex items-end gap-1.5 h-32 min-w-max" aria-hidden="true">
      {weekly.map((count, i) => {
        const level = count === 0 ? 0 : Math.max(1, Math.ceil((count / peak) * 4));
        return (
          <span
            key={i}
            title={`Week ${i + 1}: ${pluralize(count, "activity", "activities")}`}
            className="w-6 rounded-t-[3px] transition-[height] duration-state-change"
            style={{
              height: `${Math.max(4, (count / peak) * 100)}%`,
              background: `var(--heat-${level})`,
            }}
          />
        );
      })}
    </div>
  );
}
