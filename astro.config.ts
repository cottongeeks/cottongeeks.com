import { defineConfig } from 'astro/config'

import react from '@astrojs/react'
import tailwindcss from '@tailwindcss/vite'
import oxlint from 'vite-plugin-oxlint'

import mdx from '@astrojs/mdx'
import { unified } from '@astrojs/markdown-remark'
import remarkMath from 'remark-math'
import remarkEmbeds from './src/components/embeds/remark-plugin'
import rehypeKatex from 'rehype-katex'
import rehypeSlug from 'rehype-slug'
import rehypeAutolinkHeadings from 'rehype-autolink-headings'

// https://astro.build/config
export default defineConfig({
  // Disable Astro's dev toolbar to avoid its missing source map requests in dev.
  devToolbar: {
    enabled: false,
  },
  integrations: [react(), mdx()],
  markdown: {
    // Astro 6.4+ pluggable Markdown pipeline: remark/rehype plugins are now
    // configured directly on the unified processor instead of top-level options.
    // `remarkEmbeds` replaces the astro-embed integration: it auto-converts bare
    // embed URLs into components and injects their imports.
    processor: unified({
      remarkPlugins: [remarkMath, remarkEmbeds],
      rehypePlugins: [
        rehypeKatex,
        rehypeSlug,
        [
          rehypeAutolinkHeadings,
          {
            behavior: 'append',
            properties: { ariaHidden: true, tabIndex: -1, class: 'heading-anchor' },
            content: { type: 'text', value: '¶' },
          },
        ],
      ],
    }),
  },
  build: {
    format: 'file',
  },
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
