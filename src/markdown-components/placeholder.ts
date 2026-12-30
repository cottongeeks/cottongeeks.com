// One component tag from an article, as the Markdown build records it: the
// name, the props as the tag wrote them, and `at`, the tag's `file:line` for
// error messages. The build doesn't know which components exist; the browser
// looks the name up in the page's `Components` map.
export interface Placeholder {
  readonly name: string
  readonly props: Readonly<Record<string, unknown>>
  readonly at: string
}

const escapeAttribute = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

const unescapeAttribute = (value: string) =>
  value.replaceAll('&lt;', '<').replaceAll('&quot;', '"').replaceAll('&amp;', '&')

// The empty element a tag becomes in the page's HTML. The browser mounts the
// component inside it, so nothing around it changes.
export const placeholderHtml = ({ name, props, at }: Placeholder) =>
  `<cg-component data-name="${escapeAttribute(name)}" data-props="${escapeAttribute(JSON.stringify(props))}" data-at="${escapeAttribute(at)}"></cg-component>`

// Matches what `placeholderHtml` writes; the groups are its three attributes.
const placeholderPattern =
  /<cg-component data-name="([^"]*)" data-props="([^"]*)" data-at="([^"]*)"><\/cg-component>/g

// Every placeholder in rendered Markdown, in document order.
export const placeholdersIn = (html: string): Placeholder[] =>
  [...html.matchAll(placeholderPattern)].map(([, name = '', props = '{}', at = '']) => ({
    name: unescapeAttribute(name),
    props: JSON.parse(unescapeAttribute(props)) as Placeholder['props'],
    at: unescapeAttribute(at),
  }))
