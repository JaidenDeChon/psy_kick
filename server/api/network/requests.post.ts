import { getServerUser, requireCloudVerified } from '../../utils/auth'
import { useServiceRoleClient } from '../../utils/supabase'
import { internalError, validate } from '../../utils/http'
import { parseUuid } from '../../utils/validation'

/**
 * Approve or decline a follow request to the requester's own account. Approving
 * lets that follower see the requester's hits, misses and released sessions;
 * declining removes the request. Only requests TO the signed-in user can be
 * answered: the followee is always the session user, never taken from the body.
 */
export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  requireCloudVerified(user)

  const body = await readBody(event)
  const followerId = validate(() => parseUuid(body?.follower_id, 'follower_id'))
  if (typeof body?.approve !== 'boolean') throw createError({ statusCode: 400, message: 'approve must be true or false' })

  const db = useServiceRoleClient()
  if (body.approve) {
    const { data, error } = await db
      .from('follows')
      .update({ status: 'accepted', accepted_at: new Date().toISOString() })
      .eq('follower_id', followerId)
      .eq('followee_id', user.id)
      .eq('status', 'pending')
      .select('follower_id')
    if (error) internalError('network/requests', error)
    if (!data?.length) throw createError({ statusCode: 404, message: 'Request not found' })
    return { approved: true }
  }

  const { error } = await db
    .from('follows')
    .delete()
    .eq('follower_id', followerId)
    .eq('followee_id', user.id)
    .eq('status', 'pending')
  if (error) internalError('network/requests', error)
  return { approved: false }
})
