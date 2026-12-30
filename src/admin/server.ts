import { Config, Effect, Layer, Option, Redacted } from 'effect'
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http'
// Node runs the admin with type stripping (see main.ts), so its local imports
// name `.ts` files.
import { articlePath, formatArticleDate } from '../domain/Article.ts'
import { listArticles } from './articles.ts'
import { verifySessionToken } from './session-token.ts'

// The cookie that holds an admin's session token.
export const SESSION_COOKIE = 'cg_admin_session'

// Every admin response is per visitor, so neither CloudFront nor a browser
// may keep it.
const noStore = HttpServerResponse.setHeader('Cache-Control', 'private, no-store')

// The admin the request's session cookie signs in: a token signed with
// ADMIN_SESSION_SECRET for an email listed in ADMIN_EMAILS (comma-separated).
// Without a secret, nobody can sign in.
const signedInAdmin = Effect.gen(function* () {
  const secret = yield* Config.option(Config.Redacted('ADMIN_SESSION_SECRET'))
  const emails = (yield* Config.String('ADMIN_EMAILS').pipe(Config.withDefault('')))
    .split(',')
    .map(email => email.trim())
  const token = (yield* HttpServerRequest.HttpServerRequest).cookies[SESSION_COOKIE]
  return secret.pipe(
    Option.flatMap(key =>
      token === undefined ? Option.none() : verifySessionToken(Redacted.value(key), token),
    ),
    Option.filter(email => email !== '' && emails.includes(email)),
  )
})

const escapeHtml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

// A whole admin page, styled like the site's terminal look. `body` is HTML.
const page = (title: string, body: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)} · cottongeeks admin</title>
<style>
:root { color-scheme: dark; background: #1e1e2e; color: #cdd6f4; font: 14px/1.6 ui-monospace, Menlo, Consolas, monospace; }
main { max-width: 88ch; margin: 2lh auto; padding: 0 2ch; }
h1 { font-size: 1em; margin: 0 0 1lh; }
p { margin: 0 0 1lh; color: #a6adc8; }
table { border-collapse: collapse; width: 100%; }
th, td { text-align: left; vertical-align: top; padding: 0 2ch 0.5lh 0; }
th { color: #a6adc8; font-weight: normal; border-bottom: 1px solid #45475a; }
td:not(:nth-child(2)) { white-space: nowrap; }
a { color: #89b4fa; }
.draft { color: #f9e2af; }
</style>
</head>
<body>
<main>
<h1>${escapeHtml(title)}</h1>
${body}
</main>
</body>
</html>
`

// GET /admin: every article, drafts included, for a signed-in admin.
const AdminPage = HttpRouter.add(
  'GET',
  '/admin',
  Effect.gen(function* () {
    const admin = yield* signedInAdmin
    if (Option.isNone(admin)) {
      return HttpServerResponse.html(
        page('Sign in required', `<p>This page needs an admin session.</p>`),
      ).pipe(HttpServerResponse.setStatus(401), noStore)
    }
    const rows = (yield* listArticles).map(
      article => `<tr>
<td>${formatArticleDate(article.date)}</td>
<td><a href="${escapeHtml(articlePath(article))}">${escapeHtml(article.title)}</a></td>
<td>${article.draft ? '<span class="draft">draft</span>' : 'published'}</td>
</tr>`,
    )
    return HttpServerResponse.html(
      page(
        'Articles',
        `<p>Signed in as ${escapeHtml(admin.value)}</p>
<table>
<thead><tr><th>Date</th><th>Title</th><th>Status</th></tr></thead>
<tbody>
${rows.join('\n')}
</tbody>
</table>`,
      ),
    ).pipe(noStore)
  }),
)

// Any other path or method.
const NotFound = HttpRouter.add(
  '*',
  '*',
  HttpServerResponse.text('Not found', { status: 404 }).pipe(noStore),
)

// The admin's routes. main.ts serves them over Node's HTTP server.
export const AdminRoutes = Layer.mergeAll(AdminPage, NotFound)
