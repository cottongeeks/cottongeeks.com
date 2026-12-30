import type { CacheProviderFactory } from 'astro'
import memoryProvider from 'astro/cache/memory'
import { buildCacheControlDirectives, setConditionalHeaders } from 'astro/cache/provider-utils'

// Caches pages rendered on demand at two levels: Astro's in-memory LRU in each
// Lambda execution environment, and the CDN in front of it.
//
// `CDN-Cache-Control` and `Cache-Tag` are for the memory LRU, which reads them
// before Astro strips them from the response. `Cache-Control` reaches the
// client: `s-maxage` lets CloudFront keep the page for `maxAge` seconds and
// serve it stale for `swr` more, while `max-age=0` makes browsers revalidate,
// since an invalidation can purge CloudFront but not browser caches.
const factory: CacheProviderFactory = config => {
  const memory = memoryProvider(config)
  const onRequest = memory.onRequest?.bind(memory)
  return {
    name: 'cottongeeks-cache',
    ...(onRequest === undefined ? {} : { onRequest }),
    setHeaders(options) {
      const headers = new Headers()
      const directives = buildCacheControlDirectives(options)
      if (directives !== undefined) {
        headers.set('CDN-Cache-Control', directives)
        headers.set(
          'Cache-Control',
          buildCacheControlDirectives(
            { ...options, maxAge: 0 },
            options.maxAge === undefined ? ['public'] : ['public', `s-maxage=${options.maxAge}`],
          ) ?? 'public',
        )
      }
      if (options.tags?.length) headers.set('Cache-Tag', options.tags.join(', '))
      setConditionalHeaders(headers, options)
      return headers
    },
    // Only this execution environment's memory is purged. Purging CloudFront by
    // path belongs here once the distribution exists.
    invalidate: options => memory.invalidate(options),
  }
}

export default factory
