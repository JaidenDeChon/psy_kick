# Accessibility standard

psy_kick targets **WCAG 2.2 Level AA** on every page, in both colour modes, at every width down to 320 CSS px. This document is the house standard: it records how the app already works where that work is sound, and the rules that close the gaps. When it and a checklist disagree, this wins, unless following it would leave an AA failure.

Visual design lives elsewhere. This standard only constrains visuals where AA requires it: contrast, focus visibility, target size, motion and colour-only meaning.

Rules marked **(tested)** are checked by `tests/accessibility.test.ts` (`bun run test:a11y`). Everything else is checked by hand with the list in §12.

## 1. Stack and what the framework already does

- Nuxt 4, Nuxt UI 4 (on Reka UI), Tailwind 4. Nuxt UI primitives (`UModal`, `UButton`, `UInput`, `UTextarea`, `USwitch`) bring roles, focus trapping, Escape handling and keyboard support. Use them for any dialog, menu, select, tabs or switch rather than building your own.
- The app adds its own chrome on top of them (`DialogShell`, `AuthDialog`, custom `.btn`, `.tag-chip`, `.rank-btn` buttons). Everything the app adds is covered below.
- Global accessibility CSS is in `assets/css/main.css` under "Accessibility base". It is unlayered on purpose so it beats Nuxt UI's layered utilities.

## 2. Page structure

- **Language.** `<html lang="en">` is set in `nuxt.config.ts` (3.1.1). **(tested)**
- **Titles.** Every page except home calls `usePageTitle('…')` with a short, unique title; `app.vue` appends "· psy_kick". Home keeps the full product title (2.4.2). Never put personal data (email, handle) in a title. **(tested)**
- **Route changes.** `<NuxtRouteAnnouncer>` in `app.vue` reads the new title after client-side navigation, and the layout moves focus to `<main>` so keyboard users start at the top of the new page (2.4.3, 4.1.3). **(tested)**
- **Landmarks.** One `<header>` (mobile bar), one `<aside id="site-sidebar">` holding `<nav aria-label="Main">`, one `<main id="main" tabindex="-1">`. Page sections that need a name use `<section aria-labelledby>`. **(tested: one main)**
- **Skip link.** The first focusable element is "Skip to main content" (`.skip-link`), visible on focus (2.4.1). **(tested)**
- **Headings.** Each page has exactly one visible-or-hidden `h1`, then `h2`/`h3` in order (1.3.1). Visual size comes from classes; Tailwind's preflight makes `h1`–`h6` unstyled, so swapping a `div` for a heading changes nothing visually. Where a page's visible title is a code-like label (`target_revealed`, a reference number), the heading may add `sr-only` words that say what the page is. **(tested: every page has an h1)**
- **Lists and tables.** Repeated items are lists (`ul`/`li`); label/value groups are `dl`; tabular data is a table. Where a table is laid out with CSS grid rows, keep the layout and add ARIA table roles (`role="table"`, `row`, `columnheader`, `cell`), as the leaderboard and stats standings do. A visual-only column header row is `aria-hidden`, and each cell carries an `sr-only` label instead, as the history list does.

## 3. Names and semantics

- **Native elements first.** Actions are `<button type="button">` (or `type="submit"` in a form); navigation is `<NuxtLink>`. A button that only navigates should be a link (home "begin_session", "resume_session"). No `@click` on `div`, `span`, `li`, `p` or `section`; the one allowed exception is the drawer backdrop, a mouse shortcut beside the Menu button and Escape. **(tested)**
- **Every `<button>` declares `type`.** **(tested)**
- **No control inside a link.** A row that links somewhere and also holds a control uses the stretched-link pattern: the link wraps the row's title and its `::after` covers the row; the control sits beside it with `position: relative; z-index: 1` (history rows). **(tested)**
- **Icon and glyph buttons** have an `aria-label` (sketch toolbar, sign out, close, info). Decorative glyphs inside text buttons (`✕ `, `▩ `, `⚙ `, `→`, `ⓘ `) are wrapped in `<span aria-hidden="true">`. Decorative SVGs get `aria-hidden="true"`. **(tested: buttons without text have a name)**
- **Label in name.** When a control has visible text, its accessible name contains that text (2.5.3). Add context with `aria-describedby` or `sr-only` text, not by replacing the label (e.g. the cancel/resume buttons on /sessions are described by their session).
- **Toggle buttons** (chips, rank buttons, filters, drawing tools, sign-in/sign-up switch) carry `aria-pressed`. A set of toggles sits in `role="group"` named by its visible label (`aria-labelledby`) or an `aria-label` that gives context ("rank for candidate_b"). A button whose label changes with its state ("pause_animation" / "play_animation") does not also use `aria-pressed`. **(tested)**
- **Images.** Meaningful images have `alt` that says what they are: a revealed target uses its caption; candidates use their candidate label. A thumbnail that sits next to text naming the same thing uses `alt=""`. Every `<img>` has an `alt` attribute. **(tested)**
- **Sketch canvases.** `SketchCanvas` takes a `label`. Editable, the canvas is named "<label> drawing area" and described as optional; locked, it is `role="img"` named by its label, or "<label>: nothing drawn" when empty. Freehand drawing is path-dependent, so it's exempt from keyboard operation (2.1.1 exception); the text fields always offer another way to record impressions.
- **Charts.** A chart is `role="img"` with a text summary of what it shows (`aria-describedby`), and the numbers it plots are also on the page as text (1.1.1). Decorative bars (`RateBar`, progress tracks) are `aria-hidden` when the value is in text next to them.
- **Dialogs.** Every `UModal` gets a `title` (and, where useful, a `description`). Nuxt UI renders them as the dialog's visually hidden `DialogTitle`/`DialogDescription`, which name the dialog. `DialogShell` and `AuthDialog` keep their visible terminal header for looks but mark it `aria-hidden` so the title isn't read twice. Use `DialogShell` for any new dialog. **(tested)**

## 4. Forms

- **Labels.** Every field has a programmatic label: `<label for>` matching the field's `id` (pass `id` to `UInput`/`UTextarea`). A placeholder is never the label (1.3.1, 3.3.2). **(tested: every `<label>` has `for`)**
- **Hints.** Format rules are shown as text under the field and tied with `aria-describedby` before anyone gets them wrong (3.3.2): usernames "3–20 characters · letters, numbers, underscores", passwords "at least 6 characters". `pattern` fields also get a `title` so the browser's own error message names the rule (3.3.3).
- **Required fields.** Forms here are short and every field in them is required, so `required` plus the browser's validation is enough. If a form ever mixes optional and required fields, mark required ones in text, not colour alone.
- **Errors.** Form-level errors render in a `role="alert"` element next to the submit button, in `--psy-locked-text` (3.3.1). A field-specific error goes under its field and is added to that field's `aria-describedby`.
- **Results.** Success and error messages that appear without a page change sit inside a live region that is mounted before the message appears (`role="status"` wrapper, as in settings) (4.1.3).
- **Autocomplete.** Personal-data fields carry `autocomplete` (`username`, `email`, `current-password`, `new-password`) (1.3.5). Sign-in never blocks paste or password managers (3.3.8).
- **Toggle groups as fields.** A set of chips that records an answer (gestalt, dimensional) is a `role="group"` labelled by its field label, with `aria-pressed` on each chip (see §3).
- **Field boundaries** use `--psy-field-border` (§6).

## 5. Keyboard and focus

- **Everything works by keyboard** in a logical order; no positive `tabindex` (2.1.1, 2.4.3). **(tested)**
- **One focus ring.** `:focus-visible { outline: 2px solid var(--psy-focus); outline-offset: 2px }` in `main.css` applies to every control, Nuxt UI's included (2.4.7). Don't remove outlines on controls; text inputs may add a border or shadow change on top of the ring. `outline: none` is allowed only on programmatic focus targets that aren't controls (`#main`, view headings with `tabindex="-1"`). **(tested)**
- **Off-canvas drawer.** Below 880 px the sidebar is a drawer. While closed it is `inert`; the Menu button has `aria-expanded` and `aria-controls`; Escape closes it and returns focus to the Menu button.
- **Views that swap in place.** When a button's own view is replaced (review_others: intro → ranking → result → next ranking), focus moves to the new view's heading (`tabindex="-1"`).
- **Prefer `aria-disabled` over `disabled`** for a button that becomes unavailable while focused (the how_this_works back/next buttons at either end), and guard the handler; a native `disabled` button drops focus to the page. Submit buttons that are disabled until a form is complete are fine when the instructions say what's needed.
- **Focus not obscured.** Sticky panels (judge and review impressions) sit beside content, never over it (2.4.11).

## 6. Colour and contrast

All colours come from tokens in `assets/css/main.css`. Fix contrast by changing a token, never with a one-off value in a component. **(tested: every pair below, in both modes)**

**Surfaces:** `--ui-bg`, `--psy-bg-base`, `--psy-bg-inset`, `--ui-bg-elevated` (page surfaces), and `--psy-bg-panel` (the raised panel).

**Text, 4.5:1 on every surface including the panel:**

| Token | Use | Light (on base / panel) | Dark (on base / panel) |
|---|---|---|---|
| `--ui-text`, `--ui-text-toned`, `--ui-text-highlighted` | body and headings | 9.7+ / 8.6+ | 10.9+ / 8.5+ |
| `--ui-text-muted` | secondary text | 6.6 / 5.8 | 8.6 / 6.7 |
| `--ui-text-dimmed` (`--psy-text-faint`) | the quietest text allowed | 5.4 / 4.8 (`#675E4F`) | 6.1 / 4.75 (`#9C927C`) |
| `--ui-primary` (`--psy-tan`) | tan labels, terms, tan-filled buttons | 6.1 / 5.5 (primary-700) | 8.2 / 6.3 (primary-400) |
| `--psy-locked-text` | the only colour for error and warning text, app-wide **(tested)** | 5.1 / 4.5 (`#A8412D`) | 6.3 / 4.9 (`--psy-locked-fg`) |
| `--psy-hit` | hit results | 5.4 / 4.8 (`#296B3E`) | 6.4 / 5.0 (`#4FA86A`) |
| `--psy-miss` | miss results (= dimmed) | 5.4 / 4.8 | 6.1 / 4.75 |

`--ui-text-dimmed` is the floor: there is no lighter text token. Placeholder text uses it too.

**Signal blue** (`--psy-signal`) is text, borders and icons on the page surfaces only (light 4.6:1 on base, dark 4.7:1). It doesn't reach 4.5:1 on the raised panel or Nuxt UI's elevated fill, so text on those uses `--ui-text-highlighted` instead (the lock dialog's reference number).

**Filled surfaces with text on them:**

- Signal-filled buttons and the #1 rank use `--psy-signal-fill` (signal-600 in both modes) with `--psy-on-signal` (white): 5.5:1; hover `--psy-signal-fill-hover` (signal-700), 8.2:1. Never put white text on `--psy-signal` directly (dark-mode signal-500 is 4.0:1).
- Tan-filled buttons, chips and ranks put `--psy-bg` on `--ui-primary`: 6.5:1 light, 8.4:1 dark. Nuxt UI solid primary buttons put `--ui-text-inverted` on it: 7.3:1 light.
- Error buttons use `--ui-error` (red-600 light, 4.8:1 with white; red-400 dark).

**Non-text, 3:1:**

- `--psy-field-border` (neutral-400) for every text field, textarea and the switch's off state: 3.2–3.7:1 light, 4.5–5.0:1 dark. Nuxt UI inputs are re-coloured to it in `main.css`. Decorative rules stay on `--psy-line` and `--psy-line-strong`, which are below 3:1 on purpose and must not be the only boundary of a control.
- `--psy-focus` (= signal) for the focus ring: at least 3:1 on every surface, panel included.

**Colour is never the only signal** (1.4.1). Selected chips show a ✓ as well as tan; chosen ranks are filled, not just tinted; hit and miss are words ("HIT.", "miss"), not only green and grey. The capture stage dots also have `sr-only` text; see §13 for their visual cue.

## 7. Target size

Interactive targets are at least 24×24 CSS px, or spaced so a 24 px circle on each doesn't touch another target (2.5.8). Inline text links inside a sentence are exempt. Small icon buttons get `min-width`/`min-height: 24px` (the history ⓘ). The sketch toolbar's buttons are 28 px.

## 8. Motion

- **Nothing blinks or loops for more than five seconds without a pause control** (2.2.2). Blinking cursors use `.psy-cursor-blink`, which runs four cycles (~4.6 s) and ends visible. **(tested: no `infinite` animation outside the illustrations)**
- **Looping illustrations** (`components/illustrations/crv`) take a `paused` prop. Wherever one is shown, a "pause_animation" / "play_animation" button sits under it (cool-down, how_this_works). **(tested)**
- **Reduced motion.** Every illustration honours `prefers-reduced-motion: reduce` by showing its end state; CSS animations and transitions that move or scale are turned off or reduced to a fade under it. **(tested for the illustrations)**
- Decorative illustrations are `aria-hidden="true"`; the copy around them carries the meaning.

## 9. Dynamic content and status messages

Announce changes that happen without a page load, through a live region that's already mounted (4.1.3):

- Loading placeholders (`loading_`) are `role="status"`.
- Rank changes on judge and review_others are announced, including a rank that moves off another candidate ("Candidate 2 ranked #1. Candidate 3 is now unranked.").
- The capture page's save status (in the worksheet header) is a polite `role="status"`.
- The reveal page announces "Target revealed." when the image appears.
- The how_this_works step counter reads "Step 2 of 8".
- Errors are `role="alert"` (§4).

## 10. Copy

- The interface's `snake_case` labels are part of the design. They are fine as visible text, but a field label, dialog title or heading that a screen reader reads should still make sense: dialog titles are plain words ("Sign in", "Lock this session?"); an `sr-only` prefix can add context where the visible label is code-like.
- Labels describe what's accepted: the sign-in identity field is "username or email".

## 11. Privacy in accessible names

Accessible names, `title`, `aria-*` and page titles can show up in screen-reader output, tooltips, browser history and screen shares. Don't put an email address or other private data in them. Public handles and session reference numbers are fine.

## 12. Testing

**Automated:** `bun run test:a11y` checks the rules marked **(tested)** from source, with no packages beyond Bun. Run it before every PR that touches UI.

**Manual, before a release or for any new page:**

1. Keyboard only: Tab through every page from the skip link. Every control is reachable, the focus ring is always visible, nothing traps focus, Escape closes dialogs and the drawer.
2. Screen reader (VoiceOver or NVDA): each page announces its title on navigation; headings list makes sense; every control has a name and state; rank changes and form messages are announced.
3. Zoom to 200% and narrow to 320 px: no horizontal scrolling of page content, nothing cut off (1.4.4, 1.4.10).
4. Text spacing bookmarklet: nothing clips (1.4.12).
5. Both colour modes, and `prefers-reduced-motion: reduce` on.
6. Any new colour: add the pair to the test.

## 13. Open items

- **Capture stage dots** tell sighted users which stage they're on by colour (active blue, done tan, pending grey). Screen readers get text. A visible text or shape cue is a design decision for the design audit.
- **Arrow glyphs** (`→`) at the end of button labels are left in the name in a few Nuxt UI buttons; screen readers may read "right arrow". Wrap them in `aria-hidden` spans when those buttons are next touched.
- **Candidate and target images** have no text description beyond their label or caption; the data has no descriptions to offer. Judging is inherently visual.
- **Sketching** can't be done from a keyboard (exempt, see §3); the text fields are the alternative.
- **Dark-mode signal on Nuxt UI's elevated fill** is 4.4:1; nothing uses that pair today. Keep it that way or lighten dark `--psy-signal`.
- **Not yet checked in a browser:** this standard and its fixes were written from the source. The manual list in §12 should be run once on a deploy preview.
