import type { Components } from '../../markdown-components/components'

// The components these articles can place, by the name they use in Markdown:
// `<Counter initial={5} />`. The article page passes this map to the browser,
// which mounts each tag's component, and tsconfig.check.json points the content mapper
// at it, so `npm run typecheck` checks every article's tags against it. To give
// an article a new component, add a line here; another collection or page can
// pass its own map.
export const articleComponents = {
  Counter: async () => (await import('../../components/Counter')).Counter,
} satisfies Components
