import { getServerUser } from '../../../utils/auth'
import { useServiceRoleClient } from '../../../utils/supabase'
import { internalError, validate } from '../../../utils/http'
import { parseUuid } from '../../../utils/validation'

export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  const sessionId = validate(() => parseUuid(getRouterParam(event, 'id'), 'session id'))
  const db = useServiceRoleClient()

  const { data: session } = await db
    .from('sessions')
    .select('id, user_id, locked_at')
    .eq('id', sessionId)
    .eq('user_id', user.id)
    .single()

  if (!session) {
    throw createError({ statusCode: 404, message: 'Session not found' })
  }
  if (session.locked_at) {
    // Already locked — idempotent OK
    return { locked: true, already_locked: true }
  }

  const { error } = await db
    .from('sessions')
    .update({ locked_at: new Date().toISOString(), status: 'locked' })
    .eq('id', sessionId)
    .is('locked_at', null)

  if (error) {
    internalError('session/lock', error)
  }

  return { locked: true }
})
