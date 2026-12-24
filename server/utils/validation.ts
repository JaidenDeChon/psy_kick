/**
 * Input validation for every server route that takes a body or route param.
 *
 * Plain TypeScript with no framework imports, so it runs under `bun test` with no
 * install. Each parser returns a clean value or throws ValidationError; routes turn
 * that into a 400 with `badRequest()` from ./http. Limits are deliberately below the
 * database CHECK constraints in migration 008, which are only a backstop.
 *
 * See docs/security/security-standard.md §4 (input validation).
 */

import { USERNAME_RE } from './handles'

export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

function fail(message: string): never {
  throw new ValidationError(message)
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// The capture form's fixed vocabularies (pages/session/[id]/capture.vue).
export const GESTALT_TAGS = ['land', 'water', 'structure', 'motion', 'life', 'energy'] as const
export const DIMENSIONAL_TAGS = [
  'tall', 'short', 'wide', 'narrow', 'open', 'enclosed', 'flat', 'deep', 'curved', 'angular',
] as const
export const SENSORY_KEYS = ['color', 'texture', 'temp', 'sound', 'smell', 'taste'] as const

export const LIMITS = {
  identityChars: 254,
  passwordChars: 256,
  /** Shortest new password (sign-up, change, reset). Sign-in accepts older, shorter ones. */
  passwordMin: 8,
  sensoryChars: 200,
  aolChars: 5000, // total across entries; the AOL box has maxlength 5000
  aolEntries: 1000,
  notesChars: 5000,
  strokes: 400,
  pointsPerStroke: 10000,
  totalPoints: 50000,
  strokeWidthMax: 20,
} as const

export function parseUuid(value: unknown, name = 'id'): string {
  if (typeof value !== 'string' || !UUID_RE.test(value)) fail(`${name} must be a valid id`)
  return value.toLowerCase()
}

export function parseUsername(value: unknown): string {
  if (typeof value !== 'string' || !USERNAME_RE.test(value)) {
    fail('Username must be 3–20 chars: letters, numbers, or underscore.')
  }
  return value
}

/** Username or email typed into the sign-in / reset forms. */
export function parseIdentity(value: unknown): string {
  if (typeof value !== 'string') fail('identity is required')
  const v = value.trim()
  if (!v || v.length > LIMITS.identityChars) fail('identity is required')
  return v
}

export function parsePassword(value: unknown, name = 'password'): string {
  if (typeof value !== 'string' || !value || value.length > LIMITS.passwordChars) fail(`${name} is required`)
  return value
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function parseTagList(value: unknown, allowed: readonly string[], name: string): string[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) fail(`${name} must be a list`)
  const out: string[] = []
  for (const tag of value) {
    if (typeof tag !== 'string' || !allowed.includes(tag)) fail(`${name} has an unknown value`)
    if (!out.includes(tag)) out.push(tag)
  }
  return out
}

function parseSensory(value: unknown): Record<string, string> {
  if (value === undefined || value === null) return {}
  if (!isPlainObject(value)) fail('sensory must be an object')
  const out: Record<string, string> = {}
  for (const [key, v] of Object.entries(value)) {
    if (!(SENSORY_KEYS as readonly string[]).includes(key)) fail('sensory has an unknown field')
    if (v === undefined || v === null) continue
    if (typeof v !== 'string') fail(`sensory.${key} must be text`)
    if (v.length > LIMITS.sensoryChars) fail(`sensory.${key} is too long (max ${LIMITS.sensoryChars} characters)`)
    out[key] = v
  }
  return out
}

export interface ValidatedStroke {
  mode: 'pen' | 'erase'
  width: number
  points: [number, number][]
}

/** Normalised canvas coordinates: kept near 0–1 and rounded to 4 decimals. */
function cleanCoord(n: unknown): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) fail('sketch points must be numbers')
  const clamped = Math.min(1.5, Math.max(-0.5, n))
  return Math.round(clamped * 10000) / 10000
}

export function parseStrokes(value: unknown, name = 'sketch'): ValidatedStroke[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) fail(`${name} must be a list of strokes`)
  if (value.length > LIMITS.strokes) fail(`${name} has too many strokes`)
  let total = 0
  return value.map((stroke): ValidatedStroke => {
    if (!isPlainObject(stroke)) fail(`${name} stroke must be an object`)
    const { mode, width, points } = stroke
    if (mode !== 'pen' && mode !== 'erase') fail(`${name} stroke mode must be pen or erase`)
    if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0 || width > LIMITS.strokeWidthMax) {
      fail(`${name} stroke width is out of range`)
    }
    if (!Array.isArray(points) || points.length > LIMITS.pointsPerStroke) fail(`${name} stroke has too many points`)
    total += points.length
    if (total > LIMITS.totalPoints) fail(`${name} is too large`)
    return {
      mode,
      width,
      points: points.map((p): [number, number] => {
        if (!Array.isArray(p) || p.length !== 2) fail(`${name} points must be [x, y] pairs`)
        return [cleanCoord(p[0]), cleanCoord(p[1])]
      }),
    }
  })
}

export interface ValidatedPerceptions {
  gestalt_tags: string[]
  sensory: Record<string, string>
  dimensional_tags: string[]
  ideogram: ValidatedStroke[]
  sketch: ValidatedStroke[]
}

export function parsePerceptions(value: unknown): ValidatedPerceptions {
  if (!isPlainObject(value)) fail('perceptions must be an object')
  return {
    gestalt_tags: parseTagList(value.gestalt_tags, GESTALT_TAGS, 'gestalt_tags'),
    sensory: parseSensory(value.sensory),
    dimensional_tags: parseTagList(value.dimensional_tags, DIMENSIONAL_TAGS, 'dimensional_tags'),
    ideogram: parseStrokes(value.ideogram, 'ideogram'),
    sketch: parseStrokes(value.sketch, 'sketch'),
  }
}

/** Analytic overlay: one entry per line of the AOL box. */
export function parseAol(value: unknown): string[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) fail('aol must be a list')
  if (value.length > LIMITS.aolEntries) fail(`aol has too many entries (max ${LIMITS.aolEntries})`)
  let total = 0
  return value.map((entry) => {
    if (typeof entry !== 'string') fail('aol entries must be text')
    total += entry.length
    if (total > LIMITS.aolChars) fail(`aol is too long (max ${LIMITS.aolChars} characters)`)
    return entry
  })
}

export function parseNotes(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') fail('notes must be text')
  if (value.length > LIMITS.notesChars) fail(`notes are too long (max ${LIMITS.notesChars} characters)`)
  return value
}

/**
 * A ranking must give exactly this session's four candidates the ranks 1, 2, 3
 * and 4 once each. Anything else (extra keys, another session's candidate ids,
 * ties, strings, decimals) is rejected before the database is touched.
 */
export function parseRanking(value: unknown, candidateIds: readonly string[]): Record<string, number> {
  if (!isPlainObject(value)) fail('ranking must map candidate_id → rank')
  const keys = Object.keys(value)
  const expected = new Set(candidateIds.map(id => id.toLowerCase()))
  if (expected.size !== 4 || keys.length !== 4) fail('Must rank all 4 candidates 1–4 with no ties')
  const out: Record<string, number> = {}
  const seen = new Set<number>()
  for (const key of keys) {
    const id = key.toLowerCase()
    if (!expected.has(id)) fail('Ranking does not match this session’s candidates')
    const rank = value[key]
    if (typeof rank !== 'number' || !Number.isInteger(rank) || rank < 1 || rank > 4 || seen.has(rank)) {
      fail('Must rank all 4 candidates 1–4 with no ties')
    }
    seen.add(rank)
    out[id] = rank
  }
  return out
}

/**
 * Password-reset links must come back to this site's own reset page. Anything else
 * is dropped, and Supabase falls back to the project's Site URL. Compared by host
 * (the request's Host header), so a proxy that reports the request as http doesn't
 * matter; the link itself must be https except on localhost.
 */
export function safeResetRedirect(value: unknown, requestHost: string): string | undefined {
  if (typeof value !== 'string' || !requestHost) return undefined
  try {
    const url = new URL(value)
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    if (url.host.toLowerCase() !== requestHost.toLowerCase()) return undefined
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return undefined
    if (url.pathname !== '/auth/reset') return undefined
    return `${url.origin}/auth/reset`
  }
  catch {
    return undefined
  }
}

/** Escape LIKE/ILIKE wildcards so a username is matched literally. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, ch => `\\${ch}`)
}
