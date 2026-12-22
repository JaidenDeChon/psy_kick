import { getServerUser } from '../../utils/auth'
import { useServiceRoleClient } from '../../utils/supabase'
import { internalError } from '../../utils/http'

/**
 * Switch the signed-in account between private and public (migration 009).
 * Private: only approved followers see your hits, misses and released sessions,
 * and you stay off the public leaderboard. Public: anyone who follows you sees
 * them. Going public accepts any pending requests; going private keeps the
 * followers you already have.
 */
export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  if (user.is_anonymous) {
    throw createError({ statusCode: 401, message: 'Sign in to change your privacy.' })
  }

  const body = await readBody(event)
  if (typeof body?.private !== 'boolean') {
    throw createError({ statusCode: 400, message: 'private must be true or false' })
  }

  const db = useServiceRoleClient()
  const { error } = await db.from('profiles').update({ is_private: body.private, privacy_notice_pending: false }).eq('id', user.id)
  if (error) internalError('profile/privacy', error)

  if (!body.private) {
    const { error: fErr } = await db
      .from('follows')
      .update({ status: 'accepted', accepted_at: new Date().toISOString() })
      .eq('followee_id', user.id)
      .eq('status', 'pending')
    if (fErr) internalError('profile/privacy', fErr)
  }

  return { isPrivate: body.private }
})
