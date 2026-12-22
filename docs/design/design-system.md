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
| Status | `--psy-locked`, `--psy-locked-fg`, `--psy-hit`, `--psy-miss` | – | single values, see status map |

### Semantic tokens

| Token | Light | Dark | Use for |
|---|---|---|---|
| `--psy-bg` (= `--ui-bg`) | `#F6F1E5` | `#0E0C0B` | page background |
| `--psy-bg-base` | `#F1EBDD` | `#131110` | cards (`.psy-card`), sidebar, dialogs |
| `--psy-bg-panel` (= `--ui-bg-accented`) | `#E7DEC8` | `#2C2823` | raised panels, active nav row, chips on hover |
| `--psy-bg-inset` | `#FBF7EC` | `#0E0C0B` | field and canvas wells |
| `--psy-line` (= `--ui-border`) | `#D2C7AC` | `#2C2823` | hairlines, card borders |
| `--psy-line-strong` (= `--ui-border-accented`) | `#BCAF8E` | `#3A352E` | control borders (inputs, ghost buttons, chips) |
| `--psy-text` (= `--ui-text`) | `#1A1613` | `#ECE4D2` | body text |
| `--psy-text-highlighted` | `#0E0C0B` | `#FFFFFF` | headings, selected state text |
| `--psy-text-muted` | `#5A5142` | `#B8AE99` | secondary text, help text, field labels |
| `--psy-text-faint` (= `--ui-text-dimmed`) | `#8A8068` | `#766D5E` | decorative labels only (eyebrows, counters); not for text a user must read |
| `--psy-tan` (= `--ui-primary`) | primary-500 `#9A7B3A` | primary-400 `#CDA463` | brand accent, primary action, selected/active marks |
| `--psy-signal` | signal-600 `#0063DB` | signal-500 `#007BFF` | the perception moment (see principles) |
| `--psy-signal-glow`, `--psy-signal-wash` | 28% / 8% | 55% / 14% | glow and tint of signal; only via `.psy-glow`, `.psy-glow-text` or as a hover wash |
| `--psy-on-signal` *(new, see D7)* | `#FFFFFF` | `#FFFFFF` | text on a signal fill |

### Status map

Defined once; a screen never picks its own colour for these states.

| State | Token | Use |
|---|---|---|
| Hit | `--psy-hit` (`.hit-badge`) | correct target, correct crowd read |
| Miss | `--psy-miss` (`.miss-badge`) | incorrect read |
| Locked / irreversible / error | `--psy-locked` (fill, rule), `--psy-locked-fg` (text) | locked sessions, irreversible-action warnings, error messages |
| Unranked / empty | `--psy-text-faint` + `--psy-line-strong` | empty counters and badges |

### Rules

- **Selected state** (chips, rank buttons, toggles): `--psy-tan` border plus a 1 px inset ring, a 20% tan wash (`color-mix(in srgb, var(--psy-tan) 20%, transparent)`), and `--psy-text-highlighted` text at weight 600. Don't rely on a text-colour change alone.
- **Filled tan with paper text** (`background: var(--psy-tan); color: var(--psy-bg)`) is 3.5:1 in light mode. Use it only for large or bold labels until the accessibility work settles the light `--psy-tan` value (see audit).
- **Overlays:** one scrim, `bg-black/60 backdrop-blur-sm` (dialogs). The mobile nav scrim (`rgba(0,0,0,.5)`) should move to the same value. Don't add a third.
- **Tints** use `color-mix()` on a token, never a literal `rgba()` of a brand colour.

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
| Help text | sans | 12px / 1.5 | 400 | 0 | sentence | `.field-hint` |
| Field label / micro-label | mono | 10px | 500 | 0.18em | upper, snake_ with trailing `_` | `.label-mono`, `.field-label` |
| Action | mono | 13px (lg buttons 14px) | 400–600 | 0.06em | snake_case | `UButton` + `.mono-action` |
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

## 6. Motion

| Token (proposed, D8) | Value | Use |
|---|---|---|
| fast | 120 ms | hover, colour and border changes |
| base | 200 ms | stage dots, small state changes, drawer (today 180 ms) |
| slow | 300–450 ms | reveal transitions |
| illustration | free | the `illustrations/crv/*Loop` components |

Easing: `ease` for UI, linear/`step-end` for the blinking cursor. Every looping or blinking animation stops under `prefers-reduced-motion: reduce`.

## 7. Iconography

There is no icon library in feature code. The system uses **Unicode glyphs** as icons (`⌂ ◎ ▤ ◴ ≡ ⊞ ✕ ▩ ⓘ ⎋ →`), which suits the terminal look, plus hand-drawn 14 px SVGs in the sketch toolbar.

- Keep glyphs for nav, actions and inline marks; one glyph per meaning (✕ = cancel/close, → = proceed, ▩ = lock, ⓘ = explain).
- An icon-only control has an `aria-label` (the accessibility audit owns the details).
- Nuxt UI's bundled Iconify icons are allowed only inside Nuxt UI components that require one (none do today). Don't mix a second icon style into feature code.

## 8. Components

### Primitives (Nuxt UI)

| Component | Allowed | Default | Notes |
|---|---|---|---|
| `UButton` | `color`: `primary`, `neutral`, `error`; `variant`: `solid`, `outline`, `ghost`; `size`: `xs`, `md`, `lg` | `color="primary"` (app.config) | Mono label via `.mono-action` until D5 moves it into `app.config.ts`. One solid primary per view. `error` only for the confirm button of a destructive dialog. |
| `UInput` | `size="sm"`/`md`, `variant="outline"` | – | Label above (`.field-label`), help text under the label, placeholder only for examples. |
| `UTextarea` | `rows` 3–5 | – | Same as `UInput`. |
| `UModal` | only through `DialogShell` | – | – |
| `USwitch` | settings toggles | – | – |

### Composites

| Component | Purpose | Notes |
|---|---|---|
| `DialogShell` | every dialog: eyebrow, title, body, footer | tones `faint`, `signal`, `warn`; footer buttons right-aligned, cancel (ghost) left of confirm |
| `SketchCanvas` | ideogram and sketch pads | `size` `small`/`normal`; `locked` for read-only |
| `ProtocolSteps`, `HowThisWorksDialog`, `ScoreInfoDialog`, `StatsInfoModal` | explainers | – |
| `RateBar` | hit-rate bar | – |
| `AuthDialog` | sign in / up / reset | predates `DialogShell`; copies its chrome (audit A10) |

### Shared classes (in `main.css`)

`.psy-card` (default card), `.psy-panel` (raised panel), `.label-mono`, `.mono`, `.ref-token`, `.signal-top`, `.signal-text`, `.hit-badge`, `.miss-badge`, `.locked-badge`, `.psy-glow`, `.psy-glow-text`.

### Patterns that should be shared but aren't yet

| Pattern | Copies today | Proposal |
|---|---|---|
| Screen header (eyebrow + title) | 6 pages | `ScreenHeader` component (D6) |
| Text field (`.field` + `.micro` + `.input`) | settings, AuthDialog, auth/reset | use `UInput` with the field pattern below |
| Primary button (`.primary`, `.btn--primary`, `.card-begin`, `.begin-button`, `.resume-button`) | 7 | `UButton` (D4) |
| Tag chip (`.tag-chip`) | capture, judge | `TagChip` or a global class |
| Rank buttons (`.rank-btn`) | judge, review_others | one `RankPicker` |

## 9. Forms

psy_kick's main form is the impressions worksheet (`pages/session/[id]/capture.vue`). These rules go beyond the accessibility baseline; they're about making a long, optional form feel light.

1. **Say what kind of form it is up front.** One lead line under the title: whether fields are required, what order to work in, and how saving works.
2. **Group by task, one group per card**, in the order the user works (for CRV: gestalt → sensory → dimensional/sketch → set-aside). Separation by cards and spacing does the work of headings.
3. **Labels above fields**, mono micro-label style. **Help text under the label**, sans 12 px muted, for every term a newcomer may not know. **Placeholders are examples only**, never the only instruction, and differ per field.
4. **Field width follows the expected answer.** One-word answers get ~150 px+ columns: three per row on desktop, two under 640 px, never narrower than the placeholder. Free text and drawing pads take the full card width.
5. **Optional is the default.** Don't mark optional fields one by one; say it once in the lead. If a field ever becomes required, mark that one field.
6. **Progressive disclosure for the long tail.** Fields most sessions leave empty sit behind a quiet "+ more" toggle, opened automatically when they hold a value (D2).
7. **Autosave is visible.** The header always shows the save state: `saves_as_you_go` → `saving_` → `saved`, and `not_saved · retrying` on failure. Never a status that only appears while saving.
8. **Selection chips** are toggles with the selected style in section 2; their order is fixed and alphabetical only when there's no natural order.
9. **One primary action at the end**, right-aligned; the escape action (`✕ cancel_session`) is a neutral ghost on the left. Irreversible steps confirm in `DialogShell` with tone `warn`.
10. **Errors** appear inline next to the thing that failed (in the dialog for a failed lock), in `--psy-locked-fg`, never as a browser `alert()`.

## 10. Implementation rules

- **Where tokens live:** `assets/css/main.css` only. To add one: add the light value in `:root`, the dark value in `.dark`, and a row in section 2.
- **Nuxt UI defaults** go in `app.config.ts` (`ui.<component>.defaultVariants`, `slots`), not repeated per instance.
- **Banned in feature code:** hex/`rgb()` literals (illustrations and the Google logo excepted), raw Tailwind palette classes, inline `style=` for static values, `!important` (except the existing `pointer: coarse` 16 px input rule and reduced-motion resets), new z-index values not in section 5, a second icon set, `alert()`.
- **Arbitrary values** (`w-[420px]`, `text-[13px]`) only with a reason; prefer a scoped class on tokens.
- **Scoped CSS is fine** — it's how this app is built — but a class copied into a second file is a sign it belongs in `main.css` or a component.

## Decisions

Open questions for Jaiden. Each has a recommendation; nothing here is applied yet.

| # | Question | Options | Recommendation |
|---|---|---|---|
| D1 | Should the worksheet's stage dots carry labels? Today three unlabeled dots guess the stage from what's filled in. | a) keep dots; b) label them `gestalt · sensory · form` and let a click scroll to the card; c) drop them | **b.** Gives the cards names without bringing back the per-card headings removed in PR #1. |
| D2 | Collapse the less-used senses? | a) all six visible; b) color, texture, temp, sound visible, `+ smell, taste` toggle (auto-open when filled) | **b.** Cuts the densest card by a third. Which four stay visible is your call; if your sessions use smell or taste often, swap them in. |
| D3 | Merge the two free-text cards (`aol_log` and `notes_`)? | a) keep two cards; b) one "set aside" card with both fields; c) b, with notes behind `+ notes` | **b.** Two short optional text areas in two full cards add a screen of scrolling. |
| D4 | One button system | a) `UButton` everywhere (move the 7 hand-built primary buttons and `.btn` family over); b) a global `.psy-btn` class set | **a.** Nuxt UI is already installed and themed; one place to change. |
| D5 | Lock action colour | a) tan primary trigger and tan confirm; b) red (`--psy-locked`) for both, as the dead CSS intended | **a.** Locking finishes the session; it isn't destructive. Keep the `irreversible` warn tone in the dialog. Today the trigger is tan and the confirm is red. |
| D6 | Share the screen header | a) `ScreenHeader` component; b) global `.screen-eyebrow`/`.screen-title` classes | **b** first (zero markup change), a later if it grows props. |
| D7 | Text on signal fills (`#fff` ×9) | add `--psy-on-signal` token | **Yes.** Mechanical. |
| D8 | Motion tokens | add `--psy-dur-fast/base/slow` (120/200/300 ms) and snap the 20 durations in use | **Yes.** |
| D9 | Field label size | keep 10 px mono, or 11 px for labels on form fields only | **11 px on form fields.** 10 px uppercase with 0.18em tracking is hard to scan in a long form; eyebrows can stay 10 px. |
