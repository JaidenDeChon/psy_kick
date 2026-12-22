import { getServerUser } from '../../utils/auth'
import { useServiceRoleClient } from '../../utils/supabase'
import { internalError, validate } from '../../utils/http'
import { escapeLike, parseUsername } from '../../utils/validation'

/**
 * Sign-up's availability check. It claims nothing: guests (anonymous accounts)
 * never hold a username (security standard §5.1). The chosen name rides along in
 * the sign-up request's user metadata and is claimed by /api/profile/ensure once
 * the email is confirmed. Usernames are public, so saying whether one is free
 * reveals nothing private.
 */
export default defineEventHandler(async (event) => {
  await getServerUser(event)
  const body = await readBody(event)
  const username = validate(() => parseUsername(body?.username))

  const db = useServiceRoleClient()
  const { data, error } = await db
    .from('profiles')
    .select('id')
    .ilike('handle', escapeLike(username))
    .limit(1)
  if (error) internalError('auth/username-available', error)

  if (data && data.length > 0) {
    throw createError({ statusCode: 409, message: 'That username is taken — pick another.' })
  }
  return { available: true, username }
})
