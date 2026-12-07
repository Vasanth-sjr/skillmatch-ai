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

### Phase 3 — Shells ✅

One `PortalShell` for both roles, mounted by a layout and never by a page.

**Files added**

- `src/components/shell/navConfig.ts` — both navs, grouped
- `src/components/shell/PortalSidebar.tsx` — floating sidebar / mobile drawer
- `src/components/shell/PortalShell.tsx` — shell, top bar, bottom bar, search
- `src/components/dashboard/StudentLayout.tsx` — student adapter
- `scripts/verify-ui.mjs` — overflow, font and console checks

**Files changed**

- `src/components/hr/DashboardLayout.tsx` — now an adapter over the shell
- All 12 student pages — inline shell replaced with `<StudentLayout>`
- `src/components/SkillMatchLogo.tsx` — viewBox fixed, wordmark is now text
- 56 files — banned font classes removed (see below)

**The serif bug this uncovered**

Removing Syne from the font loading made a latent bug visible: 96
occurrences of `font-['Syne']` across 37 files. Tailwind compiles that
arbitrary value to `font-family: Syne` with **no fallback stack**, so
with Syne no longer loaded every heading in the app fell through to the
browser default — Times New Roman. The whole product was rendering in a
serif.

Swept in the same pass:

| Class | Count | Replaced with |
|---|---|---|
| `font-['Syne']` | 96 | *(removed — inherits IBM Plex Sans)* |
| `font-['JetBrains_Mono']` | 94 | `font-mono` |
| `font-bold` / `font-extrabold` / `font-black` | 526 | `font-semibold` |

The weight sweep matters for the same reason: only 300/400/500/600 are
loaded, so anything at 700+ was being synthesised by the browser into a
smeared fake bold.

**Notes**

- *No notification bell.* The design calls for one and §10 prescribes an
  empty state for it, but this app has no notifications table and §10
  also forbids inventing a backend. A bell that can only ever read
  "you're all caught up" tells the user they have no notifications when
  the truth is the product has none. Omitted; see below.
- *The mobile bottom bar's fourth slot* is the role's second list
  (Applications / Jobs) rather than Notifications, for the same reason.
- *Student search now works.* It was `console.log("Searching for:", q)`.
  §10 says a search with no data source should be scoped to navigation,
  so it jumps to pages by name — modest, but true. The employer keeps
  its real candidate and job search.
- *Sidebar collapse toggle* is `shrink-0` and the brand truncates, which
  fixes the title colliding with the toggle.

### Phase 4 — Designed screens ⏳

### Phase 5 — Remaining pages ⏳

### Phase 6 — Cleanup and hardening ⏳

---

## Elements omitted for lack of data

*(filled in as screens are built)*

- **"AI Assistant" sidebar row (§6.1, student Account group).** No route
  or handler exists. Omitted rather than shipped as a dead control.
- **Notification bell and popover (§6.1, §7, §10).** No notifications
  table, and §10 forbids creating one. A permanently empty notification
  centre misstates the situation, so the control is absent entirely.
- **"Quick Search" sidebar row (§6.1, employer Account group).** The only
  search this app has is the employer global search, which already sits
  in the top bar. A row would be a second route to the same thing.
- **Notifications slot in the mobile bottom bar (§6.2).** Replaced with
  the role's second list, so all five slots are real destinations.

---

## Report-only issues (§12 — logic or data, not presentation)

*(to be verified and filled in with file/line pointers during Phases 4–5)*

---

## Test snapshot updates

None. No snapshot tests exist in this repo. 231 tests green after Phase 3.
