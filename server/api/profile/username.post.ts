import { getServerUser } from '../../utils/auth'
import { useServiceRoleClient } from '../../utils/supabase'
import { internalError, validate } from '../../utils/http'
import { parseUsername } from '../../utils/validation'

/**
 * Change the current user's public username (profiles.handle). The authenticated
 * session is sufficient proof — the username is a public handle, not a credential,
 * so no password re-entry is required. Case-insensitive uniqueness → 409.
 */
export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  if (user.is_anonymous) {
    throw createError({ statusCode: 401, message: 'Sign in to change your username.' })
  }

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
    internalError('profile/username', error)
  }

  return { handle: username }
})
