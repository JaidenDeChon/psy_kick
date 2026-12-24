import { getServerUser, requireCloudVerified } from '../../utils/auth'
import { useServiceRoleClient } from '../../utils/supabase'
import { internalError, validate } from '../../utils/http'
import { parseRanking, parseUuid } from '../../utils/validation'

/**
 * Record one blind crowd-judgement. The session must be in THIS judge's
 * server-assigned queue (re-checked here, not trusted from the client): locked,
 * owner cloud + verified and opted-in, not the judge's own, not already judged by
 * them. The hit is computed server-side from `is_target` — which is never sent to
 * the client. Per decision-log #11 the judge gets their own result immediately.
 */
export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  requireCloudVerified(user)

  const body = await readBody(event)
  const sessionId = validate(() => parseUuid(body?.session_id, 'session_id'))

  const db = useServiceRoleClient()

  // Eligibility — the session must currently be in this judge's queue. This single
  // check enforces every pool rule (locked, opted-in, owner verified, not own, not
  // already judged) from one source of truth.
  const { data: queue, error: qErr } = await db.rpc('review_queue', { judge: user.id })
  if (qErr) internalError('review/submit', qErr)
  const rows = queue ?? []
  if (!rows.some((r: { session_id: string }) => r.session_id === sessionId)) {
    throw createError({ statusCode: 409, message: 'This session is no longer available to judge.' })
  }

  // Find the true target (server-only) and score the ranking.
  const { data: candidates } = await db
    .from('session_candidates')
    .select('id, is_target')
    .eq('session_id', sessionId)
  if (!candidates || candidates.length !== 4) internalError('review/submit', 'candidate data incomplete')
  const target = candidates.find(c => c.is_target)
  if (!target) throw createError({ statusCode: 500, message: 'Target candidate not found' })

  // Exactly this session's four candidates, ranked 1–4 once each.
  const ranking = validate(() => parseRanking(body?.ranking, candidates.map(c => c.id)))

  const targetRank = ranking[target.id]
  const hit = targetRank === 1

  // Insert the crowd judgement. unique(session_id, judger_id) defends against a
  // double-submit race. Note: we DON'T touch judged_rank / judged_at / status —
  // those belong to the owner's own self-judge flow.
  const { error: jErr } = await db.from('judgements').insert({
    session_id: sessionId,
    judger_id: user.id,
    ranking,
    hit,
  })
  if (jErr) {
    if (jErr.code === '23505') {
      throw createError({ statusCode: 409, message: 'You have already judged this session.' })
    }
    internalError('review/submit', jErr)
  }

  // remaining = the queue minus the session just judged.
  const remaining = rows.length - 1

  return {
    hit,
    target_candidate_id: target.id,
    target_rank: targetRank,
    remaining,
  }
})
