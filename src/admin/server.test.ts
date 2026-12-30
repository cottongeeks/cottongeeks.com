import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { admin, SESSION_COOKIE } from './server'
import { signSessionToken } from './session-token'

const secret = 'a-session-secret-that-is-long-enough'

beforeAll(() => {
  vi.stubEnv('ADMIN_SESSION_SECRET', secret)
  vi.stubEnv('ADMIN_EMAILS', 'hi@cottongeeks.com, editor@cottongeeks.com')
})
afterAll(() => {
  vi.unstubAllEnvs()
})

const get = (token?: string) =>
  admin.handler(
    new Request('https://www.cottongeeks.com/admin', {
      headers: token === undefined ? {} : { cookie: `${SESSION_COOKIE}=${token}` },
    }),
  )

describe('/admin', () => {
  it('lists every article, drafts included, for a listed admin', async () => {
    const response = await get(signSessionToken(secret, 'editor@cottongeeks.com', 60))
    const html = await response.text()
    expect(response.status).toBe(200)
    expect(html).toContain('Signed in as editor@cottongeeks.com')
    expect(html).toContain(
      '<a href="/articles/2025-07-10-running-a-static-website-in-aws-for-55-cents">Running a static website in AWS for $0.55</a>',
    )
    expect(html).toContain(
      '<td><a href="/articles/2024-06-22-demo">Demo</a></td>\n<td><span class="draft">draft</span></td>',
    )
  })

  it.each([
    ['no session', undefined],
    ['a session for an unlisted email', signSessionToken(secret, 'eve@example.com', 60)],
    ['an expired session', signSessionToken(secret, 'hi@cottongeeks.com', -1)],
  ])('refuses %s', async (_, token) => {
    const response = await get(token)
    expect(response.status).toBe(401)
    expect(await response.text()).not.toContain('/articles/')
  })
})
