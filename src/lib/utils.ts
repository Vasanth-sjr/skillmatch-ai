import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * The design system's font-size tokens.
 *
 * tailwind-merge has to be told about these. Both `text-label-lg` (a
 * font size) and `text-surface` (a colour) match the `text-` prefix, and
 * with no way to tell them apart it treats them as conflicting and drops
 * the earlier one. That is not theoretical: it rendered the landing
 * page's "Get Started" button as black text on a black fill — a button
 * with no visible label — and it would have done the same to every
 * element combining a size token with a colour token.
 */
const FONT_SIZES = [
  "display-lg", "display-lg-mobile",
  "page-title", "page-title-mobile",
  "section-title",
  "headline-lg", "headline-lg-mobile",
  "title-lg", "title-md",
  "body-lg", "body-md", "body-sm",
  "label-lg", "label-md",
  "mono-kpi", "mono-kpi-mobile", "mono-score",
];

/** Palette entries, so a colour is never mistaken for a size. */
const COLORS = [
  "canvas", "surface", "surface-subtle", "ink", "dark-gray",
  "text-muted", "light-gray", "hairline", "onyx", "charcoal",
  "on-surface", "on-surface-variant",
  "student", "on-student", "student-tint", "student-deep", "student-mid", "student-warm",
  "employer", "on-employer", "employer-deep", "employer-mid", "employer-tint",
  "attention", "attention-bg", "attention-border",
  "portal", "on-portal", "portal-tint", "portal-text", "portal-mid", "portal-warm",
];

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: FONT_SIZES }],
      "text-color": [{ text: COLORS }],
      "bg-color": [{ bg: COLORS }],
      "border-color": [{ border: COLORS }],
      rounded: [{ rounded: ["cta", "input", "card", "sidebar", "hero"] }],
      z: [{ z: ["content", "topbar", "sidebar", "bottombar", "popover", "drawer", "toast"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
