import GithubSlugger from 'github-slugger'
import { defineHastPlugin } from 'satteri'

// Gives each heading an id and a trailing `¶` link to itself, which
// `scripts/anchor-links.ts` turns into copy-link buttons. Astro's own
// heading-id plugin runs after this one, keeps these ids, and slugs with the
// same library. A factory, so each document gets a fresh slugger.
export const headingAnchorsPlugin = () => {
  const slugger = new GithubSlugger()
  return defineHastPlugin({
    name: 'cottongeeks-heading-anchors',
    element: {
      filter: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
      visit(node, ctx) {
        const existing = node.properties?.id
        const id = typeof existing === 'string' ? existing : slugger.slug(ctx.textContent(node))
        ctx.setProperty(node, 'id', id)
        ctx.appendChild(node, {
          type: 'element',
          tagName: 'a',
          properties: {
            ariaHidden: 'true',
            tabIndex: -1,
            className: ['heading-anchor'],
            href: `#${id}`,
          },
          children: [{ type: 'text', value: '¶' }],
        })
      },
    },
  })
}
