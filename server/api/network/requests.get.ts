import { getServerUser } from '../../utils/auth'
import { useServiceRoleClient } from '../../utils/supabase'
import { internalError } from '../../utils/http'

/**
 * Follow requests waiting on the requester (a private account). Only the account
 * being followed sees its requests; each shows the requester's public username.
 */
export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  if (user.is_anonymous) return { requests: [] }

  const db = useServiceRoleClient()
  const { data, error } = await db
    .from('follows')
    .select('follower_id, created_at')
    .eq('followee_id', user.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) internalError('network/requests', error)

  const ids = (data ?? []).map(r => r.follower_id)
  const handleById: Record<string, string> = {}
  if (ids.length) {
    const { data: profiles } = await db.from('profiles').select('id, handle').in('id', ids)
    for (const p of profiles ?? []) handleById[p.id] = p.handle
  }

  return {
    requests: (data ?? []).map(r => ({
      follower_id: r.follower_id,
      handle: handleById[r.follower_id] ?? 'operator',
      created_at: r.created_at,
    })),
  }
})
