// A component tag as an author writes it in Markdown, in MDX syntax:
//
//   <Counter initial={5} />
//   <Chart title="Signups" data={[1, 2, 3]} />
//
// Attribute values are "double" or 'single' quoted strings (taken literally,
// as in JSX), {JSON} values, or absent, which means `true`.
export interface ComponentTag {
  readonly name: string
  readonly attributes: Readonly<Record<string, unknown>>
  // Where each piece sits in the source, so the type checker can point at it.
  readonly spans: TagSpans
}

// Start and end offsets into the source given to parseComponentTag.
export interface Span {
  readonly start: number
  readonly end: number
}

export interface TagSpans {
  readonly name: Span
  // Every attribute in source order.
  // `value` covers a quoted string with its quotes, or the JSON inside `{…}`,
  // and is absent for a bare attribute.
  readonly attributes: readonly {
    readonly name: string
    readonly key: Span
    readonly value: Span | undefined
  }[]
  // The closing `/>`.
  readonly close: Span
}

// `offset` is where in the source the parser stopped.
export class ComponentTagError extends Error {
  readonly offset: number
  constructor(message: string, offset: number) {
    super(message)
    this.offset = offset
  }
}

const componentName = /[A-Z][A-Za-z0-9]*/y
const attributeName = /[A-Za-z_][\w:-]*/y
const whitespace = /\s/

// Whether `source` looks like a component tag rather than ordinary HTML:
// component names start with a capital letter, as in MDX.
export const isComponentTag = (source: string) => /^\s*<\/?[A-Z]/.test(source)

// Parses one self-closing tag spanning all of `source`, surrounding whitespace
// aside. Throws a ComponentTagError that names the problem.
export function parseComponentTag(source: string): ComponentTag {
  const text = source.trim()
  // Spans count from the untrimmed source.
  const lead = source.length - source.trimStart().length
  const span = (start: number, end: number): Span => ({ start: lead + start, end: lead + end })
  let index = 0

  const fail = (message: string): never => {
    throw new ComponentTagError(`${message} in \`${text}\``, lead + index)
  }
  const skipWhitespace = () => {
    while (index < text.length && whitespace.test(text.charAt(index))) index++
  }
  const read = (pattern: RegExp) => {
    pattern.lastIndex = index
    const match = pattern.exec(text)
    if (match === null) return undefined
    index = pattern.lastIndex
    return match[0]
  }

  // A quoted string, or a {…} value whose braces balance outside JSON strings.
  const readValue = (attribute: string): { value: unknown; span: Span } => {
    const open = text.charAt(index)
    if (open === '"' || open === "'") {
      const close = text.indexOf(open, index + 1)
      if (close === -1) fail(`Unterminated string for \`${attribute}\``)
      const value = text.slice(index + 1, close)
      const quoted = span(index, close + 1)
      index = close + 1
      return { value, span: quoted }
    }
    if (open !== '{') return fail(`Expected a quoted string or {JSON} for \`${attribute}\``)
    const start = index
    let depth = 0
    let inString = false
    for (; index < text.length; index++) {
      const char = text.charAt(index)
      if (inString) {
        if (char === '\\') index++
        else if (char === '"') inString = false
      } else if (char === '"') inString = true
      else if (char === '{') depth++
      else if (char === '}' && --depth === 0) break
    }
    if (depth !== 0) fail(`Unbalanced braces for \`${attribute}\``)
    const expression = text.slice(start + 1, index)
    const inside = span(start + 1, index)
    index++
    try {
      return { value: JSON.parse(expression) as unknown, span: inside }
    } catch {
      return fail(`\`${attribute}={${expression}}\` must hold a JSON value`)
    }
  }

  if (text.startsWith('</')) fail('Unexpected closing tag')
  if (text.charAt(index) !== '<') fail('Expected `<`')
  index++
  const nameStart = index
  const name = read(componentName) ?? fail('Expected a capitalized component name')
  const nameSpan = span(nameStart, index)
  const attributes: Record<string, unknown> = {}
  const attributeSpans: TagSpans['attributes'][number][] = []

  for (;;) {
    const before = index
    skipWhitespace()
    if (text.startsWith('/>', index)) {
      index += 2
      break
    }
    if (text.charAt(index) === '>') {
      fail(`Components must be self-closing: write <${name} … />`)
    }
    if (index === before) fail('Expected whitespace before an attribute')
    const keyStart = index
    const attribute = read(attributeName) ?? fail('Expected an attribute name')
    const key = span(keyStart, index)
    let value: unknown = true
    let valueSpan: Span | undefined
    if (text.charAt(index) === '=') {
      index++
      ;({ value, span: valueSpan } = readValue(attribute))
    }
    attributeSpans.push({ name: attribute, key, value: valueSpan })
    if (Object.hasOwn(attributes, attribute)) fail(`Duplicate attribute \`${attribute}\``)
    attributes[attribute] = value
  }

  if (index !== text.length) {
    fail('Unexpected text after the tag (separate components with a blank line)')
  }
  return {
    name,
    attributes,
    spans: { name: nameSpan, attributes: attributeSpans, close: span(index - 2, index) },
  }
}
