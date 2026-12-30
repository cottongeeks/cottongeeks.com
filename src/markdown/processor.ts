import { satteri } from '@astrojs/markdown-satteri'
import { componentsPlugin, markdownFeatures } from './components-plugin'
import { embedsPlugin } from './embeds-plugin'
import { tweet } from './embeds/tweet'
import { youTube } from './embeds/youtube'
import { headingAnchorsPlugin } from './heading-anchors'
import { mathPlugin } from './math-plugin'

// Astro's Rust Markdown pipeline (Sätteri) with this site's extensions: KaTeX
// math, MDX-style component tags, embeds for YouTube and X URLs that stand on
// their own line, and heading anchors. Another embed is a module like
// embeds/youtube.ts added to the list here. Astro adds Shiki
// highlighting, image optimization and heading ids around these.
export const markdownProcessor = () =>
  satteri({
    features: markdownFeatures,
    mdastPlugins: [mathPlugin, componentsPlugin, embedsPlugin([youTube, tweet])],
    hastPlugins: [headingAnchorsPlugin],
  })
