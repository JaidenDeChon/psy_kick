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
    .select('id, user_id, status, judged_at')
    .eq('id', sessionId)
    .eq('user_id', user.id)
    .single()

  if (!session) {
    throw createError({ statusCode: 404, message: 'Session not found' })
  }
  if (session.status === 'revealed') {
    // A completed, scored session lives in history — not cancellable.
    throw createError({ statusCode: 409, message: 'Session is already complete and cannot be cancelled.' })
  }
  if (session.judged_at) {
    // Once the owner has seen their own hit/miss, discarding the session would let
    // them keep only the hits (and would delete the crowd's votes on it). §3.3
    throw createError({ statusCode: 409, message: 'This session is already scored, so it can no longer be cancelled. Reveal it to finish.' })
  }

  // Discard the session; candidates / perceptions / aol cascade on delete.
  const { error } = await db
    .from('sessions')
    .delete()
    .eq('id', sessionId)
    .eq('user_id', user.id)
    .is('judged_at', null)

  if (error) {
    internalError('session/cancel', error)
  }

  return { cancelled: true }
})
