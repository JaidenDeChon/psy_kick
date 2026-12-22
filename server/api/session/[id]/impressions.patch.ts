import { getServerUser } from '../../../utils/auth'
import { useServiceRoleClient } from '../../../utils/supabase'
import { internalError, validate } from '../../../utils/http'
import { parseAol, parseNotes, parsePerceptions, parseUuid } from '../../../utils/validation'

export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  const sessionId = validate(() => parseUuid(getRouterParam(event, 'id'), 'session id'))
  const db = useServiceRoleClient()

  // Verify ownership and not locked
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
    throw createError({ statusCode: 403, message: 'Session is locked' })
  }

  const body = await readBody(event)
  if (!body || typeof body !== 'object') throw createError({ statusCode: 400, message: 'Nothing to save' })

  // Validate everything before writing anything (§4.2): fixed tag vocabularies,
  // known sensory fields, length caps, and sketch strokes that are small, numeric
  // and well formed. The perceptions are shown to other people's browsers when the
  // session is crowd-judged, so their size and shape matter beyond this user.
  const perceptions = body.perceptions !== undefined ? validate(() => parsePerceptions(body.perceptions)) : undefined
  const aol = body.aol !== undefined ? validate(() => parseAol(body.aol)) : undefined
  const notes = body.notes !== undefined ? validate(() => parseNotes(body.notes)) : undefined

  // Update perceptions
  if (perceptions) {
    const { error } = await db
      .from('session_perceptions')
      .upsert({ session_id: sessionId, ...perceptions })

    if (error) internalError('session/impressions', error)
  }

  // Update AOL
  if (aol) {
    const { error } = await db
      .from('session_aol')
      .upsert({ session_id: sessionId, entries: aol })

    if (error) internalError('session/impressions', error)
  }

  // Update notes
  if (notes !== undefined) {
    const { error } = await db
      .from('sessions')
      .update({ notes })
      .eq('id', sessionId)
      .is('locked_at', null)

    if (error) internalError('session/impressions', error)
  }

  return { saved: true }
})
