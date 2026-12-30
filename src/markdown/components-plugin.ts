import type { Html, Nodes } from 'mdast'
import { existsSync, readFileSync } from 'node:fs'
import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineMdastPlugin, type Features, markdownToHtml, type MdastVisitorContext } from 'satteri'
// The content mapper runs this module with Node's type stripping, so the
// imports it loads name their `.ts` files.
import { placeholderHtml } from '../markdown-components/placeholder.ts'
import {
  type ComponentTag,
  ComponentTagError,
  isComponentTag,
  parseComponentTag,
} from './component-tag.ts'

// The Markdown syntax articles are written in. The site's processor and the
// content mapper parse with the same features, so they find the same tags.
export const markdownFeatures = { math: true } satisfies Features

// Astro passes Sätteri an article's body, trimmed and without its frontmatter,
// so node positions count from the body's first line. This is how many lines of
// the file come before the body; it is 0 when the source is the whole file.
const linesBeforeSource = (ctx: MdastVisitorContext) => {
  if (ctx.fileURL === undefined || !existsSync(ctx.fileURL)) return 0
  const file = readFileSync(ctx.fileURL, 'utf8')
  // The body runs to the end of the file, so its last occurrence is the body.
  const start = file.lastIndexOf(ctx.source)
  return start <= 0 ? 0 : file.slice(0, start).split('\n').length - 1
}

// `src/content/articles/demo.md:42`, for errors and for the placeholder's `at`.
const location = (ctx: MdastVisitorContext, node: Nodes) => {
  const file = ctx.fileURL ? relative(process.cwd(), fileURLToPath(ctx.fileURL)) : 'Markdown'
  const line = node.position?.start.line
  return `${file}:${line === undefined ? '?' : line + linesBeforeSource(ctx)}`
}

const fail = (ctx: MdastVisitorContext, node: Nodes, message: string): never => {
  throw new Error(`${location(ctx, node)}: ${message}`)
}

// A block's own source. CommonMark splits some tags apart, such as one spread
// over several lines or a {JSON} value with spaces, and the source keeps them
// whole.
export const sourceOf = (ctx: MdastVisitorContext, node: Nodes) => {
  const start = node.position?.start.offset
  const end = node.position?.end.offset
  return start === undefined || end === undefined ? '' : ctx.source.slice(start, end)
}

// Where an HTML block may hold a tag: at the top level, in a quote or in a
// list item. Anywhere else, such as a heading, a table cell or emphasis, the
// tag shares a line with text.
const blockParents = new Set(['root', 'blockquote', 'listItem'])

// Visits the blocks that hold a component tag: a paragraph or HTML block whose
// whole source is one tag. `misplaced` gets a tag that shares a line with text.
const visitTags = (handlers: {
  tag: (node: Nodes, ctx: MdastVisitorContext, source: string) => void
  misplaced: (node: Nodes, ctx: MdastVisitorContext) => void
}) =>
  defineMdastPlugin({
    name: 'cottongeeks-components',
    options: { position: true },
    paragraph(node, ctx) {
      const source = sourceOf(ctx, node)
      if (isComponentTag(source)) handlers.tag(node, ctx, source)
    },
    html(node, ctx) {
      if (!isComponentTag(node.value)) return
      const parent = ctx.parent(node)
      // A paragraph that is one tag across several lines is handled above.
      if (parent?.type === 'paragraph' && isComponentTag(sourceOf(ctx, parent))) return
      if (parent === undefined || blockParents.has(parent.type)) {
        handlers.tag(node, ctx, sourceOf(ctx, node))
      } else {
        handlers.misplaced(node, ctx)
      }
    },
  })

const placeholderForTag = (ctx: MdastVisitorContext, node: Nodes, source: string): Html => {
  try {
    const { name, attributes } = parseComponentTag(source)
    return {
      type: 'html',
      value: placeholderHtml({ name, props: attributes, at: location(ctx, node) }),
    }
  } catch (error) {
    if (error instanceof ComponentTagError) return fail(ctx, node, error.message)
    throw error
  }
}

// Turns MDX-style component tags into empty `<cg-component>` placeholders
// that the browser mounts each component into. The build checks only the
// syntax: a tag must be self-closing and stand alone in its block. Which
// components exist, and their props, is up to the page's `Components` map,
// which the content mapper checks at compile time.
export const componentsPlugin = visitTags({
  tag: (node, ctx, source) => ctx.replaceNode(node, placeholderForTag(ctx, node, source)),
  misplaced: (node, ctx) => fail(ctx, node, 'Components must stand on their own line'),
})

// What the content mapper needs from one Markdown file: each tag with the
// offset its source starts at, and each syntax error as offsets into the file.
export interface TagsInMarkdown {
  readonly tags: readonly { readonly start: number; readonly tag: ComponentTag }[]
  readonly errors: readonly { readonly start: number; readonly end: number; message: string }[]
}

// Reads the component tags of a whole Markdown file, frontmatter included, the
// way componentsPlugin finds them, but collects syntax errors instead of
// failing on the first.
export const componentTagsIn = (markdown: string): TagsInMarkdown => {
  const tags: { start: number; tag: ComponentTag }[] = []
  const errors: { start: number; end: number; message: string }[] = []
  const collect = visitTags({
    tag: (node, _ctx, source) => {
      const start = node.position?.start.offset ?? 0
      try {
        tags.push({ start, tag: parseComponentTag(source) })
      } catch (error) {
        if (!(error instanceof ComponentTagError)) throw error
        errors.push({
          start: start + error.offset,
          end: start + source.length,
          message: error.message,
        })
      }
    },
    misplaced: node => {
      errors.push({
        start: node.position?.start.offset ?? 0,
        end: node.position?.end.offset ?? 0,
        message: 'Components must stand on their own line',
      })
    },
  })
  markdownToHtml(markdown, { mdastPlugins: [collect], features: markdownFeatures })
  return { tags, errors }
}
