// Retakes for PR 6 (Dec 23 recheck). Before (main, :3001) and after (PR 6, :3002)
// use the same stand-in session on both sides, so the data matches. No masks.
// For shots scrolled to a section, fixed and sticky bars outside that section
// are hidden so they can't land on top of it.
import { readFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire('/tmp/pw/package.json')('playwright')

const seed = JSON.parse(readFileSync('seed.json', 'utf8'))
const { ids, users } = seed
const cap = `/session/${ids.capturing}/capture`

// Marks an element with data-shot so it can be shot or scrolled to.
const MARK = {
  header: () => { let e = document.querySelector('.ref-token'); while (e && !e.querySelector('.stage-dot, .save-status')) e = e.parentElement; e?.setAttribute('data-shot', '') },
  gestalt: () => {
    let e = [...document.querySelectorAll('button')].find(b => b.innerText.trim().replace(/^✓\s*/, '') === 'land')
    while (e && !(/energy/i.test(e.innerText) && /gestalt/i.test(e.innerText))) e = e.parentElement
    e?.setAttribute('data-shot', '')
  },
  sketch: () => {
    const c = [...document.querySelectorAll('canvas')].pop()
    let e = c; while (e && !/sketch/i.test(e.innerText || '')) e = e.parentElement
    e?.setAttribute('data-shot', '')
  },
}

const SHOTS = [
  { name: 'capture-sketch-toolbar', user: 'viewer', path: cap, mark: 'sketch', scrollTo: true },
  { name: 'worksheet-top', user: 'viewer', path: cap },
  { name: 'worksheet-bottom', user: 'viewer', path: cap, bottom: true },
  { name: 'worksheet-500px', user: 'viewer', path: cap, width: 500 },
  { name: 'worksheet-dark', user: 'viewer', path: cap, dark: true },
  { name: 'gestalt-chips', user: 'viewer', path: cap, mark: 'gestalt', element: true },
  { name: 'save-status', user: 'viewer', path: cap, mark: 'header', element: true },
  { name: 'lock-dialog', user: 'viewer', path: cap, click: 'button:has-text("lock_session")' },
  { name: 'cool-down', user: 'viewer', path: `/session/${ids.capturing}/cool-down`, wait: 2000 },
  { name: 'screen-header', user: 'empty', path: '/history' },
  { name: 'home-light', user: 'empty', path: '/' },
  // New in PR 6 (main has no follower menu), so only the after side exists.
  { name: 'network-remove-confirm', user: 'viewer', path: '/leaderboard', afterOnly: true, click: ['button[aria-label^="options for follower"]', '[role="menuitem"]:has-text("remove follower")'] },
  { name: 'network-block-confirm', user: 'viewer', path: '/leaderboard', afterOnly: true, click: ['button[aria-label^="options for follower"]', '[role="menuitem"]:has-text("block user")'] },
]
const BASES = { before: 'http://127.0.0.1:3001', after: 'http://127.0.0.1:3002' }

async function hideBarsOutside(page) {
  await page.evaluate(() => {
    const t = document.querySelector('[data-shot]')
    for (const el of document.querySelectorAll('body *')) {
      const p = getComputedStyle(el).position
      if ((p === 'fixed' || p === 'sticky') && t && !el.contains(t) && !t.contains(el)) el.style.visibility = 'hidden'
    }
  })
}

mkdirSync('shots', { recursive: true })
const browser = await chromium.launch()
// This run: only the two new confirm dialogs (the rest were taken on Dec 23).
for (const shot of SHOTS.filter(s => s.afterOnly)) {
  for (const [side, base] of Object.entries(BASES)) {
    if (shot.afterOnly && side === 'before') continue
    const u = users[shot.user]
    const scheme = shot.dark ? 'dark' : 'light'
    const ctx = await browser.newContext({ viewport: { width: shot.width || 1280, height: 900 }, colorScheme: scheme })
    await ctx.addInitScript(([session, handle, mode]) => {
      localStorage.setItem('psy_kick_auth', JSON.stringify(session))
      localStorage.setItem('psy_kick_handle', handle)
      localStorage.setItem('nuxt-color-mode', mode)
    }, [u.session, u.handle, scheme])
    const page = await ctx.newPage()
    try {
      await page.goto(base + shot.path, { waitUntil: 'networkidle', timeout: 30000 })
      await page.waitForFunction(() => !document.body.innerText.includes('loading_'), null, { timeout: 20000 })
      await page.waitForTimeout(1500)
      if (shot.wait) await page.waitForTimeout(shot.wait)
      if (shot.mark) await page.evaluate(MARK[shot.mark])
      const target = page.locator('[data-shot]').first()
      if (shot.mark && !(await target.count())) throw new Error('nothing to mark')
      if (shot.scrollTo) {
        await target.evaluate(e => e.scrollIntoView({ block: 'center' }))
        await hideBarsOutside(page)
        await page.waitForTimeout(500)
      }
      if (shot.bottom) {
        await page.evaluate(() => { for (const m of document.querySelectorAll('main, .psy-main, body *')) if (m.scrollHeight > m.clientHeight + 10 && getComputedStyle(m).overflowY !== 'visible') m.scrollTo(0, 1e6); window.scrollTo(0, 1e6) })
        await page.waitForTimeout(500)
      }
      if (shot.click) {
        for (const sel of [].concat(shot.click)) { await page.locator(sel).first().click(); await page.waitForTimeout(900) }
      }
      if (shot.element) await target.screenshot({ path: `shots/${shot.name}-${side}.png` })
      else await page.screenshot({ path: `shots/${shot.name}-${side}.png` })
      console.log('ok', shot.name, side)
    }
    catch (e) { console.log('FAIL', shot.name, side, e.message) }
    await ctx.close()
  }
}
await browser.close()
