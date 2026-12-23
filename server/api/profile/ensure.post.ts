import type { User } from '@supabase/supabase-js'
import { getServerUser } from '../../utils/auth'
import { useServiceRoleClient } from '../../utils/supabase'
import { generateHandle, handleFromEmail, isGeneratedHandle, USERNAME_RE } from '../../utils/handles'
import { internalError } from '../../utils/http'

/**
 * The username chosen at sign-up, once the account is no longer a guest. Sign-up
 * stores it in user metadata (see composables/useAuth.ts) instead of claiming it,
 * so guests (anonymous accounts) never hold a chosen username (standard §5.1).
 */
function pendingUsername(user: User): string | null {
  if (user.is_anonymous) return null
  const name = user.user_metadata?.pending_username
  return typeof name === 'string' && USERNAME_RE.test(name) ? name : null
}

/** The private/public choice from the sign-up form (migration 009), if any. */
function pendingPrivacy(user: User): boolean | null {
  if (user.is_anonymous) return null
  const v = user.user_metadata?.pending_private
  return typeof v === 'boolean' ? v : null
}

async function clearPending(db: ReturnType<typeof useServiceRoleClient>, user: User) {
  const { error } = await db.auth.admin.updateUserById(user.id, {
    user_metadata: { ...user.user_metadata, pending_username: null, pending_private: null },
  })
  if (error) console.error('[profile/ensure] could not clear pending_username:', error.status, error.message)
}

export default defineEventHandler(async (event) => {
  const { user } = await getServerUser(event)
  const db = useServiceRoleClient()
  const pending = pendingUsername(user)
  const privacy = pendingPrivacy(user)

  const { data: existing } = await db
    .from('profiles')
    .select('id, handle, privacy_notice_pending')
    .eq('id', user.id)
    .single()

  // One-time notice for accounts that existed before private accounts (migration 009).
  const privacyNotice = !user.is_anonymous && existing?.privacy_notice_pending === true

  if (existing) {
    // Apply the sign-up form's private/public choice once the account is confirmed.
    if (privacy !== null) {
      const { error } = await db.from('profiles').update({ is_private: privacy }).eq('id', user.id)
      if (error) internalError('profile/ensure', error)
    }

    // A guest who just confirmed their email still has the placeholder handle
    // from their guest days: swap in the name they chose at sign-up.
    if (pending && isGeneratedHandle(existing.handle)) {
      const { error } = await db.from('profiles').update({ handle: pending }).eq('id', user.id)
      if (!error) {
        await clearPending(db, user)
        return { handle: pending, privacy_notice: privacyNotice }
      }
      // 23505: someone else confirmed that name first. Keep the placeholder; the
      // username can be changed in settings.
      if (error.code !== '23505') internalError('profile/ensure', error)
    }
    if (pending || privacy !== null) await clearPending(db, user)
    return { handle: existing.handle, privacy_notice: privacyNotice }
  }

  // New profile. Guests get a generated placeholder (never shown to anyone). A
  // signed-up account prefers the name it chose, then its email's local-part
  // (e.g. Google sign-in → "alex" from alex@…), then generated handles. The
  // lower(handle) unique index makes each insert the source of truth for
  // availability, so we try candidates until one lands.
  const candidates: string[] = []
  if (pending) candidates.push(pending)
  const fromEmail = user.is_anonymous ? null : handleFromEmail(user.email)
  if (fromEmail) candidates.push(fromEmail)
  for (let i = 0; i < 5; i++) candidates.push(generateHandle())

  for (const handle of candidates) {
    const { error } = await db.from('profiles').insert({ id: user.id, handle, ...(privacy !== null ? { is_private: privacy } : {}) })
    if (!error) {
      if (pending || privacy !== null) await clearPending(db, user)
      return { handle }
    }

    // 23505 = unique violation: either this id already got a profile (a concurrent
    // ensure won the race) or the handle is taken. Re-check our own row before
    // moving on; if it exists now, return it — otherwise try the next candidate.
    if (error.code === '23505') {
      const { data: now } = await db.from('profiles').select('handle').eq('id', user.id).single()
      if (now) return { handle: now.handle }
      continue
    }
    internalError('profile/ensure', error)
  }

  throw createError({ statusCode: 500, message: 'Failed to allocate a unique handle.' })
})
