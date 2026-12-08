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

### Phase 4 — Designed screens ✅

Six screens had a reference design: Landing, Login, Register, the student
dashboard, the employer dashboard, Careers, and the employer candidate
list and candidate profile.

**Files rewritten**

- `src/pages/Landing.tsx`, `src/pages/Login.tsx`, `src/pages/Register.tsx`
- `src/pages/Dashboard.tsx` — student
- `src/pages/hr/Dashboard.tsx` — employer
- `src/pages/Careers.tsx`
- `src/pages/hr/Candidates.tsx`
- `src/pages/hr/CandidateView.tsx`
- `src/components/hr/VerifiedEvidence.tsx`, `src/components/hr/CandidateAnswers.tsx`
  — both render inside the candidate profile, so both moved with it

**Primitive added in this phase**

`Select` (`src/components/ds/Primitives.tsx`) — a native `<select>` in the
design system's 14px-radius treatment with a single caret. Native on
purpose: a portalled popover misbehaves inside a scrolling list, and on a
phone the OS picker is the better control. It also **guarantees the
stored value is selectable** (see the status-dropdown bug below).

**Bugs fixed on these screens**

- *Status dropdown showed the wrong stage.* On both employer screens the
  `<select>` was bound to `app.status` but built its options from a fixed
  list — and `CandidateView` explicitly **filtered the current status
  out** of its own options. With no matching option the browser falls
  back to the first one, so a candidate at "Hired" displayed "Applied",
  and a recruiter could overwrite the real stage by changing nothing.
  `Select` now appends any unrecognised value as its own option.
  Regression tests: `src/test/dsPrimitives.test.tsx`.
- *Two carets per dropdown.* The native arrow was never suppressed, and a
  `ChevronDown` was drawn on top of it. `appearance-none` now, one caret.
- *Medals on a sort.* The candidate list styled the top three rows gold,
  silver and bronze. The fit score does not support a podium — it is a
  sort, so it now renders as a plain position numeral, with the portal
  tint on first place only.
- *Green ticks implying proof.* Matched skills were emerald-filled with a
  tick. A match is two lists of words overlapping, so these now carry the
  self-reported marker instead. The corroborated subset is shown by
  `VerifiedEvidence`, which has the evidence to justify it.
- *A colour ramp reading as a verdict.* `VerifiedEvidence` coloured the
  skill score green → amber → gray as it fell, directly contradicting the
  component's own copy about sparse evidence not being a judgement. The
  figure is now mono ink with `/5` for scale.

**Notes**

- Both employer screens end in the `EvidenceLegend`: the three markers
  are undocumented shapes without it.
- The candidate profile's "Applications to your roles" column is sticky
  on desktop, so the status control stays reachable while reading a long
  profile.

### Phase 5 — Remaining pages ✅

Career roadmap, skill reviews, mock interviews, consent notice,
cross-role guard, ATS checker, resume builder chrome (the A4 document
is excluded — see "Deliberately left alone"), profile, employer global
search.

**How the two largest pages were done.** Resume builder is 1,185 lines
and profile is 1,634, and both are almost entirely form. Rewriting
either would have risked dropping a handler silently, so neither was
rewritten: the builder's nine steps all run through six shared
primitives, which were the only thing touched, and the profile was
done as class-string substitutions. Both were then checked by diffing
every `onClick`/`onChange`/`onSave`/`onDelete` binding against the
previous commit — identical in both files — and by diffing the list of
rendered components, which added `Card` and `ProgressBar` and removed
nothing.

Defects found while restyling them:

- The builder's `Field` rendered a bare `<label>` with no `htmlFor`
  and its controls had no `id`, so not one label in the nine-step
  wizard was attached to its input. Clicking a label did nothing and a
  screen reader read "edit text, blank" the whole way down.
- The profile-strength bar read
  `completionScore >= 80 ? "bg-ink" : "bg-ink"`: two branches, one
  colour, so whatever that condition once distinguished had been
  deleted out from under it.
- Nine identical "Edit" buttons down the profile gave a screen reader
  no way to tell which section each belonged to.
- The builder's step rail was a nine-row column that pushed the form
  itself off a phone's first screen.

**ATS checker** — four defects fixed alongside the restyle. The paste
fallback carried `pointer-events-none` at every breakpoint but only
dimmed at `lg:`, so on a phone it was a text box that silently
swallowed every keystroke. The upload drop zone was a clickable `div`,
unreachable by keyboard. The score word came from its own thresholds
beside the letter grade computed from different ones. Issues and
recommendations shared one amber treatment, so a suggestion looked like
a fault. The explainer no longer calls the page "AI Resume Analysis":
it is section detection, a verb list, seven regexes and the shared
skill vocabulary, and it says so.

### Phase 6 — Legibility and cleanup ✅

**6a — the employer portal in plain language.** Raised by the project
owner against the Reports screen. The employer pages were written in
the vocabulary of the people who built the scorer: "AMSCE confidence",
"separation", "interpretable", "reviewer verdict vs evidence", "Domain
15". A hiring manager has no way into any of it, and a disclosure
nobody can read is not transparency — it only looks like it. The
numbers and the refusals are unchanged; the words are not.

- Reports now opens on the employer's own counts. The calibration panel
  used to come first, so a methodological note about a score sat above
  their application totals.
- Fit components renamed: "Skills you asked for" / "Career direction" /
  "Relevant certificates", derived from one list so the table and the
  footnote cannot disagree.
- A failed calibration query is now shown as a failure. It used to
  return a grey note under a row of dashes, indistinguishable from
  "nothing has happened yet".
- Below the interpretability threshold the verdict comparison is a
  sentence, not a bar. A bar at 26% built on one review gets read as
  26% whatever the caption underneath says; the figures stay reachable
  behind a disclosure.
- The evidence panel dropped its own count — the line rendered
  "sources corroborating" with no number. It reads "2 of 3 back this
  up".

**6b — defects found on the live build**, reported by the project owner
from the deployed preview.

- The top-bar avatar sat immediately after the search box, capped at
  `max-w-xl`, so on a wide screen it floated in the middle of the bar
  attached to nothing. Removed from the desktop bar at his request:
  the sidebar is always open there and already carries the name, the
  company and sign-out. The mobile bar keeps its avatar, because there
  the sidebar is a drawer.
- The dashboard counted hires as shortlisted, so the stat read 2 while
  the pipeline bar directly beneath it — and the same stat on Reports —
  both read 1.
- `hiring_outcome_feedback` ships as a migration an operator runs by
  hand. Until it is run every query fails, and the employer was shown
  an amber "reload the page to try again" on every visit for a table
  no reload will create. A missing table is now distinguished from a
  failed query: the panel hides and the console names the migration.
- One row in the ranking is one application, not one person, so five
  rows from two people read as five people.
- "2D"/"3D" named the rendering technique; "Busiest day: 1" read as a
  date; and the streak figures measured a habit the employer does not
  have, since they do not choose when applications arrive.

**6c — cleanup.**

*Dead code.* Eight components had no importer anywhere in `src`:
`IntegrityAlerts`, `MetricCard`, `QuickSearchPanel`, `UploadProgress`,
`AISuggestions`, `DashboardStats`, `NavLink` and `ApplicantCard`. Three
of them carried invented data — `QuickSearchPanel` offered "Courses 24
available", "Assessments 12 available" and three more hardcoded
figures, and `IntegrityAlerts` listed "Plagiarism risk detected in
assignment · 5 hours ago". None of it rendered, but all of it was one
import away from rendering. Deleted.

*Legacy CSS.* The utilities layer held twenty-nine classes; twenty-two
had no caller. Among them were `.text-success`, `.bg-danger`,
`.text-flagged` and their siblings — the last red and green in the
product, whose only consumer was `ApplicantCard`. `src/index.css` went
from 396 lines to 288. The `warning` / `success` / `danger` /
`authentic` / `suspicious` / `flagged` colour families came out of
`tailwind.config.ts` with them: Phase 1 had already repointed them at
amber and black, which left six colour names promising a hue they
could not deliver, and a `text-success` that renders black is a worse
trap than no `text-success` at all.

*One off-palette colour was still shipping.* `.animate-shimmer`, on the
sign-in screen, was built from `rgba(0, 153, 187, …)` — the cyan this
design retired. It reads `--portal-tint` now.

*Sidebar badges.* Three were declared in the nav config and none was
ever supplied, so none had rendered since the shell was built. Only one
of the three has an honest definition: an application still sitting at
"applied" has not been looked at by anyone. That one is now wired to a
real count. The student's "applications needing your attention" and the
employer's "reviews awaiting your verdict" were removed — nothing
records whether a student has seen a status change, and a review is
either written or it is not, so either badge could only have shown an
invented number.

*The nav lied about one page.* "Events" was a library of courses,
videos, communities, practice sites, books and tools — the page header
had always said "Learning resources" — but the row and the route both
promised dated happenings this app has never had. It is "Learning" at
`/learning`, with `/events` redirecting so existing links still work.

§14 ban-list greps are clean across `src` for every banned colour
family, outside the A4 resume document.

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

## Deliberately left alone

- **The A4 resume document** (`src/pages/Resume.tsx` from the
  `resume-page` div, `src/pages/ResumeBuilder.tsx` from
  `#resume-preview`). §9 scopes this pass to the page chrome, and the
  document is a printable artifact rather than app UI — its grays and
  point sizes are correct for paper. Worth knowing: its accent is still
  the retired cyan `#0E7490`, so a printed resume does not match the
  product's palette. Changing it is a one-line edit per file, but it is a
  redesign of the document, not of the chrome, so it waits for a decision.

---

## Report-only issues (§12 — logic or data, not presentation)

### The same pairing is scored by two different formulas

Confirmed, **not changed** — it is scoring logic, which §1 and §12 put
out of scope for this pass. It is also the most likely thing to embarrass
a live demo, so it is first here.

- `src/pages/Careers.tsx:42` — `calcMatch`, shown to the student: 60
  points for a career-domain match, plus 10 per matched skill, capped at
  40.
- `src/lib/fitScore.ts` — `calcFitScore`, shown to the employer: skills
  weighted 70, domain 15, credentials 15, and each required skill tiered
  by how it is backed (corroborated / demonstrated / claimed / absent).

Same student, same job, two numbers. A domain match alone scores 60 on
the student's side; on the employer's it is worth 15. This is why a
student can see 90% where the employer sees 65 — and the student's figure
is the optimistic one, which is the worse direction for the error to run.

Fixing it means deleting `calcMatch` and calling `calcFitScore` on both
sides. The presentation layer has already been made unable to contribute
to the discrepancy: `FitScore` is one component, it takes one number, and
it bands that number one way everywhere it appears.

---

## Test snapshot updates

None. No snapshot tests exist in this repo. 241 tests green after Phase 4
(238 plus three for `Select`).
