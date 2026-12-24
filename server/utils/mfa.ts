/**
 * Two-factor (authenticator app) checks shared by the server gate and the
 * browser. Pure: no h3, no Supabase client, so the plugin and tests can import it.
 *
 * A Supabase session starts at assurance level `aal1` (password, Google or a
 * recovery link). An account that has a verified authenticator factor must step
 * up to `aal2` with a 6-digit code before the API serves it (security standard §5.2).
 */
export interface FactorLike {
  status?: string | null
  factor_type?: string | null
}

/** The `aal` claim of a Supabase access token, or null if it can't be read. */
export function tokenAal(token: string | null | undefined): string | null {
  const part = token?.split('.')[1]
  if (!part) return null
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const claims = JSON.parse(atob(padded)) as { aal?: unknown }
    return typeof claims.aal === 'string' ? claims.aal : null
  }
  catch {
    return null
  }
}

/** Whether the account has finished setting up an authenticator app. */
export function hasVerifiedFactor(factors: readonly FactorLike[] | null | undefined): boolean {
  return (factors ?? []).some(f => f.status === 'verified' && f.factor_type === 'totp')
}

/** Whether this session still owes its second step. Unknown levels count as owing. */
export function needsSecondFactor(aal: string | null, factors: readonly FactorLike[] | null | undefined): boolean {
  return hasVerifiedFactor(factors) && aal !== 'aal2'
}

/** Normalise a typed code: digits only, exactly six. Returns null if it isn't one. */
export function parseTotpCode(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const digits = value.replace(/\s+/g, '')
  return /^\d{6}$/.test(digits) ? digits : null
}

export const MFA_REQUIRED = 'mfa_required'
