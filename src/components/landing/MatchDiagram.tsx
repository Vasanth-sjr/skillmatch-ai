// The one picture on the landing page.
//
// The reference design puts a band of decorative line art here — arcs
// and strokes that mean nothing. This product's whole argument is that
// a number should show its working, so a graphic that was purely
// ornamental would be arguing against the page it sits on.
//
// So the band is the product instead: one candidate read against one
// posting, with the credit each skill earns written on the line that
// earns it. Every figure is computed below from BACKING_CREDIT and
// WEIGHT in src/lib/fitScore.ts — the same constants the real scorer
// uses — so the diagram cannot drift away from the engine, and the
// total underneath is arithmetic anyone can check from the numbers on
// screen.
//
// It is labelled a worked example, because that is what it is. The
// names are tools and requirements, not people: there is no fabricated
// candidate here, and no statistic about users this product does not
// have.

import { BACKING_LADDER, FIT_WEIGHTS } from "@/lib/fitScore";

type Backing = "corroborated" | "demonstrated" | "claimed" | "none";

const CREDIT = Object.fromEntries(
  BACKING_LADDER.map(s => [s.backing, s.credit]),
) as Record<Backing, number>;

const SKILLS_MAX = FIT_WEIGHTS.find(w => w.key === "skillsScore")?.max ?? 70;

interface Row {
  /** What the posting asks for. */
  requirement: string;
  /** What the candidate's profile offers against it, if anything. */
  offered: string | null;
  backing: Backing;
  /** Why it is backed that way, in the fewest words that are true. */
  because: string;
}

const ROWS: Row[] = [
  { requirement: "React",         offered: "React",          backing: "corroborated", because: "verified certificate" },
  { requirement: "TypeScript",    offered: "TypeScript",     backing: "demonstrated", because: "used in two projects" },
  { requirement: "Testing",       offered: "Jest",           backing: "claimed",      because: "listed, nothing further" },
  { requirement: "Accessibility", offered: null,             backing: "none",         because: "not found in the profile" },
  { requirement: "CI/CD",         offered: "GitHub Actions", backing: "demonstrated", because: "described in experience" },
];

const TOTAL_CREDIT = ROWS.reduce((sum, r) => sum + CREDIT[r.backing], 0);
const SKILLS_SCORE = Math.round((TOTAL_CREDIT / ROWS.length) * SKILLS_MAX);

// ── Geometry, in viewBox units ───────────────────────────────────────
const W = 920;
const ROW_H = 60;
const TOP = 104;
// Last row's descender, not a whole extra row: the first version
// left a band of empty space above the summary rule.
const H = TOP + (ROWS.length - 1) * ROW_H + 34;
const LEFT_X = 20;
const LINE_FROM = 250;
const LINE_TO = 730;
const RIGHT_X = W - 20;

const rowY = (i: number) => TOP + i * ROW_H;

/** Stroke weight and style carry the backing; the number states it. */
function strokeFor(backing: Backing) {
  switch (backing) {
    case "corroborated": return { stroke: "#000000", width: 2.5, dash: undefined };
    case "demonstrated": return { stroke: "#333333", width: 1.5, dash: undefined };
    case "claimed":      return { stroke: "#A7A7A7", width: 1.25, dash: "5 5" };
    case "none":         return { stroke: "#E6E6E6", width: 1.25, dash: "2 6" };
  }
}

export function MatchDiagram() {
  const description =
    "A worked example. Five skills a posting asks for, read against one candidate's profile: " +
    ROWS.map(r =>
      `${r.requirement}, ${r.offered ? `matched by ${r.offered}, ${r.because}` : "not found"}, ` +
      `credit ${CREDIT[r.backing].toFixed(2)}`,
    ).join("; ") +
    `. Total ${TOTAL_CREDIT.toFixed(2)} of ${ROWS.length}, which is ${SKILLS_SCORE} of ${SKILLS_MAX} points.`;

  return (
    <figure className="m-0">
      {/* ── Wide: the diagram ─────────────────────────────────────── */}
      <div className="hidden md:block rounded-sidebar border border-hairline bg-surface p-lg lg:p-xl">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={description}>
          {/* Column headings */}
          <g fontFamily="'JetBrains Mono', monospace" fontSize="12" letterSpacing="1" fill="#6B6B6B">
            <circle cx={LEFT_X + 4} cy="24" r="4" fill="#E85002" />
            <text x={LEFT_X + 18} y="28">THE CANDIDATE</text>
            <circle cx={RIGHT_X - 4} cy="24" r="4" fill="#00638E" />
            <text x={RIGHT_X - 18} y="28" textAnchor="end">THE POSTING</text>
          </g>

          <line x1={LEFT_X} y1="48" x2={RIGHT_X} y2="48" stroke="#E6E6E6" strokeWidth="1" />

          <text
            x={(LINE_FROM + LINE_TO) / 2} y="80" textAnchor="middle"
            fontFamily="'JetBrains Mono', monospace" fontSize="11" letterSpacing="1" fill="#A7A7A7"
          >
            CREDIT EARNED
          </text>

          {ROWS.map((row, i) => {
            const y = rowY(i);
            const s = strokeFor(row.backing);
            const credit = CREDIT[row.backing];
            const mid = (LINE_FROM + LINE_TO) / 2;

            return (
              <g key={row.requirement}>
                {/* Candidate side */}
                {row.offered ? (
                  <>
                    <EvidenceGlyph x={LEFT_X} y={y - 11} backing={row.backing} />
                    <text x={LEFT_X + 26} y={y} fontFamily="'IBM Plex Sans', sans-serif" fontSize="16" fill="#000000">
                      {row.offered}
                    </text>
                    <text x={LEFT_X + 26} y={y + 19} fontFamily="'IBM Plex Sans', sans-serif" fontSize="12" fill="#6B6B6B">
                      {row.because}
                    </text>
                  </>
                ) : (
                  <text x={LEFT_X + 26} y={y} fontFamily="'IBM Plex Sans', sans-serif" fontSize="16" fill="#A7A7A7">
                    nothing on file
                  </text>
                )}

                {/* The connector, weighted by how well the claim is backed */}
                <path
                  d={`M ${LINE_FROM} ${y - 5} L ${LINE_TO} ${y - 5}`}
                  fill="none"
                  stroke={s.stroke}
                  strokeWidth={s.width}
                  strokeDasharray={s.dash}
                />

                {/* The credit, stated rather than implied */}
                <rect
                  x={mid - 27} y={y - 18} width="54" height="26" rx="13"
                  fill="#FFFFFF" stroke={credit > 0 ? "#E6E6E6" : "none"}
                />
                <text
                  x={mid} y={y - 1} textAnchor="middle"
                  fontFamily="'JetBrains Mono', monospace" fontSize="13"
                  fill={credit === 0 ? "#A7A7A7" : "#000000"}
                >
                  {credit.toFixed(2)}
                </text>

                {/* Posting side */}
                <text
                  x={RIGHT_X} y={y} textAnchor="end"
                  fontFamily="'IBM Plex Sans', sans-serif" fontSize="16"
                  fill={credit === 0 ? "#A7A7A7" : "#000000"}
                >
                  {row.requirement}
                </text>
              </g>
            );
          })}
        </svg>

        <Summary />
      </div>

      {/* ── Narrow: the same reading, stacked ─────────────────────── */}
      <div className="md:hidden rounded-sidebar border border-hairline bg-surface p-lg">
        <div className="flex items-center justify-between gap-sm">
          <span className="inline-flex items-center gap-1.5 font-mono text-mono-score uppercase tracking-[0.06em] text-muted-foreground">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-student" /> Candidate
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-mono-score uppercase tracking-[0.06em] text-muted-foreground">
            Posting <span aria-hidden="true" className="h-2 w-2 rounded-full bg-employer" />
          </span>
        </div>

        <ul className="mt-md divide-y divide-hairline">
          {ROWS.map(row => {
            const credit = CREDIT[row.backing];
            return (
              <li key={row.requirement} className="py-md flex items-start gap-sm">
                <div className="flex-1 min-w-0">
                  <p className={credit === 0 ? "text-title-md text-muted-foreground" : "text-title-md text-ink"}>
                    {row.requirement}
                  </p>
                  <p className="mt-0.5 text-body-sm text-muted-foreground">
                    {row.offered ? `${row.offered} — ${row.because}` : row.because}
                  </p>
                </div>
                <span className={
                  credit === 0
                    ? "font-mono text-mono-score tabular-nums text-light-gray shrink-0"
                    : "font-mono text-mono-score tabular-nums text-ink shrink-0"
                }>
                  {credit.toFixed(2)}
                </span>
              </li>
            );
          })}
        </ul>

        <Summary />
      </div>

      <figcaption className="mt-md text-body-sm text-muted-foreground text-center">
        A worked example, not a real candidate. Every credit, and the total, is
        computed from the same constants the live scorer uses.
      </figcaption>
    </figure>
  );
}

function Summary() {
  return (
    <div className="mt-lg pt-lg border-t border-hairline flex flex-col sm:flex-row sm:items-center sm:justify-between gap-sm">
      <p className="text-body-md text-muted-foreground">
        <span className="font-mono tabular-nums text-ink">{TOTAL_CREDIT.toFixed(2)}</span>
        {" "}of{" "}
        <span className="font-mono tabular-nums text-ink">{ROWS.length}.00</span>
        {" "}credit earned, scaled to the skills weight
      </p>
      <p className="font-mono text-mono-kpi tabular-nums text-ink shrink-0">
        {SKILLS_SCORE}<span className="text-muted-foreground">/{SKILLS_MAX}</span>
      </p>
    </div>
  );
}

/** The design system's evidence square, drawn in SVG. */
function EvidenceGlyph({ x, y, backing }: { x: number; y: number; backing: Backing }) {
  if (backing === "none") return null;
  const size = 11;

  if (backing === "corroborated") {
    // Half-filled: the marker for a claim something independent backs.
    return (
      <g>
        <rect x={x} y={y} width={size} height={size} fill="#FFFFFF" stroke="#000000" strokeWidth="1.5" />
        <rect x={x} y={y} width={size / 2} height={size} fill="#000000" />
      </g>
    );
  }
  // Outline only: the candidate's own word.
  return <rect x={x} y={y} width={size} height={size} fill="none" stroke="#000000" strokeWidth="1.5" />;
}
