import type { H3Event } from 'h3'
import { createHash } from 'node:crypto'
import { ValidationError } from './validation'
import { useServiceRoleClient } from './supabase'

/** Run a parser from ./validation and turn its error into a 400. */
export function validate<T>(parse: () => T): T {
  try {
    return parse()
  }
  catch (e) {
    if (e instanceof ValidationError) throw createError({ statusCode: 400, message: e.message })
    throw e
  }
}

/**
 * Log the real error server-side and give the client a generic 500. Database and
 * Auth error text (table names, constraint names, SQL) never goes to the browser.
 */
export function internalError(context: string, error?: unknown): never {
  const e = error as { code?: string; status?: number; message?: string } | undefined
  console.error(`[${context}]`, e?.code ?? e?.status ?? '', e?.message ?? error ?? '')
  throw createError({ statusCode: 500, message: 'Something went wrong on our side. Please try again.' })
}

/** The caller's IP as Netlify sees it (falls back to the socket / X-Forwarded-For locally). */
export function clientIp(event: H3Event): string {
  return getHeader(event, 'x-nf-client-connection-ip')
    || getRequestIP(event, { xForwardedFor: true })
    || 'unknown'
}

function bucketKey(value: string): string {
  return createHash('sha256').update(value.toLowerCase()).digest('hex').slice(0, 32)
}

async function allowAttempt(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  const db = useServiceRoleClient()
  const { data, error } = await db.rpc('auth_throttle_hit', {
    p_bucket: bucket,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  })
  if (error) {
    // Fail open (and say so in the logs) so sign-in keeps working if migration 008
    // hasn't been applied yet. Once it has, this branch should never run.
    console.error('[throttle] skipped:', error.code, error.message)
    return true
  }
  return data !== false
}

const AUTH_LIMITS = {
  login: { perIdentity: 10, perIp: 30, windowSeconds: 15 * 60 },
  reset: { perIdentity: 3, perIp: 10, windowSeconds: 15 * 60 },
} as const

/**
 * Count one sign-in or reset attempt against the identity typed and the caller's IP,
 * and refuse with 429 when either is over its limit. Identity and IP are hashed
 * before they are stored. The same 429 comes back whether or not the account
 * exists, so this adds no way to tell accounts apart.
 */
export async function throttleAuth(event: H3Event, action: keyof typeof AUTH_LIMITS, identity: string) {
  const l = AUTH_LIMITS[action]
  const [byIdentity, byIp] = await Promise.all([
    allowAttempt(`${action}:id:${bucketKey(identity)}`, l.perIdentity, l.windowSeconds),
    allowAttempt(`${action}:ip:${bucketKey(clientIp(event))}`, l.perIp, l.windowSeconds),
  ])
  if (!byIdentity || !byIp) {
    throw createError({ statusCode: 429, message: 'Too many attempts. Wait a few minutes and try again.' })
  }
}
