import { getServerUser, requireCloudVerified } from '../../utils/auth'
import { useServiceRoleClient } from '../../utils/supabase'
import { internalError, validate } from '../../utils/http'
import { parseUuid } from '../../utils/validation'

/**
 * Block or unblock another user. A blocked user can't follow you, send you a
 * follow request or see your results, and doesn't see you on the leaderboard.
 * Blocking removes any follow or request between you, in both directions;
 * unblocking doesn't restore it. The blocker is always the session user.
 */
export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  requireCloudVerified(user)
  const body = await readBody(event)
  const targetId = validate(() => parseUuid(body?.user_id, 'user_id'))
  if (typeof body?.block !== 'boolean') throw createError({ statusCode: 400, message: 'block must be true or false' })
  if (targetId === user.id) throw createError({ statusCode: 400, message: 'You cannot block yourself' })

  const db = useServiceRoleClient()
  if (!body.block) {
    const { error } = await db.from('blocks').delete().eq('blocker_id', user.id).eq('blocked_id', targetId)
    if (error) internalError('network/block', error)
    return { blocked: false }
  }

  const { data: target } = await db.from('profiles').select('id').eq('id', targetId).maybeSingle()
  if (!target) throw createError({ statusCode: 404, message: 'User not found' })

  const { error } = await db
    .from('blocks')
    .upsert({ blocker_id: user.id, blocked_id: targetId }, { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true })
  if (error) internalError('network/block', error)

  const { error: fErr } = await db
    .from('follows')
    .delete()
    .or(`and(follower_id.eq.${targetId},followee_id.eq.${user.id}),and(follower_id.eq.${user.id},followee_id.eq.${targetId})`)
  if (fErr) internalError('network/block', fErr)

  return { blocked: true }
})
