import { Array, Option } from 'effect'
import { defineMdastPlugin } from 'satteri'
import { sourceOf } from './components-plugin'

// One kind of embed, such as a YouTube video: the HTML it writes for a URL it
// recognizes, or none for any other URL.
export interface Embed {
  readonly name: string
  readonly html: (url: URL) => Option.Option<string>
}

// An embed from `match`, which reads what the embed needs from a URL it
// recognizes, such as a video id, and `render`, which writes the HTML for it.
// `A` ties the two together, so `render` gets exactly what `match` read.
export const defineEmbed = <A>(embed: {
  readonly name: string
  readonly match: (url: URL) => Option.Option<A>
  readonly render: (data: A) => string
}): Embed => ({
  name: embed.name,
  html: url => Option.map(embed.match(url), embed.render),
})

export const escapeHtml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

const hasWhitespace = (text: string) => {
  for (const char of text) if (char.trim() === '') return true
  return false
}

// The URL a paragraph's source holds when the source is nothing else: a bare
// `https://…`, as GFM autolinks it, or one in `<angle brackets>`.
const standaloneUrl = (source: string): Option.Option<URL> => {
  const text = source.trim()
  const url = text.startsWith('<') && text.endsWith('>') ? text.slice(1, -1) : text
  if (url === '' || hasWhitespace(url)) return Option.none()
  return Option.fromNullishOr(URL.parse(url)).pipe(
    Option.filter(parsed => parsed.protocol === 'https:' || parsed.protocol === 'http:'),
  )
}

// Replaces a paragraph that is only a URL, with a blank line before and after
// it, with the HTML of the first of `embeds` that recognizes the URL. Any
// other URL, a URL inside text or a list, and a link with its own text such
// as `[the talk](https://youtu.be/…)` stay links.
export const embedsPlugin = (embeds: readonly Embed[]) =>
  defineMdastPlugin({
    name: 'cottongeeks-embeds',
    options: { position: true },
    paragraph(node, ctx) {
      if (ctx.parent(node)?.type !== 'root') return
      const html = standaloneUrl(sourceOf(ctx, node)).pipe(
        Option.flatMap(url => Array.findFirst(embeds, embed => embed.html(url))),
      )
      if (Option.isSome(html)) ctx.replaceNode(node, { type: 'html', value: html.value })
    },
  })
