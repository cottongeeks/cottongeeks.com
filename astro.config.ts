import node from '@astrojs/node'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'astro/config'
import oxlint from 'vite-plugin-oxlint'
import { markdownProcessor } from './src/markdown/processor'

// https://astro.build/config
export default defineConfig({
  site: 'https://www.cottongeeks.com',
  // Every page renders on demand in the Lambda Web Function, and the cache
  // provider below decides how long the memory LRU and CloudFront keep it.
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  // `/articles/` redirects to `/articles`, as the CloudFront function did.
  trailingSlash: 'never',
  cache: {
    provider: {
      entrypoint: new URL('./src/cache/provider.ts', import.meta.url),
      // No page reads the query string, so the memory cache keys pages by path
      // alone and `/?a=1`, `/?a=2`, … can't push real pages out.
      config: { max: 500, query: { include: [] } },
    },
  },
  // Seconds each public page stays fresh (`maxAge`) and may then be served
  // stale while it re-renders (`swr`). A deploy must purge CloudFront, since a
  // cached page links the previous build's hashed assets. Routes without a
  // rule, such as the admin and 404s, are never cached.
  routeRules: {
    '/': { maxAge: 3600, swr: 86400 },
    '/articles': { maxAge: 600, swr: 86400, tags: ['articles'] },
    '/articles/[slug]': { maxAge: 3600, swr: 86400, tags: ['articles'] },
    '/rss.xml': { maxAge: 3600, swr: 86400, tags: ['articles'] },
  },
  markdown: { processor: markdownProcessor() },
  // Disable Astro's dev toolbar to avoid its missing source map requests in dev.
  devToolbar: { enabled: false },
  vite: {
    plugins: [
      tailwindcss(),
      // Lint with oxlint on dev server start and on every HMR update. Dev-only: during
      // `astro build` the plugin would run once per internal Vite build, the first time
      // before content types are generated; `npm run lint` is the gate for CI instead.
      { ...oxlint(), apply: 'serve' },
    ],
    server: {
      // The background dev server (`astro dev --background`, the default for agents) writes
      // its output to this file. Watching it would turn each oxlint report into an HMR update
      // that re-runs oxlint, looping forever.
      watch: { ignored: ['**/.astro/dev.log'] },
    },
  },
})
