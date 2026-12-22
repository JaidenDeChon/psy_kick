/**
 * Accessibility checks — the rules in docs/development/accessibility.md that
 * can be tested from source alone. Runs with Bun's built-in test runner and
 * needs no packages: `bun test tests/accessibility.test.ts`.
 *
 * Each test names the standard's section it enforces. What these checks can't
 * see (real rendering, screen-reader output, keyboard flow) is covered by the
 * manual checklist in §12 of the standard.
 */
import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = join(import.meta.dir, '..')

function walk(dir: string, ext: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...walk(p, ext))
    else if (p.endsWith(ext)) out.push(p)
  }
  return out
}

const read = (p: string) => readFileSync(p, 'utf8')
const rel = (p: string) => relative(ROOT, p)

/** The <template> block of a .vue file, with HTML comments removed. */
function template(src: string): string {
  const start = src.indexOf('<template>')
  const end = src.lastIndexOf('</template>')
  if (start === -1 || end === -1) return ''
  return src.slice(start, end).replace(/<!--[\s\S]*?-->/g, '')
}

/** The <style> blocks of a .vue file (or a whole .css file), comments removed. */
function styles(src: string, isCss = false): string {
  const css = isCss ? src : [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n')
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

const VUE_FILES = [...walk(join(ROOT, 'pages'), '.vue'), ...walk(join(ROOT, 'components'), '.vue'), ...walk(join(ROOT, 'layouts'), '.vue'), join(ROOT, 'app.vue')]
const PAGE_FILES = walk(join(ROOT, 'pages'), '.vue')
const ILLUSTRATIONS = join(ROOT, 'components', 'illustrations')
const isIllustration = (p: string) => p.startsWith(ILLUSTRATIONS)

/** Every opening tag in a template, as { name, attrs, index }. */
function tags(tpl: string) {
  return [...tpl.matchAll(/<([A-Za-z][\w-]*)((?:\s+[^\s>=/][^\s>=]*(?:=(?:"[^"]*"|'[^']*'))?)*)\s*\/?>/g)]
    .map(m => ({ name: m[1]!, attrs: m[2] ?? '', index: m.index ?? 0 }))
}
const hasAttr = (attrs: string, name: string) =>
  new RegExp(`(?:^|\\s)(?::|v-bind:)?${name}(?:=|\\s|$)`).test(attrs)

// ── §2 Page structure ────────────────────────────────────────────────────────
describe('§2 page structure', () => {
  test('the document language is set (WCAG 3.1.1)', () => {
    expect(read(join(ROOT, 'nuxt.config.ts'))).toMatch(/htmlAttrs:\s*\{\s*lang:\s*'en'/)
  })

  test('client-side navigation is announced (WCAG 4.1.3)', () => {
    expect(template(read(join(ROOT, 'app.vue')))).toContain('<NuxtRouteAnnouncer')
  })

  test('the layout has a skip link to a focusable main landmark (WCAG 2.4.1)', () => {
    const tpl = template(read(join(ROOT, 'layouts', 'default.vue')))
    expect(tpl).toMatch(/<a href="#main" class="skip-link"/)
    expect(tpl).toMatch(/<main id="main"[^>]*tabindex="-1"/)
    expect(tpl.match(/<main\b/g)?.length).toBe(1)
  })

  test('every page except home sets its own title (WCAG 2.4.2)', () => {
    const missing = PAGE_FILES
      .filter(p => !p.endsWith(join('pages', 'index.vue')))
      .filter(p => !/usePageTitle\('[^']+'\)/.test(read(p)))
      .map(rel)
    expect(missing).toEqual([])
  })

  test('every page has an h1 (WCAG 1.3.1, 2.4.6)', () => {
    // ScreenHeader (design standard §8, D6) renders the page's h1 from its title.
    const missing = PAGE_FILES.filter(p => !/<h1\b|<ScreenHeader\b/.test(template(read(p)))).map(rel)
    expect(missing).toEqual([])
  })
})

// ── §3 Names and semantics ───────────────────────────────────────────────────
describe('§3 names and semantics', () => {
  test('click handlers live on buttons and links, not on generic elements (WCAG 2.1.1, 4.1.2)', () => {
    // Pointer-only conveniences that duplicate a keyboard path are allowed here,
    // each with its reason. Add to this list only with a reason.
    const allowed = new Set([
      'layouts/default.vue: div.nav-backdrop', // mouse shortcut; the Menu button and Escape close the drawer
    ])
    const found: string[] = []
    for (const p of VUE_FILES) {
      for (const t of tags(template(read(p)))) {
        if (!/^(div|span|li|p|section|article|img|td|tr|ul|aside|header|footer)$/.test(t.name)) continue
        if (!/\s@click(?:\.[\w.]+)?=/.test(t.attrs)) continue
        const cls = t.attrs.match(/\sclass="([^"]*)"/)?.[1]?.split(/\s+/)[0]
        const key = `${rel(p)}: ${t.name}${cls ? `.${cls}` : ''}`
        if (!allowed.has(key)) found.push(key)
      }
    }
    expect(found).toEqual([])
  })

  test('no positive tabindex (WCAG 2.4.3)', () => {
    const found = VUE_FILES.filter(p => /tabindex="[1-9]/.test(template(read(p)))).map(rel)
    expect(found).toEqual([])
  })

  test('every <img> has an alt attribute (WCAG 1.1.1)', () => {
    const found: string[] = []
    for (const p of VUE_FILES) {
      for (const t of tags(template(read(p)))) {
        if (t.name === 'img' && !hasAttr(t.attrs, 'alt')) found.push(rel(p))
      }
    }
    expect(found).toEqual([])
  })

  test('every <button> declares its type', () => {
    const found: string[] = []
    for (const p of VUE_FILES) {
      for (const t of tags(template(read(p)))) {
        if (t.name === 'button' && !hasAttr(t.attrs, 'type')) found.push(rel(p))
      }
    }
    expect([...new Set(found)]).toEqual([])
  })

  test('buttons with no text have an accessible name (WCAG 4.1.2)', () => {
    const found: string[] = []
    for (const p of VUE_FILES) {
      const tpl = template(read(p))
      for (const m of tpl.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
        const attrs = m[1]!
        // Visible text = content minus tags, minus anything aria-hidden.
        const text = m[2]!
          .replace(/<([a-z]+)[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, '')
          .replace(/<[^>]+\/>/g, '')
          .replace(/<[^>]+>/g, '')
          .replace(/[^\p{L}\p{N}{}]/gu, '')
        if (!text && !hasAttr(attrs, 'aria-label') && !hasAttr(attrs, 'aria-labelledby')) found.push(rel(p))
      }
    }
    expect([...new Set(found)]).toEqual([])
  })

  test('every <label> is tied to its control (WCAG 1.3.1, 3.3.2)', () => {
    const found: string[] = []
    for (const p of VUE_FILES) {
      for (const t of tags(template(read(p)))) {
        if (t.name === 'label' && !hasAttr(t.attrs, 'for')) found.push(rel(p))
      }
    }
    expect(found).toEqual([])
  })

  test('every Nuxt UI modal gets a title for its accessible name (WCAG 4.1.2)', () => {
    const found: string[] = []
    for (const p of VUE_FILES) {
      for (const t of tags(template(read(p)))) {
        if (t.name === 'UModal' && !hasAttr(t.attrs, 'title')) found.push(rel(p))
      }
    }
    expect(found).toEqual([])
  })

  test('toggle buttons expose their state with aria-pressed (WCAG 4.1.2)', () => {
    // Chips, rank buttons, filters and drawing tools change look when chosen;
    // the state must reach assistive tech too.
    const checks: [string, RegExp][] = [
      ['pages/session/[id]/capture.vue', /class="tag-chip"[\s\S]*?:aria-pressed=/],
      ['pages/session/[id]/judge.vue', /class="rank-btn"[\s\S]*?:aria-pressed=/],
      ['pages/review_others.vue', /class="rank-btn"[\s\S]*?:aria-pressed=/],
      ['pages/history.vue', /class="filter-button"[\s\S]*?:aria-pressed=/],
      ['components/SketchCanvas.vue', /title="Pen"[\s\S]*?:aria-pressed=/],
      ['components/AuthDialog.vue', /class="tab"[^>]*:aria-pressed=/],
    ]
    const missing = checks.filter(([f, re]) => !re.test(template(read(join(ROOT, f))))).map(([f]) => f)
    expect(missing).toEqual([])
  })

  test('no interactive control inside a link (WCAG 4.1.2)', () => {
    const found: string[] = []
    for (const p of VUE_FILES) {
      const tpl = template(read(p))
      for (const m of tpl.matchAll(/<(NuxtLink|a)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
        if (/<(button|input|select|textarea|USwitch|UButton|UInput|NuxtLink|a)\b/.test(m[2]!)) found.push(rel(p))
      }
    }
    expect(found).toEqual([])
  })
})

// ── §6 Error text ────────────────────────────────────────────────────────────
describe('§6 error text', () => {
  test('error and warning text uses --psy-locked-text, the one error-text colour (WCAG 1.4.3)', () => {
    // --psy-locked and --psy-locked-fg are fills and borders; as text they miss
    // 4.5:1 in one mode or the other. Illustrations are decorative and exempt.
    const found: string[] = []
    for (const p of VUE_FILES.filter(f => !isIllustration(f))) {
      const src = read(p)
      const css = styles(src) + '\n' + [...template(src).matchAll(/style="([^"]*)"/g)].map(m => m[1]).join('\n')
      for (const m of css.matchAll(/(?:^|[\s;{])color:\s*var\(--psy-locked(?:-fg)?\)/g)) found.push(`${rel(p)}: ${m[0].trim()}`)
    }
    expect(found).toEqual([])
  })
})

// ── §5 Focus ─────────────────────────────────────────────────────────────────
describe('§5 focus', () => {
  test('one global focus ring exists (WCAG 2.4.7)', () => {
    const css = styles(read(join(ROOT, 'assets', 'css', 'main.css')), true)
    expect(css).toMatch(/:focus-visible\s*\{\s*outline:\s*2px solid var\(--psy-focus\);\s*outline-offset:\s*2px;/)
  })

  test('outline is only removed where the standard allows it (WCAG 2.4.7)', () => {
    // Allowed: programmatic-focus targets (main, view headings) that are not
    // controls. Every control keeps the global ring.
    const allowed = [/#main:focus/, /\.card-title:focus, \.ranking-title:focus/]
    const found: string[] = []
    const files = [...VUE_FILES, join(ROOT, 'assets', 'css', 'main.css')]
    for (const p of files) {
      const css = styles(read(p), p.endsWith('.css'))
      for (const m of css.matchAll(/([^{}]+)\{[^}]*outline:\s*(?:none|0)\b[^}]*\}/g)) {
        const sel = m[1]!.trim()
        if (!allowed.some(re => re.test(sel))) found.push(`${rel(p)}: ${sel}`)
      }
    }
    expect(found).toEqual([])
  })
})

// ── §8 Motion ────────────────────────────────────────────────────────────────
describe('§8 motion', () => {
  test('nothing outside the pausable illustrations animates forever (WCAG 2.2.2)', () => {
    const found = VUE_FILES
      .filter(p => !isIllustration(p))
      .filter(p => /animation:[^;]*\binfinite\b/.test(styles(read(p))) || /animation:\s*'[^']*\binfinite\b/.test(read(p)))
      .map(rel)
    expect(found).toEqual([])
  })

  test('looping illustrations have a pause control where they are shown (WCAG 2.2.2)', () => {
    expect(template(read(join(ROOT, 'components', 'HowThisWorksDialog.vue')))).toMatch(/:paused="[^"]*animPaused/)
    expect(template(read(join(ROOT, 'pages', 'session', '[id]', 'cool-down.vue')))).toMatch(/<BreatheLoop :paused="breathPaused"/)
  })

  test('looping illustrations honour prefers-reduced-motion', () => {
    const missing = walk(ILLUSTRATIONS, '.vue')
      .filter(p => !/prefers-reduced-motion/.test(read(p)))
      .map(rel)
    expect(missing).toEqual([])
  })
})

// ── §6 Colour and contrast ───────────────────────────────────────────────────
// Resolves the design tokens in assets/css/main.css for each mode and checks
// the pairs the standard names. Nuxt UI's own error palette (Tailwind red) is
// outside main.css, so its two shades are listed here.
describe('§6 contrast (WCAG 1.4.3, 1.4.11)', () => {
  const css = styles(read(join(ROOT, 'assets', 'css', 'main.css')), true)
  const block = (sel: string) => {
    const m = css.match(new RegExp(`(?:^|\\n)${sel.replace('.', '\\.')}\\s*\\{([\\s\\S]*?)\\n\\}`))
    if (!m) throw new Error(`no ${sel} block`)
    return Object.fromEntries([...m[1]!.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(x => [x[1]!, x[2]!.trim()]))
  }
  const external = {
    '--ui-color-error-400': '#F87171',
    '--ui-color-error-600': '#DC2626',
  }
  const root = { ...external, '--ui-text-inverted': '#FFFFFF', ...block(':root') }
  const dark = { ...root, '--ui-text-inverted': 'var(--ui-color-neutral-900)', ...block('.dark') }

  function resolve(vars: Record<string, string>, name: string, depth = 0): string {
    const v = vars[name]
    if (!v) throw new Error(`unknown token ${name}`)
    const ref = v.match(/^var\((--[\w-]+)(?:,[^)]*)?\)$/)
    if (ref) return resolve(vars, ref[1]!, depth + 1)
    if (!/^#[0-9a-f]{6}$/i.test(v)) throw new Error(`${name} is not a plain hex: ${v}`)
    return v
  }
  function lum(hex: string) {
    const c = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
    return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
  }
  function ratio(a: string, b: string) {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
    return (hi! + 0.05) / (lo! + 0.05)
  }

  const SURFACES = ['--ui-bg', '--psy-bg-base', '--psy-bg-inset', '--ui-bg-elevated']
  const PANEL = '--psy-bg-panel'
  const TEXT = ['--ui-text', '--ui-text-muted', '--ui-text-toned', '--ui-text-dimmed', '--ui-text-highlighted', '--ui-primary', '--psy-locked-text', '--psy-hit', '--psy-miss']
  // Signal blue is for text on the page surfaces (bg, base, inset), not on the
  // raised panel or Nuxt UI's elevated fill (§6).
  const TEXT_PAGE_ONLY = ['--psy-signal']
  const PAGE_SURFACES = ['--ui-bg', '--psy-bg-base', '--psy-bg-inset']

  const cases: [string, string, string, number][] = []
  for (const [mode, vars] of [['light', root], ['dark', dark]] as const) {
    for (const t of TEXT) for (const s of [...SURFACES, PANEL]) cases.push([mode, t, s, 4.5])
    for (const t of TEXT_PAGE_ONLY) for (const s of PAGE_SURFACES) cases.push([mode, t, s, 4.5])
    cases.push([mode, '--psy-on-signal', '--psy-signal-fill', 4.5])
    cases.push([mode, '--psy-on-signal', '--psy-signal-fill-hover', 4.5])
    cases.push([mode, '--ui-text-inverted', '--ui-primary', 4.5]) // Nuxt UI solid primary button
    cases.push([mode, '--ui-bg', '--ui-primary', 4.5]) // tan-filled buttons and chips
    cases.push([mode, '--ui-text-inverted', '--ui-error', 4.5]) // Nuxt UI solid error button
    for (const s of SURFACES) cases.push([mode, '--psy-field-border', s, 3])
    for (const s of [...SURFACES, PANEL]) cases.push([mode, '--psy-focus', s, 3])
    void vars
  }

  test.each(cases)('%s %s on %s ≥ %d:1', (mode, fg, bg, min) => {
    const vars = mode === 'light' ? root : dark
    const r = ratio(resolve(vars, fg), resolve(vars, bg))
    expect(Number(r.toFixed(2))).toBeGreaterThanOrEqual(min)
  })
})
