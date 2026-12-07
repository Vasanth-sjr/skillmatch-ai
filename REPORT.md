# UI Refinement Report

Re-skin of SkillMatch AI to the "Editorial Dual-Portal" design language.
Presentation layer only: routes, auth, data, scoring and tests unchanged.

Branch: `ui/stitch-refinement` · Reference: `design/stitch/` (read-only)

---

## Detected stack

| Thing | Value |
|---|---|
| Framework | React 18.3 + Vite 5.4 + TypeScript |
| Router | react-router-dom 6.30 |
| Styling | Tailwind CSS 3.4.17 |
| Component kit | shadcn/ui — 49 primitives, 27 Radix packages |
| Icons | lucide-react 0.462 |
| Tests | Vitest 3.2 — 209 tests, 15 files |
| Package manager | npm |
| Routes | 25 (3 public, 2 onboarding, 12 student, 8 employer) |

---

## Decisions taken with the project owner

| Question | Decision |
|---|---|
| Logo in a strict two-accent palette | Full colour on light surfaces; single-colour only where it sits on black (mobile hero, featured card) |
| Nav labels — §1 says never change them, §6.1 lists shorter ones | Use §6.1's shorter labels with the four groups |
| `/resume-builder` has no nav link | Add it to the sidebar — it is a working feature users cannot currently find |

---

## Conflicts found in the brief

1. **§1 vs §6.1 on nav labels.** §1 ("never violate") forbids changing nav
   item names; §6.1 lists different, shorter names and calls them "real
   labels". They are not the app's current labels. Resolved by the owner
   in favour of §6.1.
2. **§1 vs §6.1 on new nav items.** §1 forbids adding nav items; §6.1's
   nav includes "Resume Builder" (a route with no current nav entry) and
   "AI Assistant" (no route at all). Resume Builder added by decision
   above; AI Assistant omitted under §10's "do not ship dead controls".

---

## Bugs found while reading the code

- **`SkillMatchLogo` renders at roughly a third of its intended size.**
  The SVG declares `viewBox="0 0 1024 1024"` but the mark occupies only
  x 67–405, y 320–707, and the wordmark paths sit at x 467–904. Inside an
  `h-8 w-8` box the whole lockup is squeezed into 32px: the icon is small
  and off-centre, the wordmark illegible. Fixed in Phase 3.
- Its wordmark used `font-['Syne']`, a banned family.

---

## Phases

### Phase 0 — Recon ✅

Stack detection, route inventory, branch, reference copied to `design/stitch/`.

### Phase 1 — Foundation ✅

Fonts, design tokens, portal theming, base styles, motion rules.

**Files changed**

- `src/fonts.ts` *(new)* — self-hosted font imports
- `src/main.tsx` — import fonts before styles
- `index.html` — removed Google Fonts CDN links
- `src/index.css` — token layer rewritten; body font; global reduced-motion
- `tailwind.config.ts` — type scale, palette, radii, spacing, z-index scale

**Dependencies added**

- `@fontsource/ibm-plex-sans@5.3.1`
- `@fontsource/jetbrains-mono@5.3.1`

Both are named as allowed in §1. Nothing else was added.

**Notes**

- *Token naming differs from the brief, deliberately.* shadcn/ui owns
  `--border`, `--muted`, `--accent`, `--ring` and `--card`, and reads them
  through `hsl()`. Defining `--accent: #E85002` as the brief writes it
  would produce `hsl(#E85002)` and silently blank every component using
  it. The brief's `--accent` is `--portal-accent` here, its `--border` is
  `--hairline`, its `--muted` is `--text-muted`.
- *shadcn's semantic variables were retuned rather than left alone.*
  Retheming `--background`, `--primary`, `--border` and the rest re-skins
  all 49 primitives at once; the alternative would have left any
  primitive not individually touched wearing the old teal.
- *`--radius` untouched*, per §4.3. The design system's radii are
  per-component and are applied in the primitives in Phase 2.
- *No red, no green.* The palette has neither. `destructive`, `danger`,
  `warning` and `suspicious` all resolve to amber `#B45309`. Success
  states carry no colour of their own — a green tick would be the only
  green in the product.
- *Fonts subset to Latin.* Importing the plain weight files pulled every
  subset and shipped 66 font files; the Latin-only imports ship 12.

### Phase 2 — Primitives ⏳

### Phase 3 — Shells ⏳

### Phase 4 — Designed screens ⏳

### Phase 5 — Remaining pages ⏳

### Phase 6 — Cleanup and hardening ⏳

---

## Elements omitted for lack of data

*(filled in as screens are built)*

- **"AI Assistant" sidebar row (§6.1, student Account group).** No route
  or handler exists. Omitted rather than shipped as a dead control.

---

## Report-only issues (§12 — logic or data, not presentation)

*(to be verified and filled in with file/line pointers during Phases 4–5)*

---

## Test snapshot updates

None so far. 209 tests green after Phase 1.
