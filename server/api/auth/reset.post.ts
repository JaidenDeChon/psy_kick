import { createClient } from '@supabase/supabase-js'
import { useServiceRoleClient } from '../../utils/supabase'
import { throttleAuth, validate } from '../../utils/http'
import { parseIdentity, safeResetRedirect } from '../../utils/validation'

/**
 * Send a password-reset link for a username OR email. Resolves username→email
 * server-side (private). Always returns ok — never reveals whether the account
 * exists (no enumeration).
 */
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const identity = validate(() => parseIdentity(body?.identity))
  // Only this site's own /auth/reset page may receive the recovery link (§5.3).
  const redirectTo = safeResetRedirect(body?.redirectTo, getRequestHost(event))

  await throttleAuth(event, 'reset', identity)

  const config = useRuntimeConfig()

  let email: string | null = null
  if (identity.includes('@')) {
    email = identity
  }
  else {
    const db = useServiceRoleClient()
    const { data } = await db.rpc('email_by_identity', { ident: identity })
    email = (data as string | null) ?? null
  }

  if (email) {
    const anon = createClient(config.public.supabaseUrl, config.public.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { error } = await anon.auth.resetPasswordForEmail(email, {
      redirectTo,
    })
    // Stay enumeration-safe to the client (always { ok: true }), but don't fly
    // blind: a swallowed error here is why a rate-limit (429) or SMTP failure
    // looks like "reset link on its way" while nothing is sent. Log it instead.
    if (error) {
      console.error('[auth/reset] resetPasswordForEmail failed:', error.status, error.message)
    }
  }

  return { ok: true }
})
