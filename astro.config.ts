import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'astro/config'
import oxlint from 'vite-plugin-oxlint'
import { markdownProcessor } from './src/markdown/processor'

// https://astro.build/config
export default defineConfig({
  site: 'https://www.cottongeeks.com',
  // Every page is written to HTML at build, for S3 behind CloudFront. Nothing
  // from Astro runs after the build; the admin is a separate Effect server.
  output: 'static',
  // `/articles/foo` is written as `articles/foo.html`, the layout the site's
  // CloudFront function maps clean URLs to.
  build: { format: 'file' },
  // Links never end in `/`, and the dev server answers 404 for one that does.
  trailingSlash: 'never',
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
