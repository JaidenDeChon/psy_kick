import { getServerUser } from '../../utils/auth'
import { useServiceRoleClient } from '../../utils/supabase'
import { internalError } from '../../utils/http'

/** The requester's approved followers, so they can review, remove or block them. */
export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  if (user.is_anonymous) return { followers: [] }

  const db = useServiceRoleClient()
  const { data, error } = await db
    .from('follows')
    .select('follower_id, accepted_at')
    .eq('followee_id', user.id)
    .eq('status', 'accepted')
    .order('accepted_at', { ascending: false })
    .limit(200)
  if (error) internalError('network/followers', error)

  const ids = (data ?? []).map(r => r.follower_id)
  const handleById: Record<string, string> = {}
  if (ids.length) {
    const { data: profiles } = await db.from('profiles').select('id, handle').in('id', ids)
    for (const p of profiles ?? []) handleById[p.id] = p.handle
  }
  return {
    followers: (data ?? []).map(r => ({
      follower_id: r.follower_id,
      handle: handleById[r.follower_id] ?? 'operator',
      since: r.accepted_at,
    })),
  }
})
