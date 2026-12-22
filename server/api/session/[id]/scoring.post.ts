import { getServerUser } from '../../../utils/auth'
import { useServiceRoleClient } from '../../../utils/supabase'
import { internalError, validate } from '../../../utils/http'
import { parseUuid } from '../../../utils/validation'

/**
 * Owner control over the opt-out judging pool (§5.3): toggle whether others may
 * score this session. Default on. Turning it off stops NEW judgements; any
 * existing crowd-score is kept-but-frozen (still shown to the owner) — the
 * crowd-stat view simply stops growing because the queue excludes the session.
 */
export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  const sessionId = validate(() => parseUuid(getRouterParam(event, 'id'), 'session id'))
  const body = await readBody(event)
  const allow = body?.allow !== false

  const db = useServiceRoleClient()

  const { data: session } = await db
    .from('sessions')
    .select('id, user_id')
    .eq('id', sessionId)
    .eq('user_id', user.id)
    .single()
  if (!session) throw createError({ statusCode: 404, message: 'Session not found' })

  const { error } = await db
    .from('sessions')
    .update({ allow_public_scoring: allow })
    .eq('id', sessionId)
  if (error) internalError('session/scoring', error)

  return { allow_public_scoring: allow }
})
