import { createHmac, timingSafeEqual } from 'node:crypto'
import { Option, Schema } from 'effect'

// Admin sessions are HS256 JWTs whose `sub` is the admin's email, signed with
// ADMIN_SESSION_SECRET: the shape apps.debugjois.dev issues after a Google
// sign-in, so one sign-in flow can serve both sites.

const Header = Schema.Struct({ alg: Schema.Literal('HS256') })
const Claims = Schema.Struct({ sub: Schema.String, exp: Schema.Number })

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

const decode = <A>(schema: Schema.Decoder<A>, part: string) => {
  try {
    return Schema.decodeUnknownOption(schema)(JSON.parse(Buffer.from(part, 'base64url').toString()))
  } catch {
    return Option.none()
  }
}

const signature = (secret: string, input: string) =>
  createHmac('sha256', secret).update(input).digest()

export const signSessionToken = (
  secret: string,
  email: string,
  lifetimeSeconds: number,
  now = Date.now(),
) => {
  const issuedAt = Math.floor(now / 1000)
  const input = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: email, iat: issuedAt, exp: issuedAt + lifetimeSeconds })}`
  return `${input}.${signature(secret, input).toString('base64url')}`
}

// The email in a correctly signed, unexpired token.
export const verifySessionToken = (
  secret: string,
  token: string,
  now = Date.now(),
): Option.Option<string> => {
  const [header = '', payload = '', signed = '', ...rest] = token.split('.')
  if (rest.length > 0 || Option.isNone(decode(Header, header))) return Option.none()
  const expected = signature(secret, `${header}.${payload}`)
  const actual = Buffer.from(signed, 'base64url')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return Option.none()
  return decode(Claims, payload).pipe(
    Option.filter(claims => claims.exp * 1000 > now),
    Option.map(claims => claims.sub),
  )
}
