// Unit tests for server/utils/validation.ts. No install needed: `bun test tests`.
import { describe, expect, test } from 'bun:test'
import {
  LIMITS, ValidationError, escapeLike, parseAol, parseNotes, parsePerceptions,
  parseRanking, parseStrokes, parseUsername, parseUuid, safeResetRedirect,
} from '../server/utils/validation'

const ids = [
  'ca000000-0000-0000-0000-000000000001',
  'ca000000-0000-0000-0000-000000000002',
  'ca000000-0000-0000-0000-000000000003',
  'ca000000-0000-0000-0000-000000000004',
]
const okRanking = { [ids[0]!]: 1, [ids[1]!]: 2, [ids[2]!]: 3, [ids[3]!]: 4 }

describe('parseRanking (judge + review_others forms)', () => {
  test('accepts a full ranking of this session', () => {
    expect(parseRanking(okRanking, ids)).toEqual(okRanking)
  })
  test("rejects another session's candidate id (cross-user judged_rank write)", () => {
    const foreign = { ...okRanking }
    delete foreign[ids[3]!]
    foreign['cb000000-0000-0000-0000-000000000009'] = 4
    expect(() => parseRanking(foreign, ids)).toThrow(ValidationError)
  })
  test('rejects ties, strings, decimals, extra keys and missing keys', () => {
    expect(() => parseRanking({ ...okRanking, [ids[1]!]: 1 }, ids)).toThrow(ValidationError)
    expect(() => parseRanking({ ...okRanking, [ids[0]!]: '1' }, ids)).toThrow(ValidationError)
    expect(() => parseRanking({ ...okRanking, [ids[0]!]: 1.5 }, ids)).toThrow(ValidationError)
    expect(() => parseRanking({ ...okRanking, extra: 5 }, ids)).toThrow(ValidationError)
    const three = { ...okRanking }
    delete three[ids[0]!]
    expect(() => parseRanking(three, ids)).toThrow(ValidationError)
    expect(() => parseRanking(null, ids)).toThrow(ValidationError)
    expect(() => parseRanking([1, 2, 3, 4], ids)).toThrow(ValidationError)
  })
})

describe('parsePerceptions (capture form)', () => {
  const stroke = { mode: 'pen', width: 2.5, points: [[0.15660248705621302, 0.6012105855855856], [0.2, 0.3]] }
  test('keeps a normal submission and rounds points to 4 decimals', () => {
    const p = parsePerceptions({
      gestalt_tags: ['land', 'water', 'land'],
      sensory: { color: 'blue', texture: '' },
      dimensional_tags: ['tall'],
      ideogram: [stroke],
      sketch: [],
    })
    expect(p.gestalt_tags).toEqual(['land', 'water'])
    expect(p.sensory).toEqual({ color: 'blue', texture: '' })
    expect(p.ideogram[0]!.points[0]).toEqual([0.1566, 0.6012])
  })
  test('rejects unknown tags and sensory fields', () => {
    expect(() => parsePerceptions({ gestalt_tags: ['<img src=x>'] })).toThrow(ValidationError)
    expect(() => parsePerceptions({ dimensional_tags: ['huge'] })).toThrow(ValidationError)
    expect(() => parsePerceptions({ sensory: { __proto__x: 'a' } })).toThrow(ValidationError)
    expect(() => parsePerceptions({ sensory: { color: { nested: true } } })).toThrow(ValidationError)
    expect(() => parsePerceptions({ sensory: { color: 'x'.repeat(LIMITS.sensoryChars + 1) } })).toThrow(ValidationError)
    expect(() => parsePerceptions('nope')).toThrow(ValidationError)
  })
  test('rejects malformed or oversized sketches', () => {
    expect(() => parseStrokes([{ ...stroke, mode: 'fill' }])).toThrow(ValidationError)
    expect(() => parseStrokes([{ ...stroke, width: 999 }])).toThrow(ValidationError)
    expect(() => parseStrokes([{ ...stroke, points: [[NaN, 1]] }])).toThrow(ValidationError)
    expect(() => parseStrokes([{ ...stroke, points: [['1', 1]] }])).toThrow(ValidationError)
    expect(() => parseStrokes([{ ...stroke, points: [[1, 2, 3]] }])).toThrow(ValidationError)
    const big = Array.from({ length: LIMITS.pointsPerStroke + 1 }, () => [0.5, 0.5])
    expect(() => parseStrokes([{ ...stroke, points: big }])).toThrow(ValidationError)
    expect(() => parseStrokes(Array.from({ length: LIMITS.strokes + 1 }, () => stroke))).toThrow(ValidationError)
  })
  test('clamps far-off coordinates instead of storing them', () => {
    expect(parseStrokes([{ ...stroke, points: [[1e9, -1e9]] }])[0]!.points[0]).toEqual([1.5, -0.5])
  })
  test('a max-size sketch stays under the database cap', () => {
    const perStroke = LIMITS.totalPoints / 10
    const strokes = Array.from({ length: 10 }, () => ({
      mode: 'pen', width: 6, points: Array.from({ length: perStroke }, () => [0.12345678, 0.98765432]),
    }))
    const json = JSON.stringify(parseStrokes(strokes)).replace(/,/g, ', ')
    expect(json.length).toBeLessThan(1_000_000)
  })
})

describe('parseAol / parseNotes', () => {
  test('caps total AOL length and notes', () => {
    expect(parseAol(['lighthouse', 'tower'])).toEqual(['lighthouse', 'tower'])
    expect(() => parseAol(['x'.repeat(LIMITS.aolChars + 1)])).toThrow(ValidationError)
    expect(() => parseAol([{}])).toThrow(ValidationError)
    expect(() => parseNotes('x'.repeat(LIMITS.notesChars + 1))).toThrow(ValidationError)
    expect(parseNotes(null)).toBe('')
  })
})

describe('ids, usernames, redirects, LIKE escaping', () => {
  test('uuid', () => {
    expect(parseUuid('CA000000-0000-0000-0000-000000000001')).toBe(ids[0]!)
    expect(() => parseUuid("x' or 1=1")).toThrow(ValidationError)
    expect(() => parseUuid(undefined)).toThrow(ValidationError)
  })
  test('username', () => {
    expect(parseUsername('quiet_cedar_123')).toBe('quiet_cedar_123')
    expect(() => parseUsername('%')).toThrow(ValidationError)
    expect(() => parseUsername('a'.repeat(21))).toThrow(ValidationError)
  })
  test('reset redirect only to this site /auth/reset', () => {
    const host = 'psy-kick.me'
    expect(safeResetRedirect('https://psy-kick.me/auth/reset', host)).toBe('https://psy-kick.me/auth/reset')
    expect(safeResetRedirect('https://psy-kick.me/auth/reset?x=1', host)).toBe('https://psy-kick.me/auth/reset')
    expect(safeResetRedirect('http://psy-kick.me/auth/reset', host)).toBeUndefined()
    expect(safeResetRedirect('https://evil.example/auth/reset', host)).toBeUndefined()
    expect(safeResetRedirect('https://psy-kick.me.evil.example/auth/reset', host)).toBeUndefined()
    expect(safeResetRedirect('https://user@evil.example/auth/reset', host)).toBeUndefined()
    expect(safeResetRedirect('https://psy-kick.me/elsewhere', host)).toBeUndefined()
    expect(safeResetRedirect('javascript:alert(1)', host)).toBeUndefined()
    expect(safeResetRedirect(42, host)).toBeUndefined()
    expect(safeResetRedirect('http://localhost:3000/auth/reset', 'localhost:3000')).toBe('http://localhost:3000/auth/reset')
  })
  test('escapeLike', () => {
    expect(escapeLike('a_b')).toBe('a\\_b')
    expect(escapeLike('%')).toBe('\\%')
  })
})
