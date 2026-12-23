// Stand-in data for the PR 6 screenshots, on the throwaway local Supabase only.
import { createRequire } from 'node:module'
import { writeFileSync, mkdirSync } from 'node:fs'
const require = createRequire(new URL('../../package.json', import.meta.url))
const { createClient } = require('@supabase/supabase-js')

const URL_ = process.env.SB_API_URL
const admin = createClient(URL_, process.env.SB_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const API = 'http://127.0.0.1:3002'
const PASSWORD = 'standin-pass-123'

async function api(token, path, method = 'GET', body) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`)
  return text ? JSON.parse(text) : {}
}

async function makeUser(handle) {
  const email = `${handle}@example.test`
  const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true })
  if (error) throw error
  const anon = createClient(URL_, process.env.SB_ANON_KEY, { auth: { persistSession: false } })
  const { data: s, error: e2 } = await anon.auth.signInWithPassword({ email, password: PASSWORD })
  if (e2) throw e2
  await api(s.session.access_token, '/api/profile/ensure', 'POST')
  const { error: e3 } = await admin.from('profiles').update({ handle, privacy_notice_pending: false }).eq('id', data.user.id)
  if (e3) throw e3
  return { id: data.user.id, handle, session: s.session, token: s.session.access_token }
}

const IMPRESSIONS = {
  perceptions: {
    gestalt_tags: ['land', 'structure'],
    sensory: { color: 'rust, grey', texture: 'rough stone', temp: 'cool', sound: 'wind' },
    dimensional_tags: ['tall', 'narrow'],
    ideogram: [],
    sketch: [],
  },
  aol: ['feels like a lighthouse'],
  notes: 'Strong vertical shape, cold air.',
}

async function runSession(u, upTo) {
  const { session_id: id } = await api(u.token, '/api/session/begin', 'POST')
  try { await api(u.token, `/api/session/${id}/impressions`, 'PATCH', IMPRESSIONS) }
  catch (e) { // fall back to the smallest valid save if the shape differs
    console.warn('impressions:', e.message)
    await api(u.token, `/api/session/${id}/impressions`, 'PATCH', { notes: IMPRESSIONS.notes })
  }
  if (upTo === 'capturing') return id
  await api(u.token, `/api/session/${id}/lock`, 'POST')
  if (upTo === 'locked') return id
  const { candidates } = await api(u.token, `/api/session/${id}/candidates`)
  const ranking = Object.fromEntries(candidates.map((c, i) => [c.id, i + 1]))
  await api(u.token, `/api/session/${id}/judge`, 'POST', { ranking })
  if (upTo === 'judged') return id
  await api(u.token, `/api/session/${id}/reveal`, 'POST')
  return id
}

const viewer = await makeUser('operator_vega')
const judgeUser = await makeUser('operator_lyra')
const revealUser = await makeUser('operator_orion')
const follower = await makeUser('operator_rigel')
const requester = await makeUser('operator_deneb')
const blocked = await makeUser('operator_spica')
const notice = await makeUser('operator_altair')
const empty = await makeUser('operator_mira')

// Viewer: four finished sessions (history, stats, result) and one in progress.
const done = []
for (let i = 0; i < 4; i++) done.push(await runSession(viewer, 'revealed'))
const capturing = await runSession(viewer, 'capturing')
const locked = await runSession(judgeUser, 'locked')
const judged = await runSession(revealUser, 'judged')
// Someone else's finished sessions for review_others.
for (let i = 0; i < 2; i++) await runSession(follower, 'revealed')
await runSession(requester, 'revealed')

// Follows and blocks, written directly (the follow route needs both sides public-ready).
const now = new Date().toISOString()
const ins = async (t, row) => { const { error } = await admin.from(t).insert(row); if (error) throw new Error(`${t}: ${error.message}`) }
await ins('follows', { follower_id: follower.id, followee_id: viewer.id, status: 'accepted', accepted_at: now })
await ins('follows', { follower_id: viewer.id, followee_id: follower.id, status: 'accepted', accepted_at: now })
await ins('follows', { follower_id: requester.id, followee_id: viewer.id, status: 'pending', accepted_at: null })
await ins('blocks', { blocker_id: viewer.id, blocked_id: blocked.id })
await admin.from('profiles').update({ privacy_notice_pending: true }).eq('id', notice.id)

mkdirSync('shots', { recursive: true })
const pick = u => ({ handle: u.handle, session: u.session })
writeFileSync('seed.json', JSON.stringify({
  users: { viewer: pick(viewer), judge: pick(judgeUser), reveal: pick(revealUser), notice: pick(notice), empty: pick(empty) },
  ids: { result: done[0], capturing, locked, judged },
}, null, 2))
console.log('seeded', { result: done[0], capturing, locked, judged })
