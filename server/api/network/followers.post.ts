import { getServerUser, requireCloudVerified } from '../../utils/auth'
import { useServiceRoleClient } from '../../utils/supabase'
import { internalError, validate } from '../../utils/http'
import { parseUuid } from '../../utils/validation'

/**
 * Remove one of the requester's followers. They stop seeing the requester's
 * results (if the account is private) and can send a new request later; block
 * them to stop that too. The followee is always the session user.
 */
export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  requireCloudVerified(user)
  const body = await readBody(event)
  const followerId = validate(() => parseUuid(body?.follower_id, 'follower_id'))

  const db = useServiceRoleClient()
  const { error } = await db
    .from('follows')
    .delete()
    .eq('follower_id', followerId)
    .eq('followee_id', user.id)
  if (error) internalError('network/followers', error)
  return { removed: true }
})
