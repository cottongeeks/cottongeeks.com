import { Option } from 'effect'
import { describe, expect, it } from 'vitest'
import { signSessionToken, verifySessionToken } from './session-token'

const secret = 'a-session-secret-that-is-long-enough'
const now = Date.UTC(2026, 0, 1)
const token = signSessionToken(secret, 'hi@cottongeeks.com', 60, now)
const [header = '', payload = '', signature = ''] = token.split('.')

const json = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

describe('admin session tokens', () => {
  it('verify to their email until they expire', () => {
    expect(verifySessionToken(secret, token, now + 59_999)).toEqual(
      Option.some('hi@cottongeeks.com'),
    )
    expect(verifySessionToken(secret, token, now + 60_000)).toEqual(Option.none())
  })

  it.each([
    ['another secret', verifySessionToken('another-secret-that-is-long-enough', token, now)],
    [
      'a changed email',
      verifySessionToken(
        secret,
        `${header}.${json({ sub: 'eve@example.com', exp: now / 1000 + 60 })}.${signature}`,
        now,
      ),
    ],
    ['an unsigned token', verifySessionToken(secret, `${json({ alg: 'none' })}.${payload}.`, now)],
    ['an extra segment', verifySessionToken(secret, `${token}.x`, now)],
  ])('reject %s', (_, result) => {
    expect(result).toEqual(Option.none())
  })
})
