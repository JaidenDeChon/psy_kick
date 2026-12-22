import { getServerUser } from '../../utils/auth'
import { useServiceRoleClient } from '../../utils/supabase'
import { internalError } from '../../utils/http'

/** Users the requester has blocked, for the blocked-users list in settings. */
export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  if (user.is_anonymous) return { blocked: [] }

  const db = useServiceRoleClient()
  const { data, error } = await db
    .from('blocks')
    .select('blocked_id, created_at')
    .eq('blocker_id', user.id)
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) internalError('network/blocks', error)

  const ids = (data ?? []).map(r => r.blocked_id)
  const handleById: Record<string, string> = {}
  if (ids.length) {
    const { data: profiles } = await db.from('profiles').select('id, handle').in('id', ids)
    for (const p of profiles ?? []) handleById[p.id] = p.handle
  }
  return {
    blocked: (data ?? []).map(r => ({ user_id: r.blocked_id, handle: handleById[r.blocked_id] ?? 'operator', since: r.created_at })),
  }
})
