// Layout-aware PDF text extraction.
//
// ── WHY NAIVE EXTRACTION FAILS ────────────────────────────────────────
//
// pdfjs returns text items in the order the PDF draws them, which for a
// two-column resume interleaves the columns. The result reads like this:
//
//   Higher Secondary (XII)        <- left column, lower half
//   Projects                      <- right column heading
//   Experience About Me I am a... <- both headings, then left body
//
// Section splitting on that produces nonsense: the "Projects" heading is
// followed by text from the About Me paragraph, so every sentence
// fragment in the summary became a separate project.
//
// ── THE FIX ───────────────────────────────────────────────────────────
//
// Each item carries its position. Columns show up as clusters of x-start
// values separated by an empty band — on a real two-column resume the
// left column sat at x 17-39 and the right at x 240-320, with nothing
// between 40 and 200. Splitting on the WIDEST EMPTY BAND rather than the
// page midpoint matters: the midpoint there was 298, which falls inside
// the right-hand column and would have cut it in half.
//
// Columns are then read fully top-to-bottom, left before right, the way
// a person reads them.

interface PositionedItem {
  x: number;
  y: number;
  text: string;
  /** Rendered width, used to tell a word gap from letter-spacing. */
  width: number;
}

const BUCKET_WIDTH = 20;
/** A band narrower than this is gutter whitespace, not a column break. */
const MIN_GAP_WIDTH = 60;
/** Below this share of items, a "column" is a stray caption, not a column. */
const MIN_COLUMN_SHARE = 0.15;
/** Items within this vertical distance belong to the same visual line. */
const LINE_TOLERANCE = 4;

/**
 * Finds the x coordinate separating two columns, or null for a
 * single-column page.
 */
export function findColumnSplit(items: PositionedItem[]): number | null {
  if (items.length < 10) return null;

  const occupied = new Set(items.map(i => Math.floor(i.x / BUCKET_WIDTH)));
  const buckets = [...occupied].sort((a, b) => a - b);

  let bestGapStart = -1;
  let bestGapWidth = 0;
  for (let i = 1; i < buckets.length; i++) {
    const gap = (buckets[i] - buckets[i - 1] - 1) * BUCKET_WIDTH;
    if (gap > bestGapWidth) {
      bestGapWidth = gap;
      bestGapStart = (buckets[i - 1] + 1) * BUCKET_WIDTH;
    }
  }

  if (bestGapWidth < MIN_GAP_WIDTH) return null;

  const split = bestGapStart + bestGapWidth / 2;
  const leftCount = items.filter(i => i.x < split).length;
  const rightCount = items.length - leftCount;

  // Both sides must carry real content; a lone sidebar caption opposite a
  // full page of text is not a two-column layout.
  const share = Math.min(leftCount, rightCount) / items.length;
  return share >= MIN_COLUMN_SHARE ? split : null;
}

/**
 * Joins one row of items into text, deciding where spaces belong.
 *
 * Designers letter-space headings, and pdfjs emits each glyph as its own
 * item when it does. Joining those with spaces produced
 * "S o f t w a r e  D e v e l o p e r" as a job title. The gap between
 * where one item ends and the next begins separates the two cases: a
 * real word break leaves a visible gap, tracked letters do not.
 */
/**
 * Collapses letter-spacing that the PDF baked into the text itself.
 *
 * A tracked-out heading arrives as `"S o f t w a r e"` — one item whose
 * string already contains the spaces, so no amount of comparing glyph
 * positions helps. The giveaway is that every space-separated token is a
 * single character, which ordinary prose never is.
 *
 * Four tokens are required before collapsing, so genuine short sequences
 * like initials are left alone.
 */
function collapseLetterSpacing(text: string): string {
  const tokens = text.trim().split(/\s+/);
  if (tokens.length < 4) return text;
  if (!tokens.every(t => t.length === 1 && /[A-Za-z0-9]/.test(t))) return text;
  return tokens.join("");
}

function joinRow(row: PositionedItem[]): string {
  if (row.length === 0) return "";
  row = row.map(i => ({ ...i, text: collapseLetterSpacing(i.text) }));

  const gaps = row.slice(1).map((item, i) => item.x - (row[i].x + row[i].width));

  // A fixed threshold cannot work: designers track headings out far
  // enough that the space between letters exceeds the space between
  // words in body text. What separates the two is that letter gaps in a
  // tracked run are all alike, while a word break is conspicuously
  // wider. So the threshold is derived from this row's own spacing.
  const singleChars = row.filter(i => i.text.length === 1).length;
  const isLetterSpaced = row.length >= 4 && singleChars / row.length > 0.6;

  let threshold = 1.2;
  if (isLetterSpaced && gaps.length > 0) {
    const sorted = [...gaps].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    threshold = Math.max(median * 1.8, median + 1);
  }

  let out = row[0].text;
  for (let i = 1; i < row.length; i++) {
    if (gaps[i - 1] > threshold) out += " ";
    out += row[i].text;
  }
  return out.replace(/\s+/g, " ").trim();
}

/** Groups items into visual lines, top to bottom, left to right. */
function toLines(items: PositionedItem[]): string[] {
  const sorted = [...items].sort((a, b) => (b.y - a.y) || (a.x - b.x));
  const lines: string[] = [];
  let currentY: number | null = null;
  let current: PositionedItem[] = [];

  const flush = () => {
    if (current.length === 0) return;
    lines.push(joinRow(current.sort((a, b) => a.x - b.x)));
    current = [];
  };

  for (const item of sorted) {
    if (currentY === null || Math.abs(item.y - currentY) <= LINE_TOLERANCE) {
      current.push(item);
      currentY = currentY ?? item.y;
    } else {
      flush();
      current = [item];
      currentY = item.y;
    }
  }
  flush();
  return lines.filter(Boolean);
}

/** Orders positioned items into readable text, column-aware. */
export function orderByLayout(items: PositionedItem[]): string {
  const split = findColumnSplit(items);
  if (split === null) return toLines(items).join("\n");

  const left = items.filter(i => i.x < split);
  const right = items.filter(i => i.x >= split);
  // Each column read whole, in order, rather than zig-zagging between them.
  return [...toLines(left), ...toLines(right)].join("\n");
}

/**
 * Extracts a PDF's text in reading order.
 *
 * Returns `columns` so callers can tell the user when a multi-column
 * layout was detected — extraction is more fragile there, and saying so
 * is better than presenting a shaky result with full confidence.
 */
export async function extractResumeText(file: File): Promise<{ text: string; columns: number }> {
  const pdfjsLib = await import("pdfjs-dist");
  const { default: workerUrl } = await import(
    /* @vite-ignore */ "pdfjs-dist/build/pdf.worker.min.mjs?url"
  );
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;

  const pageTexts: string[] = [];
  let sawColumns = false;

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    const items: PositionedItem[] = (content.items as any[])
      .filter(i => typeof i.str === "string" && i.str.trim())
      .map(i => ({
        x: i.transform[4],
        y: i.transform[5],
        text: i.str.trim(),
        width: typeof i.width === "number" ? i.width : 0,
      }));

    if (findColumnSplit(items) !== null) sawColumns = true;
    pageTexts.push(orderByLayout(items));
  }

  return { text: pageTexts.join("\n"), columns: sawColumns ? 2 : 1 };
}
