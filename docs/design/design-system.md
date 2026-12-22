# psy_kick design system

The standard for psy_kick's UI. PR audits (`claude-audits`, design-system audit) read this file and judge changes against it. The audit that produced it is in [`audits/2026-12-22-design-audit.md`](audits/2026-12-22-design-audit.md).

- **Read at:** `main` @ `2c47443`, 2026-12-22.
- **Stack:** Nuxt 4.4, Nuxt UI 4.9 (Tailwind 4 through `@import "@nuxt/ui"`), `@nuxt/fonts` (Lato, IBM Plex Mono), Supabase.
- **Sources:** the code, and the live site at psy-kick.me (desktop and 500 px, light and dark). No Figma file is linked from the repo, and no Claude Design artifacts for this site were found. Where the code and this document disagree, this document is the target; open questions are under [Decisions](#decisions).

## 1. How the system works

The look is a "declassified document terminal": warm paper and ink, manila (tan) as the brand accent, a blue **signal** colour used sparingly, mono snake_case micro-labels, sharp 2 px corners.

It has two layers:

1. **Nuxt UI** supplies the primitives that need behaviour: `UButton`, `UInput`, `UTextarea`, `UModal`, `USwitch`, `UApp`. Their colours come from the `--ui-*` overrides in `assets/css/main.css`.
2. **The psy layer** is scoped CSS on `--psy-*` tokens. Almost all layout, cards, chips, nav and page chrome lives here. `--psy-*` tokens alias the `--ui-*` ones, so both layers flip together in dark mode.

Principles:

- **Tokens only in feature code.** Components and pages use `var(--psy-*)` (or a Nuxt UI semantic class/prop). No hex, `rgb()` or raw palette values outside `assets/css/main.css` and the illustration components.
- **Signal is scarce.** Blue marks the one perception moment on a screen (the reference number, the active stage, the first card's top rule, a #1 rank). Never two signal accents competing on one screen, and never signal for ordinary actions.
- **One way to build each thing.** A button is a `UButton`; a text field is a `UInput`/`UTextarea`; a dialog is `DialogShell`. Page chrome (eyebrow + title) and cards use the shared classes below.
- **Light and dark parity.** Every semantic token has both values. Nothing assumes a white or black surface.

## 2. Colour

All values live in `assets/css/main.css`. `app.config.ts` maps Nuxt UI's `primary` → the manila scale and `neutral` → the warm-gray scale.

### Primitives

| Scale | Token | Steps | Notes |
|---|---|---|---|
| Manila (brand) | `--ui-color-primary-{50…950}` | 11 | Nuxt UI `primary` |
| Warm gray | `--ui-color-neutral-{50…950}` | 11 | Nuxt UI `neutral` |
| Signal blue | `--psy-signal-{50…900}` | 10 | bespoke; never mapped to `primary` |
| Status | `--psy-locked`, `--psy-locked-fg`, `--psy-hit`, `--psy-miss` | – | light and dark values, see status map |

### Semantic tokens

| Token | Light | Dark | Use for |
|---|---|---|---|
| `--psy-bg` (= `--ui-bg`) | `#F6F1E5` | `#0E0C0B` | page background |
| `--psy-bg-base` | `#F1EBDD` | `#131110` | cards (`.psy-card`), sidebar, dialogs |
| `--psy-bg-panel` (= `--ui-bg-accented`) | `#E7DEC8` | `#2C2823` | raised panels, active nav row, chips on hover |
| `--psy-bg-inset` | `#FBF7EC` | `#0E0C0B` | field and canvas wells |
| `--psy-line` (= `--ui-border`) | `#D2C7AC` | `#2C2823` | hairlines, card borders |
| `--psy-line-strong` (= `--ui-border-accented`) | `#BCAF8E` | `#3A352E` | decorative rules, outline-button and chip borders, hollow dots |
| `--psy-field-border` | neutral-400 `#8A8068` | neutral-400 `#8A8068` | the edge of a form field or switch (3:1 on every surface); applied globally in `main.css` |
| `--psy-focus` | = `--psy-signal` | = `--psy-signal` | the one focus ring: 2 px solid, 2 px offset (global `:focus-visible`) |
| `--psy-text` (= `--ui-text`) | `#1A1613` | `#ECE4D2` | body text |
| `--psy-text-highlighted` | `#0E0C0B` | `#FFFFFF` | headings, selected state text, reference numbers in dialogs |
| `--psy-text-muted` | `#5A5142` | `#B8AE99` | secondary text, help text, field labels |
| `--psy-text-faint` (= `--ui-text-dimmed`) | `#675E4F` | `#9C927C` | quiet labels (eyebrows, counters, placeholders); 4.5:1 on every surface |
| `--psy-tan` (= `--ui-primary`) | primary-700 `#6A5326` | primary-400 `#CDA463` | brand accent as text, fill, border or rule; primary action fill |
| `--psy-signal` | signal-600 `#0063DB` | signal-500 `#007BFF` | the perception moment as text, rule or glow (see principles) |
| `--psy-signal-fill`, `-fill-hover` | signal-600 / 700 | signal-600 / 700 | signal as a filled background |
| `--psy-on-signal` | `#FFFFFF` | `#FFFFFF` | text on `--psy-signal-fill` |
| `--psy-signal-glow`, `--psy-signal-wash` | 28% / 8% | 55% / 14% | glow and tint of signal; only via `.psy-glow`, `.psy-glow-text` or as a hover wash |
| `--ui-error` (Nuxt UI `error`) | red-600 | red-400 | the confirm button of a destructive dialog |

These values are the accessibility standard's (PR #5, `docs/development/accessibility.md` §6), which Jaiden kept on 2026-12-21; this design standard follows them.

### Status map

Defined once; a screen never picks its own colour for these states.

| State | Token | Use |
|---|---|---|
| Hit | `--psy-hit` light `#296B3E`, dark `#4FA86A` (`.hit-badge`) | correct target, correct crowd read |
| Miss | `--psy-miss` = `--psy-text-faint` (`.miss-badge`) | incorrect read |
| Error and irreversible **text** | `--psy-locked-text` light `#A8412D`, dark `#E0795F` | every error message, save failures, the `locked` badge |
| Error and irreversible **fills and accents** | `--psy-locked` `#C2503A`, `--psy-locked-fg` `#E0795F` | the warn-tone dialog rule, locked-state fills, illustration accents |
| Unranked / empty | `--psy-text-faint` + `--psy-line-strong` | empty counters and badges |

### Rules

- **All error text uses `--psy-locked-text`.** No other red is used for text; `--psy-locked`, `--psy-locked-fg` and Nuxt UI's `error` are for fills and accents only. Error messages sit next to what failed (in the dialog or field, not a browser `alert()`) and are announced (`role="alert"`, or the page's `role="status"` region for autosave).
- **Selected state** shows in shape, not colour alone. Chips: `--psy-tan` border with a 1 px inset ring, a 20% tan wash (`color-mix(in srgb, var(--psy-tan) 20%, transparent)`), a ✓ mark and `--psy-text-highlighted` text at weight 600. Rank buttons: a solid `--psy-tan` fill with paper text.
- **Signal as a fill** uses `--psy-signal-fill` with `--psy-on-signal` text.
- **Tints** use `color-mix()` on a token, never a literal `rgba()` of a brand colour.
- **Overlays:** one scrim, `bg-black/60 backdrop-blur-sm` (dialogs and the mobile nav). Don't add a second.

### Contrast (decision D7)

Every text pair meets WCAG AA (4.5:1) and every field edge meets 3:1, in light and dark, on the surfaces they sit on. Checked 2026-12-22 with the WCAG formula on the values above; each ratio is the worst surface the token is used on.

| Pair | Light | Dark |
|---|---|---|
| `--psy-text` / `-highlighted` / `-toned` on any surface | ≥ 8.6 | ≥ 8.5 |
| `--psy-text-muted` on any surface | 5.83 (panel) | 6.66 (panel) |
| `--psy-text-faint` on any surface | 4.77 (panel) | 4.75 (panel) |
| `--psy-tan` as text on any surface | 5.45 (panel) | 6.33 (panel) |
| `--psy-signal` text on bg / base | 4.64 (base) | 4.73 (base) |
| `--psy-hit` text on any surface | 4.80 (panel) | 4.98 (panel) |
| `--psy-locked-text` on any surface | 4.53 (panel) | 4.93 (panel) |
| Primary button: white on `--psy-tan` (light), ink on tan (dark) | 7.30 | 8.44 |
| Paper text on `--psy-tan` fill (badges, rank buttons) | 6.47 | 8.44 |
| `--psy-on-signal` on `--psy-signal-fill` | 5.52 | 5.52 |
| Nuxt UI `secondary` solid: white on signal-600 (light), ink on signal-500 (dark) | 5.52 | 4.90 |
| Error button: white on red-600 (light), ink on red-400 (dark) | 4.77 | 6.76 |
| `--psy-field-border` vs bg / base / elevated / inset | 3.20 (elevated) | 4.52 (elevated) |

Known limits: signal text is not for `--psy-bg-panel` (4.1:1 light, 3.7:1 dark); hairlines (`--psy-line`), `--psy-line-strong` borders on controls that carry their own label, and disabled or "coming soon" content are decorative and exempt; text laid over target images (candidate labels) isn't covered by tokens.

## 3. Typography

Families load through `@nuxt/fonts` (`nuxt.config.ts`): **Lato** 300/400/700/900 for prose and headings, **IBM Plex Mono** 400/500/600 for data, labels and actions. Stacks: `--psy-font-sans`, `--psy-font-mono` (also set as `--ui-font-sans`/`--ui-font-mono`, so Nuxt UI components match).

| Role | Family | Size / line-height | Weight | Tracking | Case | Class or where |
|---|---|---|---|---|---|---|
| Screen title | sans | `clamp(32px, 6vw, 46px)` / 1 | 900 | -0.025em | sentence or snake | `.screen-title` (to share, D6) |
| Screen eyebrow | mono | 12px | 400 | 0.22em | upper, `// prefix` | `.screen-eyebrow` |
| Card title | sans | 22px / 1.2 | 800 | -0.01em | sentence | `.card-title` |
| Section title | sans | 19–20px / 1.25 | 700–800 | -0.01em | sentence | judge/review headings |
| Body | sans | 14px / 1.65 | 400 | 0 | sentence | `.card-body` |
| Lead (form intro) | sans | 13px / 1.55 | 400 | 0 | sentence | `.capture-lead` |
| Help text | sans | 12px / 1.5 | 400 | 0 | sentence | `.psy-field-hint` |
| Field label | mono | 11px | 500 | 0.16em | upper, snake_ with trailing `_` | `.psy-field-label` (every form field, D9) |
| Micro-label (non-field) | mono | 10px | 500 | 0.18em | upper | `.label-mono` |
| Action | mono | Nuxt UI size scale | 500 | 0.06em | snake_case | `UButton` (set in `app.config.ts`, D4) |
| Data / reference | mono | 16–18px (hero 36px) | 600 | 0.14em | – | `.ref-token` |
| Chip | mono | 11px | 400 (600 selected) | 0.06em | lower | `.tag-chip` |

Rules:

- Sizes outside this table need a reason in a comment. Today's 9px, 15px, 17px and 19px one-offs snap to the nearest role (audit A5).
- Letter-spacing uses four steps: `-0.025em` (display), `0.06em` (actions, chips), `0.14em` (data, card eyebrows), `0.18em` (labels; `0.22em` for the screen eyebrow only). Snap the others.
- Mono is for things a user scans or acts on (labels, data, actions). Anything a user reads as a sentence (help, body, errors) is sans.

## 4. Spacing and layout

Base unit 4 px. Steps in use and allowed: 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30. Prefer the even steps; 26/28/30 are card padding only.

| Context | Value |
|---|---|
| Screen padding (list/tool pages) | `clamp(40px, 6vw, 64px) clamp(22px, 6vw, 72px) clamp(48px, 7vw, 72px)` |
| Session flow screens (cool-down, capture, judge, result) | centred column, `max-width` 760 px (judge 900 px), `padding: 24px 20px 80px` |
| Card padding | 28 × 26 px (capture), 28 × 30 px (panel cards); 22 × 18 px under 540 px |
| Gap between cards in a stack | 22 px (18 px under 540 px) |
| Label → field | 6 px; label → help text 4 px; help text → field 10 px |
| Between fields in a grid | 16 px |
| Between field blocks in one card | 24 px |
| Reading width | 46–60ch for body copy, 52ch for a form lead |

Breakpoints (target three; today there are eleven, audit A8):

| Name | Width | What changes |
|---|---|---|
| `sm` | 560 px | single-column grids, tighter card padding, full-width primary action |
| `md` | 880 px | sidebar becomes a drawer; two-column layouts stack |
| `lg` | 1040 px | wide dashboards (leaderboard) drop their side column |

App shell: 248 px sidebar (270 px drawer under 880 px), 54 px mobile top bar, `.app-main` owns scrolling (the document never scrolls).

## 5. Radius, elevation, z-index, borders

| Token | Value | Use |
|---|---|---|
| `--ui-radius` / `--psy-radius` | 2 px | buttons, inputs, chips, cards, badges (the default) |
| `--psy-radius-sm` | 1 px | hairline-thin marks |
| `--psy-radius-lg` | 4 px | dialogs (`.terminal`) and `.psy-panel` only |
| `50%` | – | dots (stepper, avatars-as-dots) |

Write `var(--psy-radius)` rather than a literal `2px` in new code; the 41 literal `2px` values are equal and can be swept later.

| Shadow | Use |
|---|---|
| none | cards (flat paper is the look) |
| `--psy-shadow-sm` | small floating chrome |
| `--psy-shadow-md` | dialogs |
| `.psy-glow` / `.psy-glow-text` | signal moments only |
| `inset 0 0 0 1px <token>` | selected/active ring |

| Layer | z-index | Where |
|---|---|---|
| Mobile top bar | 30 | `layouts/default.vue` |
| Nav scrim | 40 | `layouts/default.vue` |
| Nav drawer | 50 | `layouts/default.vue` |
| Dialogs, toasts | Nuxt UI's own (portal) | `UModal`, `UApp` |

Add a layer here before using a new z-index. Borders: 1 px hairlines; 2 px top rule marks a card's tone (signal, hit, neutral); dashed = empty or placeholder.

## 6. Motion (decision D8)

Two speeds for everything on screen. Pick by one question: does something move?

| Token | Value | Use |
|---|---|---|
| `--psy-dur-motion` | 300 ms | anything that moves or resizes an element: the mobile drawer, dialog scale-in, the tab indicator, the switch thumb, the reveal flare, exit and image entrance |
| `--psy-dur-fade` | 100 ms | anything that doesn't move: colour, border, background, shadow and opacity changes, fades and crossfades, dialog overlays, hover states |
| illustration | free | the `illustrations/crv/*Loop` how-to animations keep their own timing |

- Use the tokens (`transition: border-color var(--psy-dur-fade)`; in Tailwind `duration-(--psy-dur-motion)`), never a number.
- Tailwind's `--default-transition-duration` is 100 ms, so Nuxt UI's `transition-colors` follows the fade speed. Nuxt UI parts that move (modal, tabs, switch) are set to the tokens in `app.config.ts`.
- A transition that both moves and fades (a scale with opacity) takes the motion speed for both properties.
- Looping indicators are not transitions: the blinking cursor (`psy-blink`, 1.15 s `step-end`) and the save-status blink stay as they are.
- Easing: `ease` for UI. Every looping or blinking animation stops under `prefers-reduced-motion: reduce`; the reveal falls back to a fade at the fade speed.

## 7. Iconography

There is no icon library in feature code. The system uses **Unicode glyphs** as icons (`⌂ ◎ ▤ ◴ ≡ ⊞ ✕ ▩ ⓘ ⎋ →`), which suits the terminal look, plus hand-drawn 14 px SVGs in the sketch toolbar.

- Keep glyphs for nav, actions and inline marks; one glyph per meaning (✕ = cancel/close, → = proceed, ▩ = lock, ⓘ = explain).
- An icon-only control has an `aria-label` (the accessibility audit owns the details).
- Nuxt UI's bundled Iconify icons are allowed only inside Nuxt UI components that require one (none do today). Don't mix a second icon style into feature code.

## 8. Components

### Primitives (Nuxt UI)

| Component | Allowed | Default | Notes |
|---|---|---|---|
| `UButton` | `color`: `primary`, `neutral`, `secondary`, `error`; `variant`: `solid`, `outline`, `ghost`, `subtle`, `link`; `size`: `xs`–`xl` | `color="primary"`; mono label, 0.06em tracking and the 2 px radius come from `app.config.ts` | See button rules below. |
| `UInput` | `size="sm"`/`md`, `variant="outline"` | – | Label above (`.psy-field-label`), help text under the label (`.psy-field-hint`), placeholder only for examples. |
| `UTabs` | `variant="link"`, `size="sm"` | – | Switching between sibling fields of one group (the worksheet's senses). |
| `UTextarea` | `rows` 3–5 | – | Same as `UInput`. |
| `UModal` | only through `DialogShell` | – | – |
| `USwitch` | settings toggles | – | – |
| `UDropdownMenu` | per-person actions on a row (remove follower, block user) | trigger is a `UButton` `xs` `neutral` `ghost` showing `⋯`, with an `aria-label` naming the person | Each item has a glyph (from the sidebar's glyph set, `aria-hidden`) and a text label; the label carries the meaning. |

### Button rules (decision D4)

Every action is a `UButton`; there are no hand-built button classes. `app.config.ts` sets the mono label, tracking and radius once, so call sites only pick colour, variant and size.

| Role | Colour / variant | Examples |
|---|---|---|
| Main action of a view (one per view) | `primary` / `solid` | begin viewing subject, lock_session, lock & judge, submit_ranking, resume_session, save buttons |
| Entry call to action of a flow (signal moment) | `secondary` / `solid` | home begin_session, begin_review |
| Secondary action | `neutral` / `outline` | how does this work?, back to network, cancel_and_start_new, sidebar buttons |
| Dismiss, escape, quiet action | `neutral` / `ghost` (or `link` inline) | cancel, keep_going, ✕ cancel_session, ⓘ what these mean |
| Confirm a destructive action | `error` / `solid`, only inside `DialogShell` | ✕ discard |
| Signal outline | `secondary` / `outline` | sidebar sign_in / sign_up |

Sizes: `xl` for full-width form submits and the home hero (with `.hero-cta` padding), `lg` for page and dialog actions, `sm` for the sidebar footer, `sm`/`xs` for icon and inline buttons. Busy states use `:loading`, not swapped label text. Custom controls that aren't actions keep their own markup: selection chips (`.tag-chip`), rank pickers, filter toggles, sketch tools, the auth tabs and inline text links.

### Composites

| Component | Purpose | Notes |
|---|---|---|
| `DialogShell` | every dialog: eyebrow, title, body, footer | tones `faint`, `signal`, `warn`; footer buttons right-aligned, cancel (ghost) left of confirm |
| `SketchCanvas` | ideogram and sketch pads | `size` `small`/`normal`; `locked` for read-only |
| `ProtocolSteps`, `HowThisWorksDialog`, `ScoreInfoDialog`, `StatsInfoModal` | explainers | – |
| `RateBar` | hit-rate bar | – |
| `AuthDialog` | sign in / up / reset | predates `DialogShell`; copies its chrome (audit A10) |
| `ScreenHeader` | eyebrow + title (+ optional lede slot and `#aside` slot) on list/tool screens | used by sessions, settings, history, leaderboard, stats, review_others (D6) |

### Shared classes (in `main.css`)

`.psy-card` (default card), `.psy-panel` (raised panel), `.psy-field-label` (every form field label, D9), `.psy-field-hint` (help under a label), `.label-mono`, `.mono`, `.ref-token`, `.signal-top`, `.signal-text`, `.hit-badge`, `.miss-badge`, `.locked-badge`, `.psy-glow`, `.psy-glow-text`.

### Patterns that should be shared but aren't yet

| Pattern | Copies today | Proposal |
|---|---|---|
| Text input (`.input`, hand-built `<input>`) | settings, AuthDialog, auth/reset | `UInput` with the field pattern (labels are already shared) |
| Tag chip (`.tag-chip`) | capture, judge | `TagChip` or a global class |
| Rank buttons (`.rank-btn`) | judge, review_others | one `RankPicker` |

## 9. Forms

psy_kick's main form is the impressions worksheet (`pages/session/[id]/capture.vue`). These rules go beyond the accessibility baseline; they're about making a long, optional form feel light.

1. **Say what kind of form it is up front.** One lead line under the title: whether fields are required, what order to work in, and how saving works.
2. **Group by task, one group per card**, in the order the user works (for CRV: gestalt → sensory → dimensional/sketch → set-aside). Separation by cards and spacing does the work of headings.
3. **Labels above fields, always `.psy-field-label`** (11 px mono caps, muted; decision D9). This is the rule for every future field too: no page-local label styles. **Help text under the label** (`.psy-field-hint`, sans 12 px muted) for every term a newcomer may not know. **Placeholders are examples only**, never the only instruction, and differ per field.
3b. **Define each field once.** A form keeps every field's label, accessible name, hint, example and character limit in one list in its script (the worksheet's `FIELDS` and `SENSORY_FIELDS`), and the template only reads from it. Each hint is tied to its field with `aria-describedby`; limits mirror the server's (`server/utils/validation.ts`), which re-checks them.
4. **Field width follows the expected answer.** One-word answers get a field of about 420 px at most, never narrower than the example. Free text and drawing pads take the full card width.
5. **Optional is the default.** Don't mark optional fields one by one; say it once in the lead. If a field ever becomes required, mark that one field.
6. **Condense sibling fields with tabs, not by hiding them.** When a group has many short sibling fields (the six senses), show every sibling as a tab and one field at a time (`UTabs`, link variant). A tab whose field holds an answer carries a tan dot, so nothing filled is out of sight (D2).
6b. **Name the stages.** A multi-stage form's progress indicator labels each stage, and a tap scrolls to it (D1).
7. **Autosave is visible, in one place.** The header holds the one save status, always mounted with `role="status"` so changes are announced: `saves_as_you_go` → `saving_` (the shared cursor blink, which stops after four blinks) → `saved`. A network or server failure shows `not_saved · retrying` and retries; a save the server refuses shows `not_saved` with the server's message and doesn't retry until the next edit. Both use the error-text colour.
8. **Selection chips** are toggles with the selected style in section 2; their order is fixed and alphabetical only when there's no natural order.
9. **One primary action at the end**, right-aligned; the escape action (`✕ cancel_session`) is a neutral ghost on the left. Irreversible steps confirm in `DialogShell` with tone `warn`.
10. **Errors** appear inline next to the thing that failed, in `--psy-locked-text`, announced, never as a browser `alert()`. Locking stops if the final save fails, and the reason shows inside the lock dialog.

## 10. Implementation rules

- **Where tokens live:** `assets/css/main.css` only. To add one: add the light value in `:root`, the dark value in `.dark`, and a row in section 2.
- **Nuxt UI defaults** go in `app.config.ts` (`ui.<component>.defaultVariants`, `slots`), not repeated per instance.
- **Banned in feature code:** hex/`rgb()` literals (illustrations and the Google logo excepted), raw Tailwind palette classes, inline `style=` for static values, `!important` (except the existing `pointer: coarse` 16 px input rule and reduced-motion resets), new z-index values not in section 5, a second icon set, `alert()`.
- **Arbitrary values** (`w-[420px]`, `text-[13px]`) only with a reason; prefer a scoped class on tokens.
- **Scoped CSS is fine** — it's how this app is built — but a class copied into a second file is a sign it belongs in `main.css` or a component.

## Decisions

Jaiden decided these on 2026-12-21. All nine are applied in PR #3.

He also settled where this PR met the security (#4) and accessibility (#5) PRs on the worksheet: the five calls are listed under the table and applied in PR #3, which is built on both.

| # | Question | Decision | Where it lives |
|---|---|---|---|
| D1 | Stage dots on the worksheet | **Labelled.** `gestalt · sensory · form`, each a link that scrolls to its card. | `capture.vue` header, §9 rule 6b |
| D2 | The six senses | **Tabs.** All six visible as tabs, one field at a time; a tab with an answer shows a tan dot. (Neither "all six fields" nor hiding smell/taste.) | `capture.vue`, §9 rule 6 |
| D3 | AOL log and notes | **One set-aside card** with both fields. | `capture.vue` |
| D4 | Button system | **`UButton` everywhere**, configured in `app.config.ts` to follow the button rules. | §8 button rules |
| D5 | Lock action colour | **Tan** for the trigger and the confirm. The fill passes AA with the accessibility PR's primary-700 light tan (7.3:1). | `main.css`, `capture.vue` |
| D6 | Screen header | **One `ScreenHeader` component** on all six list/tool screens. | `components/ScreenHeader.vue` |
| D7 | Contrast | **`--psy-on-signal`, and AA for every colour pair in both themes**, fixed through tokens. | §2 contrast table |
| D8 | Motion tokens | **Two speeds:** about 300 ms for motion that moves an element, about 100 ms for colour changes, fades and anything that doesn't move. Screens only; the how-to illustrations keep their timing. | `--psy-dur-motion`, `--psy-dur-fade`, §6 |
| D9 | Field label size | **11 px**, one shared class, the rule for all future fields. | `.psy-field-label`, §9 rule 3 |

| Where the PRs met | Decision |
|---|---|
| Failed save before lock | Keep the security stop; show the server's message inside the lock dialog as an announced alert in the error-text colour. No `alert()`. |
| Autosave failures | Stop retrying when the server refuses a save and show its message in the header; retry only on network or server failure. |
| Save status | One header status, announced, using the accessibility blink that stops after four blinks. |
| Error colour | Save and dialog errors use `--psy-locked-text`; all error text uses that one colour, other reds are for fills and accents (§2 rules). The dialog's reference number uses `--psy-text-highlighted`. |
| Labels and hints | Keep the design hints, the accessibility labels and pressed states, and the security character limits; tie each hint to its field; define each field once (§9 rule 3b). |
