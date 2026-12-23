// Before (main, :3001) and after (PR 6, :3002) screenshots with stand-in data.
import { readFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire('/tmp/pw/package.json')('playwright')

const seed = JSON.parse(readFileSync('seed.json', 'utf8'))
const { ids, users } = seed
const SHOTS = [
  { name: 'privacy-notice', user: 'notice', path: '/history' },
  { name: 'settings-privacy-blocked', user: 'viewer', path: '/settings', full: true },
  { name: 'settings-blocked-users', user: 'viewer', path: '/settings', scroll: true },
  { name: 'network-requests-followers', user: 'viewer', path: '/leaderboard', full: true },
  { name: 'network-follower-menu', user: 'viewer', path: '/leaderboard', click: 'button[aria-label^="options for follower"]' },
  { name: 'capture-sketch-toolbar', user: 'viewer', path: `/session/${ids.capturing}/capture`, full: true },
  { name: 'judge', user: 'judge', path: `/session/${ids.locked}/judge`, full: true },
  { name: 'reveal', user: 'reveal', path: `/session/${ids.judged}/reveal`, wait: 9000 },
  { name: 'result', user: 'viewer', path: `/session/${ids.result}/result`, full: true },
  { name: 'review-others', user: 'viewer', path: '/review_others', full: true },
  { name: 'history-rows', user: 'viewer', path: '/history', full: true },
  { name: 'score-info-dialog', user: 'viewer', path: '/history', click: '.score-info' },
  { name: 'stats-data', user: 'viewer', path: '/stats', full: true },
  { name: 'stats-info-dialog', user: 'viewer', path: '/stats', click: 'button:has-text("what these mean")' },
  { name: 'new-session-warning', user: 'viewer', path: '/sessions', click: 'button:has-text("begin viewing subject")' },
]
const BASES = { before: 'http://127.0.0.1:3001', after: 'http://127.0.0.1:3002' }

mkdirSync('shots', { recursive: true })
const browser = await chromium.launch()
for (const shot of SHOTS) {
  for (const [side, base] of Object.entries(BASES)) {
    const u = users[shot.user]
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' })
    await ctx.addInitScript(([session, handle]) => {
      localStorage.setItem('psy_kick_auth', JSON.stringify(session))
      localStorage.setItem('psy_kick_handle', handle)
      localStorage.setItem('nuxt-color-mode', 'light')
    }, [u.session, u.handle])
    const page = await ctx.newPage()
    try {
      await page.goto(base + shot.path, { waitUntil: 'networkidle', timeout: 30000 })
      await page.waitForFunction(() => !document.body.innerText.includes('loading_'), null, { timeout: 15000 }).catch(() => {})
      await page.waitForTimeout(1200)
      if (shot.wait) await page.waitForTimeout(shot.wait)
      if (shot.scroll) {
        await page.evaluate(() => { const m = document.querySelector('main'); if (m) m.scrollTo(0, 1e6); window.scrollTo(0, 1e6) })
        await page.waitForTimeout(500)
      }
      if (shot.click) {
        const el = page.locator(shot.click).first()
        if (await el.count()) { await el.click(); await page.waitForTimeout(800) }
        else console.log(`${shot.name} ${side}: nothing matches ${shot.click}`)
      }
      await page.screenshot({ path: `shots/${shot.name}-${side}.png`, fullPage: !!shot.full && !shot.click })
      console.log('ok', shot.name, side)
    }
    catch (e) { console.log('FAIL', shot.name, side, e.message) }
    await ctx.close()
  }
}
await browser.close()
