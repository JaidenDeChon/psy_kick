import { getServerUser } from '../../utils/auth'
import { useServiceRoleClient } from '../../utils/supabase'
import { internalError } from '../../utils/http'

/** Dismiss the one-time "your account is now private" notice (migration 009). */
export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  const db = useServiceRoleClient()
  const { error } = await db.from('profiles').update({ privacy_notice_pending: false }).eq('id', user.id)
  if (error) internalError('profile/privacy-notice', error)
  return { ok: true }
})
