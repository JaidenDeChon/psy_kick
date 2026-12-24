import { describe, expect, test } from 'bun:test'
import { hasVerifiedFactor, needsSecondFactor, parseTotpCode, tokenAal } from '../server/utils/mfa'

function token(claims: Record<string, unknown>): string {
  const b64url = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(claims)}.sig`
}

const totp = { factor_type: 'totp', status: 'verified' }

describe('tokenAal', () => {
  test('reads aal1 and aal2', () => {
    expect(tokenAal(token({ aal: 'aal1' }))).toBe('aal1')
    expect(tokenAal(token({ aal: 'aal2', sub: 'x?y>z' }))).toBe('aal2')
  })
  test('missing or broken tokens give null', () => {
    expect(tokenAal(undefined)).toBeNull()
    expect(tokenAal('')).toBeNull()
    expect(tokenAal('not-a-jwt')).toBeNull()
    expect(tokenAal('a.%%%.c')).toBeNull()
    expect(tokenAal(token({ sub: 'x' }))).toBeNull()
    expect(tokenAal(token({ aal: 2 }))).toBeNull()
  })
})

describe('needsSecondFactor', () => {
  test('accounts without a verified authenticator never owe a code', () => {
    expect(needsSecondFactor('aal1', undefined)).toBe(false)
    expect(needsSecondFactor('aal1', [])).toBe(false)
    expect(needsSecondFactor('aal1', [{ factor_type: 'totp', status: 'unverified' }])).toBe(false)
    expect(needsSecondFactor('aal1', [{ factor_type: 'phone', status: 'verified' }])).toBe(false)
  })
  test('a verified authenticator needs aal2', () => {
    expect(needsSecondFactor('aal1', [totp])).toBe(true)
    expect(needsSecondFactor(null, [totp])).toBe(true)
    expect(needsSecondFactor('aal3', [totp])).toBe(true)
    expect(needsSecondFactor('aal2', [totp])).toBe(false)
    expect(hasVerifiedFactor([totp])).toBe(true)
  })
})

describe('parseTotpCode', () => {
  test('six digits, spaces allowed', () => {
    expect(parseTotpCode('123456')).toBe('123456')
    expect(parseTotpCode('123 456')).toBe('123456')
  })
  test('anything else is refused', () => {
    for (const bad of ['12345', '1234567', 'abcdef', '12345a', '', null, 123456]) expect(parseTotpCode(bad)).toBeNull()
  })
})
