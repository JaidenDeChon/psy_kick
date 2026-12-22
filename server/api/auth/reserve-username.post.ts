import { getServerUser } from '../../utils/auth'
import { useServiceRoleClient } from '../../utils/supabase'
import { internalError, validate } from '../../utils/http'
import { parseUsername } from '../../utils/validation'

/**
 * Claim a public username (profiles.handle) for the CURRENT user. Used during
 * sign_up before the email/password upgrade. Case-insensitive global uniqueness
 * is enforced by the profiles_handle_lower_key index → 409 if already taken.
 */
export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  const body = await readBody(event)
  const username = validate(() => parseUsername(body?.username))

  const db = useServiceRoleClient()
  const { error } = await db
    .from('profiles')
    .upsert({ id: user.id, handle: username }, { onConflict: 'id' })

  if (error) {
    if (error.code === '23505') {
      throw createError({ statusCode: 409, message: 'That username is taken — pick another.' })
    }
    internalError('auth/reserve-username', error)
  }

  return { ok: true, username }
})
