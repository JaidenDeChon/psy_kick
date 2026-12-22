import { getServerUser, requireCloudVerified } from '../../utils/auth'
import { useServiceRoleClient } from '../../utils/supabase'
import { internalError, validate } from '../../utils/http'
import { escapeLike, parseUsername, parseUuid } from '../../utils/validation'

/**
 * Follow / unfollow another operator. Following a private account sends a
 * request the owner approves (network/requests). Both parties must be cloud + verified
 * (§1A). Self-follow is rejected. Idempotent. Identified by username (the public
 * identity) or by user_id.
 */
export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  requireCloudVerified(user)

  const body = await readBody(event)
  const follow: boolean = body?.follow !== false // default true
  const db = useServiceRoleClient()

  // Resolve the followee — by explicit id or by username.
  let followeeId: string | undefined = body?.followee_id
    ? validate(() => parseUuid(body.followee_id, 'followee_id'))
    : undefined
  if (!followeeId && body?.username) {
    // Case-insensitive exact match: validate the format, then escape _ and % so
    // ILIKE can't be used as a wildcard search over everyone's usernames.
    const username = validate(() => parseUsername(body.username))
    const { data } = await db
      .from('profiles')
      .select('id')
      .ilike('handle', escapeLike(username))
      .maybeSingle()
    followeeId = data?.id
  }
  if (!followeeId) throw createError({ statusCode: 404, message: 'User not found' })
  if (followeeId === user.id) throw createError({ statusCode: 400, message: 'You cannot follow yourself' })

  if (!follow) {
    // Unfollow, or withdraw a pending request.
    await db.from('follows').delete().eq('follower_id', user.id).eq('followee_id', followeeId)
    return { following: false, requested: false }
  }

  // Blocks (migration 009): someone who blocked you looks like a missing user, so
  // the block isn't revealed; someone you blocked must be unblocked first.
  const { data: blocks } = await db
    .from('blocks')
    .select('blocker_id')
    .or(`and(blocker_id.eq.${followeeId},blocked_id.eq.${user.id}),and(blocker_id.eq.${user.id},blocked_id.eq.${followeeId})`)
  if (blocks?.some(b => b.blocker_id === followeeId)) throw createError({ statusCode: 404, message: 'User not found' })
  if (blocks?.length) throw createError({ statusCode: 400, message: 'You blocked this user. Unblock them in settings first.' })

  // Both parties must be cloud + verified.
  const { data: ok } = await db.rpc('is_cloud_verified', { uid: followeeId })
  if (!ok) throw createError({ statusCode: 400, message: 'That user is not a public operator yet' })

  // Private accounts approve each follower (migration 009): a new follow is a
  // request until they accept it. Public accounts accept at once. An existing edge
  // is never downgraded, so re-following can't turn an accepted follow back into
  // a request, or skip one.
  const { data: target } = await db.from('profiles').select('is_private').eq('id', followeeId).maybeSingle()
  if (!target) throw createError({ statusCode: 404, message: 'User not found' })
  const status = target.is_private ? 'pending' : 'accepted'

  const { error } = await db
    .from('follows')
    .upsert(
      { follower_id: user.id, followee_id: followeeId, status, accepted_at: status === 'accepted' ? new Date().toISOString() : null },
      { onConflict: 'follower_id,followee_id', ignoreDuplicates: true },
    )
  if (error) internalError('network/follow', error)

  const { data: edge } = await db
    .from('follows')
    .select('status')
    .eq('follower_id', user.id)
    .eq('followee_id', followeeId)
    .maybeSingle()

  return { following: edge?.status === 'accepted', requested: edge?.status === 'pending' }
})
