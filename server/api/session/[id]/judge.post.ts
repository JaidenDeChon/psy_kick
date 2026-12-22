import { getServerUser } from '../../../utils/auth'
import { useServiceRoleClient } from '../../../utils/supabase'
import { internalError, validate } from '../../../utils/http'
import { parseRanking, parseUuid } from '../../../utils/validation'

export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  const sessionId = validate(() => parseUuid(getRouterParam(event, 'id'), 'session id'))
  const db = useServiceRoleClient()

  const { data: session } = await db
    .from('sessions')
    .select('id, user_id, target_id, locked_at, judged_at')
    .eq('id', sessionId)
    .eq('user_id', user.id)
    .single()

  if (!session) throw createError({ statusCode: 404, message: 'Session not found' })
  if (!session.locked_at) throw createError({ statusCode: 403, message: 'Session must be locked before judging' })
  if (session.judged_at) throw createError({ statusCode: 409, message: 'Session already judged' })

  const body = await readBody(event)

  // Get candidates to find which is the target
  const { data: candidates } = await db
    .from('session_candidates')
    .select('id, is_target')
    .eq('session_id', sessionId)

  if (!candidates || candidates.length !== 4) internalError('session/judge', 'candidate data incomplete')

  // ranking: { [candidate_id]: rank } — exactly THIS session's four candidates,
  // ranks 1–4 once each. Unchecked ids used to reach the judged_rank update below,
  // which runs as the service role, so any user could overwrite any session's ranks.
  const ranking = validate(() => parseRanking(body?.ranking, candidates.map(c => c.id)))

  const targetCandidate = candidates.find((c) => c.is_target)
  if (!targetCandidate) throw createError({ statusCode: 500, message: 'Target candidate not found' })

  const targetRank = ranking[targetCandidate.id]
  const hit = targetRank === 1

  // Record judgement
  const { error: jErr } = await db.from('judgements').insert({
    session_id: sessionId,
    judger_id: user.id,
    ranking,
    hit,
  })
  if (jErr) {
    if (jErr.code === '23505') throw createError({ statusCode: 409, message: 'Session already judged' })
    internalError('session/judge', jErr)
  }

  // Update candidate ranks (scoped to this session as a second guard)
  for (const [candidateId, rank] of Object.entries(ranking)) {
    const { error } = await db
      .from('session_candidates')
      .update({ judged_rank: rank })
      .eq('id', candidateId)
      .eq('session_id', sessionId)
    if (error) internalError('session/judge', error)
  }

  // Mark session judged
  const { error: sErr } = await db
    .from('sessions')
    .update({ judged_at: new Date().toISOString(), status: 'judged' })
    .eq('id', sessionId)
  if (sErr) internalError('session/judge', sErr)

  return {
    hit,
    target_candidate_id: targetCandidate.id,
    target_rank: targetRank,
  }
})
