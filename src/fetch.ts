import { astro, FetchState } from 'astro/fetch'
import { admin } from './admin/server'

// A response that no route rule made cacheable, such as the admin or a 404,
// must not be kept by CloudFront, which would otherwise apply its default TTL.
const noStoreUnlessCacheable = async (pending: Promise<Response>) => {
  const response = await pending
  if (response.headers.has('Cache-Control')) return response
  // A copy, since some responses, such as redirects, have immutable headers.
  const uncached = new Response(response.body, response)
  uncached.headers.set('Cache-Control', 'private, no-store')
  return uncached
}

// Astro 7 hands every request that isn't a static file to this handler. The
// admin, `/admin` and anything under it, runs on Effect's HTTP router and
// never reaches Astro; everything else goes through Astro's pipeline.
export default {
  fetch(request: Request) {
    const { pathname } = new URL(request.url)
    return noStoreUnlessCacheable(
      pathname === '/admin' || pathname.startsWith('/admin/')
        ? admin.handler(request)
        : astro(new FetchState(request)),
    )
  },
}
