// Plain `tsc` (and oxlint's type-aware rules) can't read .astro files; only Astro's
// language server can. This fallback types .astro imports in .ts files, such as the
// embeds barrel, as Astro components. Editors running the Astro plugin keep the real types.
declare module '*.astro' {
  import type { AstroComponentFactory } from 'astro/runtime/server/index.js'
  const Component: AstroComponentFactory
  export default Component
}
