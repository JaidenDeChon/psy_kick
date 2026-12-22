# psy_kick design audit, 2026-12-22

Audit of psy_kick against [`../design-system.md`](../design-system.md), read at `main` @ `2c47443`. The deep pass is on the **impressions worksheet** (`pages/session/[id]/capture.vue`), the form filled in during a session; everything else got the standard pass. Accessibility is audited separately; this document only notes where a design choice touches it.

## Result

The token layer is in good shape: one CSS file, full light/dark parity, Nuxt UI themed through it, very few raw colours. What drifts is the **component layer**: the app has five ways to draw a primary button, three copies of the text-field pattern, two different rank pickers for the same task, and 83 inline styles. The worksheet itself was dense mainly because it gave a newcomer no orientation (no lead, no help text, labels only), squeezed six inputs into three columns on phones, and hid whether anything was saved.

Fixed in this PR (worksheet): orientation line, help text under every CRV term, a visible save state with retry, a clearer selected chip, responsive field widths, distinct placeholders, and inline styles moved to classes. Nine decisions are open in the standard (D1–D9).

### Top fixes

1. **Worksheet orientation and save state** (fixed here): a newcomer now learns in one line that nothing is required, the order to work in, and that it saves, and the header always shows `saved`.
2. **One rank picker** (Broken): `judge.vue` and `review_others.vue` rank the same four images with different buttons, labels (`#1` vs `1`), selected colours and layout.
3. **One button system** (D4): 7 hand-built primary buttons across 6 files, each with its own padding, font and hover.
4. **Shared screen header and text field** (D6): 6 copies of the eyebrow+title, 3 copies of `.field`/`.micro`/`.input`.
5. **Snap the scales**: 11 breakpoints → 3, 20 durations → 3 tokens, stray type sizes (9/15/17/19 px) → roles.

### Scorecard

Counts on `main` before this PR, so a re-run can show progress.

| Check | Count | Notes |
|---|---|---|
| A1 colour literals in feature code | 14 | 9× `#fff` on signal/tan fills, 2× `rgba()` tan tints, 1× `#a83f2a`, 2× fallback `#1A1613` in SketchCanvas. Illustrations and the Google logo excluded. |
| A2 raw palette classes | 2 | `bg-black/60` dialog scrims (accepted as the one scrim) |
| A3 dark-mode gaps | 0 | – |
| A5 off-role type sizes | 9 | 9px ×3, 15px ×4, 17px, 19px |
| A6 literal radius `2px` | 41 | equal to `--psy-radius`; sweep later |
| A7 z-index | 3 | all named in the standard |
| A8 breakpoints | 11 widths | 480, 520, 540, 560, 600, 620, 640, 760, 880, 1040 + `pointer: coarse` |
| A9 raw `<button>` in feature code | 31 | of which ~12 are actions that should be `UButton`; chips, rank buttons, tabs, toolbar buttons are fine as custom controls |
| A10 duplicated composites | 5 patterns | see standard §8 |
| A11 override sprawl | 13 | the same inline `font-family`/`letter-spacing` on `UButton` |
| A15 durations in use | 20 distinct | 0.1–1s |
| A17 inline static styles | 83 | 16 on the worksheet (now 0), 21 on result, 13 on judge |

## Worksheet deep pass (`pages/session/[id]/capture.vue`)

Seen live on psy-kick.me at 1280 px and 500 px, light and dark. The flow: reference number and three stage dots, then five cards: ideogram + gestalt chips; six sensory inputs; dimensional chips + sketch; AOL log; notes; then `cancel_session` / `lock_session`.

| ID | Level | Finding | Fix | Status |
|---|---|---|---|---|
| W1 | Broken | **No orientation.** The page opens on a reference number and three dots. Nothing says that every field is optional, that order matters, or that it saves. A long form with no "how to fill this in" reads as a test. | One lead line under the reference: "Every field is optional. Work top to bottom and note whatever comes to you. It saves as you go." | Fixed |
| W2 | Broken | **CRV terms without help.** `ideogram_`, `gestalt_`, `dimensional_` are jargon; only the AOL card explains itself. The only other guidance is placeholders, which vanish on typing. | Persistent `.field-hint` under each label (sans 12 px, muted), one sentence each, plus one hint over the sensory grid. | Fixed |
| W3 | Broken | **Save state invisible.** `saving_` blinked in the bottom-right corner only while a request was in flight; there was never a `saved`, and a failed save was swallowed silently. | Header status: `saves_as_you_go` → `saving_` → `saved`; `not_saved · retrying` with a 5 s retry. The final save before lock, and a pending save when leaving the page, run once without the retry loop. | Fixed |
| W4 | In the way | **Six inputs in three columns at every width.** At 500 px each input is ~125 px and placeholders are cut off ("what color impres"). The ideogram pad shares its row with the gestalt chips and shrinks to ~200 px. | Sensory grid 3 → 2 columns under 640 px; ideogram row stacks under 540 px. | Fixed |
| W5 | In the way | **Selected chips barely differ from hover.** Selected was tan text + tan border + 8% tan wash; hover is tan border + darker text. In light mode the selected label is tan on paper (3.5:1). | Selected = tan border with a 1 px inset ring, 20% tan wash, highlighted text at 600 weight (mono, so no width shift). | Fixed |
| W6 | Taste | **Duplicate placeholders.** Smell and taste both said "any impression…". | Distinct examples: "smoky, fresh, salty…", "sweet, bitter, metallic…". | Fixed |
| W7 | In the way | **16 inline styles**, including `font-size` on `UInput`/`UTextarea` and the mono font repeated on 5 `UButton`s. | Scoped classes (`.capture-input`, `.mono-action`, `.dialog-*`), keeping the same values (13 px, no resize handle, italic aside). The dialog buttons' tracking moves from 0.05em to the shared 0.06em. | Fixed |
| W8 | Taste | **Dead colour override.** `:deep(.lock-btn)` overrode `--ui-color-primary-*`, but `UButton` reads `--ui-primary`, which is resolved at `:root`, so the lock button has always rendered tan. | Removed. Which colour the lock action should be is D5. | Fixed |
| W9 | In the way | **Unlabeled stage dots.** Three dots guess the stage from content (e.g. a dimensional chip jumps to stage 3). They don't name the cards and can't be used. | Label them and make them scroll to their card. | D1 |
| W10 | In the way | **The sensory card is the densest block** (six fields) though most sessions fill only a few. | Four visible, `+ smell, taste` toggle, auto-opened when filled. | D2 |
| W11 | Taste | **Two cards for two optional text areas.** AOL and notes each take a full card with 28 px padding, adding a screen of scroll on phones. | One "set aside" card with both. | D3 |
| W12 | In the way | **Lock action colour disagrees with itself.** Trigger tan (by accident, W8), confirm red (`color="error"`). Locking completes the session; red reads as destructive. | Tan primary for both, keep the warn tone and "irreversible" eyebrow. | D5 |
| W13 | Should fix | **`alert()` on lock/cancel failure** (`capture.vue:328`, `:346` on main). | Inline error in the dialog body in `--psy-locked-fg`. | Open, small follow-up |
| W14 | Taste | **10 px uppercase labels** with 0.18em tracking are hard to scan down a long form. | 11 px for form-field labels only. | D9 |
| W15 | Taste | **Session-flow pages use their own padding** (`24px 20px 80px`) instead of the screen rhythm; the worksheet starts tight to the top on desktop. | Fine for a focused flow; documented in the standard as the session-flow layout. | Accepted |

What already works and should stay: the card-per-stage grouping from PR #1, the order (gestalt → sensory → dimensional/sketch → set aside), the signal top rule marking where capture starts, the large sketch pad, cancel as a quiet ghost on the left with lock on the right, and the confirm dialog for the irreversible step.

## Ranking (judge and review_others)

| ID | Level | Finding | Where | Fix |
|---|---|---|---|---|
| R1 | Broken | Same task, two designs. Judge: full-width `#1…#4` buttons, tan wash when chosen, `UButton` submit. Review: 34 px `1…4` buttons, #1 signal fill and #2–4 tan fill, corner badges, hand-built `.btn` submit, a different header. | `pages/session/[id]/judge.vue:62-78`, `pages/review_others.vue:126-140` | One `RankPicker` composite; pick review_others' version (badges + #1 in signal) as the model, since it shows the order at a glance. |
| R2 | In the way | Judge renders the recorded impressions differently from review (chips vs a `dl`), and both show only color and texture of the six senses, so temp, sound, smell and taste never reach the ranking. | `judge.vue:12-44`, `review_others.vue:104-110` | One `ImpressionsSummary` composite used by both. |
| R3 | In the way | 13 inline styles on judge. | `judge.vue` | Scoped classes. |
| R4 | Should fix | `rgba(154, 123, 58, 0.12)` tint. | `judge.vue:327` | `color-mix(in srgb, var(--psy-tan) 20%, transparent)` with the standard's selected style. |
| R5 | Should fix | `.btn` family (signal, primary, ghost, idle) is a fourth button system. | `review_others.vue:392-406` | `UButton` (D4). |

## Whole-app findings

### Broken (fix first)

R1 above is the only item at this level outside the worksheet.

### In the way (fix next)

| ID | Check | Finding | Where | Fix | Effort |
|---|---|---|---|---|---|
| G1 | A10/A12 | Five primary-button implementations with different padding (12–16 px), family (sans vs mono) and hover. | `.primary` settings.vue:354, AuthDialog.vue:395, auth/reset.vue:174, NewSessionDialog.vue:99; `.card-begin` sessions.vue:440; `.begin-button` index.vue:93; `.resume-button` sessions.vue:307; `.btn--*` review_others.vue | `UButton` with `app.config.ts` defaults (D4) | small refactor, 7 files |
| G2 | A10 | Screen header copied in 6 pages (identical values). | sessions, settings, history, leaderboard, stats, review_others | global classes (D6) | mechanical |
| G3 | A10/A9 | Text field pattern (`.field` + `.micro` + `.input`) copied 3×, hand-built `<input>`. | settings.vue:304-330, AuthDialog.vue:344-376, auth/reset.vue:134-158 | `UInput` + `.field-label` + `.field-hint` (standard §9) | small refactor |
| G4 | A11 | `style="font-family: var(--psy-font-mono); letter-spacing: 0.06em"` on 13 `UButton`s. | capture (fixed), cool-down, judge, reveal, result, HowThisWorksDialog | `ui.button.slots.base` in `app.config.ts` (D4) | mechanical |
| G5 | A17 | 83 inline static styles (67 after this PR). | result 21, judge 13, StatsInfoModal 9, reveal 7, cool-down 6 | scoped classes | mechanical, 8 files |
| G6 | A8 | 11 breakpoint widths. | see scorecard | 560 / 880 / 1040 | mechanical |
| G7 | A10 | `AuthDialog` copies `DialogShell`'s chrome instead of using it. | AuthDialog.vue | wrap in `DialogShell` | small refactor |

### Taste (tidy when touching the file)

| ID | Check | Finding | Where | Fix |
|---|---|---|---|---|
| T1 | A1 | `#fff` text on signal/tan fills ×9 | sessions, index, settings, AuthDialog, NewSessionDialog, auth/reset, review_others | `--psy-on-signal` (D7) |
| T2 | A15 | 20 distinct durations | all pages | `--psy-dur-*` (D8) |
| T3 | A5 | 9 px (stats ×2), 15 px (sessions, index, NewSessionDialog, ProtocolSteps), 17 px (ProtocolSteps), 19 px (review_others) | – | nearest role |
| T4 | A6 | 41 literal `2px` radii | everywhere | `var(--psy-radius)` |
| T5 | A1 | Mobile nav scrim `rgba(0,0,0,.5)` vs dialog `bg-black/60` | layouts/default.vue:463 | one scrim value |
| T6 | A16 | `.psy-panel` is used once (lock dialog summary); `--psy-radius-sm` used once | main.css | keep, documented |
| T7 | – | SketchCanvas toolbar dividers disappear in dark mode | components/SketchCanvas.vue | divider on `--psy-line-strong` |

## Notes for the accessibility audit

These came out of design choices; the fixes belong to the accessibility work.

- **Filled tan with paper text is 3.54:1** in light mode (`--psy-tan` #9A7B3A on `--psy-bg` #F6F1E5): primary buttons, `.rank-btn--on`, `.candidate-badge--on`, `.card-begin`. primary-600 (#84692F) would give 4.61:1. If the light `--psy-tan` changes, change it in `main.css` so every use follows. The new chip selected state avoids this pairing.
- `--psy-text-faint` on cards is 3.29:1; the standard limits it to decorative labels. The worksheet's new help text uses `--psy-text-muted` (6.57:1).
- The chips are toggles; they'd want `aria-pressed`. Not added here to keep out of the accessibility PR's way.
- The new save status has `role="status"` so the change is announced politely.

## Not checked

- Figma: no file linked from the repo, and the Figma connector isn't connected.
- Signed-in screens beyond what an anonymous visitor sees (settings, review_others' ranking state) were read in code only.
- No local build or type check (installing dependencies needs your OK); the Netlify deploy preview is the build check for this PR.
