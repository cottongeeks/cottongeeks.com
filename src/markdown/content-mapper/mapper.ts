// A TypeScript content mapper for this site's Markdown, run by `tsc
// --runExternalCode` and by the TypeScript 7 editor extension. TypeScript sends
// it each Markdown file tsconfig.check.json registers, and it answers with
// TypeScript that calls a typed `frontmatter` function with the file's
// frontmatter and a typed `tag` function once per component tag:
//
//   slug: 'demo'                              frontmatter({ slug: "demo", … })
//   <Counter initial={5} />                   tag("Counter", { initial: 5 })
//
// `frontmatter` takes the encoded type of the Schema the collection decodes
// frontmatter with, and `tag` has the type CheckTag<typeof articleComponents>,
// from the map the page renders the file with. Span mappings tie each part of
// a call to its part of the Markdown, so a type error shows where it is in the
// Markdown file.
// Node runs this file with type stripping; its local imports name `.ts` files.
//
// Protocol: https://www.typescriptlang.org/docs/handbook/content-mappers/implementation.html
import { Option, Schema } from 'effect'
import { dirname, relative, resolve } from 'node:path'
import { isMap, isNode, isScalar, parseDocument } from 'yaml'
import type { Span } from '../component-tag.ts'
import { componentTagsIn } from '../components-plugin.ts'
import { frontmatterBlock, frontmatterYaml } from '../frontmatter.ts'

// An export of a module, named by the module's path relative to
// tsconfig.check.json and the export's name.
const Export = Schema.Struct({ module: Schema.String, export: Schema.String })

// This mapper's options in tsconfig.check.json: the component map the files'
// page renders them with, and the Schema their frontmatter decodes with.
const Options = Schema.Struct({ components: Export, frontmatter: Export })

// What TypeScript sends with each request this mapper handles.
const InitializeParams = Schema.Struct({ positionEncodings: Schema.Array(Schema.String) })
const OpenProjectParams = Schema.Struct({
  configFileName: Schema.String,
  projectHandle: Schema.String,
  options: Schema.optional(Schema.Unknown),
})
const TransformParams = Schema.Struct({
  fileName: Schema.String,
  content: Schema.String,
  projectHandle: Schema.String,
})
const CloseProjectParams = Schema.Struct({ projectHandle: Schema.String })
const Request = Schema.Struct({
  id: Schema.Union([Schema.String, Schema.Number]),
  method: Schema.String,
  params: Schema.optional(Schema.Unknown),
})

// An open project's options, with each module as an absolute path.
interface Project {
  readonly components: typeof Export.Type
  readonly frontmatter: typeof Export.Type
}

const projects = new Map<string, Project>()

// Where CheckTag is declared.
const checkTagModule = resolve(import.meta.dirname, '../../markdown-components/components.ts')

// A relative module specifier from the Markdown file's directory.
const specifier = (from: string, to: string) => {
  const path = relative(dirname(from), to).replace(/\.ts$/, '')
  return path.startsWith('.') ? path : `./${path}`
}

// [virtualStart, virtualLength, originalStart, originalLength, kind]: kind 0
// maps text that reads the same in both files character by character, 1 maps a
// span as a whole.
type SpanMapSegment = [number, number, number, number, 0 | 1]

const identifier = /^[A-Za-z_$][\w$]*$/

// A frontmatter value as a TypeScript expression of the same type. YAML gives
// JSON values, and a Date for an unquoted date such as `2025-06-24`.
const expression = (value: unknown): string => {
  if (value instanceof Date) return `new Date(${JSON.stringify(value.toISOString())})`
  if (Array.isArray(value)) return `[${value.map(expression).join(', ')}]`
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value).map(
      ([key, item]) => `${JSON.stringify(key)}: ${expression(item)}`,
    )
    return `{ ${entries.join(', ')} }`
  }
  return JSON.stringify(value) ?? 'undefined'
}

// The virtual TypeScript for one Markdown file.
const transform = (fileName: string, markdown: string, project: Project) => {
  const { tags, errors } = componentTagsIn(markdown)
  const mappings: SpanMapSegment[] = []
  const { components, frontmatter } = project
  let text = [
    `import type { CheckTag } from ${JSON.stringify(specifier(fileName, checkTagModule))}`,
    `import type { ${components.export} as components } from ${JSON.stringify(specifier(fileName, components.module))}`,
    `import type { ${frontmatter.export} as frontmatterSchema } from ${JSON.stringify(specifier(fileName, frontmatter.module))}`,
    'declare const tag: CheckTag<typeof components>',
    'declare const frontmatter: (data: typeof frontmatterSchema.Encoded) => void',
    '',
  ].join('\n')
  // Appends `code`, mapped to `original` in the Markdown when given.
  const write = (code: string, original?: Span) => {
    if (original !== undefined) {
      const same = markdown.slice(original.start, original.end) === code
      mappings.push([
        text.length,
        code.length,
        original.start,
        original.end - original.start,
        same ? 0 : 1,
      ])
    }
    text += code
  }

  // The frontmatter as one call, `frontmatter({ title: "Demo", … })`, typed by
  // the Schema's encoded type: the data Astro hands the Schema to decode. Each
  // key and value maps to its YAML and the braces to the fences, so a wrong or
  // unknown field is reported on its line and a missing one at the opening
  // `---`. YAML is parsed as Astro parses it. A file without frontmatter is
  // checked as `{}`, as Astro reads it.
  const yamlErrors: { start: number; end: number; message: string }[] = []
  const block = frontmatterBlock.exec(markdown)
  const yamlStart = block === null ? 0 : block.index + block[0].length - 3 - (block[1] ?? '').length
  const document =
    block === null
      ? undefined
      : parseDocument(block[1] ?? '', { ...frontmatterYaml, prettyErrors: false })
  for (const error of document?.errors ?? []) {
    yamlErrors.push({
      start: yamlStart + error.pos[0],
      end: yamlStart + error.pos[1],
      message: error.message,
    })
  }
  if (document === undefined || document.errors.length === 0) {
    const inYaml = ([from, to]: readonly [number, number, number]): Span => ({
      start: yamlStart + from,
      end: yamlStart + to,
    })
    const fence = (start: number): Span => ({ start, end: Math.min(start + 3, markdown.length) })
    write('frontmatter(')
    write('{', fence(block === null ? 0 : yamlStart - 3))
    if (document !== undefined && isMap(document.contents)) {
      for (const { key, value } of document.contents.items) {
        if (!isScalar(key) || key.range == null) continue
        const name = String(key.value)
        const keySpan = inYaml(key.range)
        write(' ')
        write(identifier.test(name) ? name : JSON.stringify(name), keySpan)
        write(': ')
        // `key:` with nothing after it is null, reported at the key.
        if (isNode(value) && value.range != null) {
          write(expression(value.toJS(document)), inYaml(value.range))
        } else {
          write('null', keySpan)
        }
        write(',')
      }
    }
    write(' ')
    write('}', fence(block === null ? 0 : yamlStart + (block[1] ?? '').length))
    write(')\n')
  }

  for (const { start, tag } of tags) {
    const at = ({ start: from, end }: Span): Span => ({ start: start + from, end: start + end })
    write('tag(')
    write(JSON.stringify(tag.name), at(tag.spans.name))
    // The braces map to the name and the closing `/>`, so an error about the
    // props as a whole, such as a missing one, covers the tag.
    write(', ')
    write('{', at(tag.spans.name))
    for (const attribute of tag.spans.attributes) {
      write(' ')
      write(
        identifier.test(attribute.name) ? attribute.name : JSON.stringify(attribute.name),
        at(attribute.key),
      )
      write(': ')
      if (attribute.value === undefined) {
        // A bare attribute is `true`.
        write('true', at(attribute.key))
      } else {
        const value = at(attribute.value)
        const source = markdown.slice(value.start, value.end)
        // A {JSON} value is already a TypeScript expression. A quoted string
        // is taken literally, as in JSX, so it reads the same in TypeScript
        // only without backslashes or line breaks.
        const json = markdown.charAt(value.start - 1) === '{'
        const literal = Object.hasOwn(tag.attributes, attribute.name)
          ? tag.attributes[attribute.name]
          : true
        write(json || !/[\\\r\n]/.test(source) ? source : JSON.stringify(literal), value)
      }
      write(',')
    }
    write(' ')
    write('}', at(tag.spans.close))
    write(')\n')
  }

  return {
    text: `${text}export {}\n`,
    extension: '.ts',
    mappings,
    // Code 1 is a component tag's syntax, 2 the frontmatter's YAML.
    diagnostics: [
      ...errors.map(error => ({ ...error, code: 1 })),
      ...yamlErrors.map(error => ({ ...error, code: 2 })),
    ].map(({ message, start, end, code }) => ({
      messageText: message,
      start,
      length: Math.max(1, end - start),
      code,
    })),
  }
}

// Answers one request, or throws for a malformed one.
const handle = (method: string, params: unknown): unknown => {
  switch (method) {
    case 'initialize': {
      const { positionEncodings } = Schema.decodeUnknownSync(InitializeParams)(params)
      // JavaScript strings, and Sätteri's offsets, count UTF-16 code units.
      if (!positionEncodings.includes('utf-16')) throw new Error('The host must accept utf-16')
      return { positionEncoding: 'utf-16', diagnosticSource: 'markdown' }
    }
    case 'openProject': {
      const { configFileName, projectHandle, options } =
        Schema.decodeUnknownSync(OpenProjectParams)(params)
      const decoded = Schema.decodeUnknownOption(Options)(options)
      if (Option.isNone(decoded)) {
        return {
          optionDiagnostics: [
            {
              path: [],
              messageText:
                'Set "options": { "components": { "module": "<path to the components map>", "export": "<its export name>" }, "frontmatter": { "module": "<path to the frontmatter Schema>", "export": "<its export name>" } }',
              code: 1,
            },
          ],
        }
      }
      const absolute = ({ module, export: name }: typeof Export.Type) => ({
        module: resolve(dirname(configFileName), module),
        export: name,
      })
      projects.set(projectHandle, {
        components: absolute(decoded.value.components),
        frontmatter: absolute(decoded.value.frontmatter),
      })
      return {}
    }
    case 'transform': {
      const { fileName, content, projectHandle } = Schema.decodeUnknownSync(TransformParams)(params)
      const project = projects.get(projectHandle)
      if (project === undefined) throw new Error(`Project ${projectHandle} is not open`)
      return transform(fileName, content, project)
    }
    case 'closeProject': {
      projects.delete(Schema.decodeUnknownSync(CloseProjectParams)(params).projectHandle)
      return null
    }
    default:
      throw new Error(`Unknown method ${method}`)
  }
}

const send = (message: unknown) => {
  const payload = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...(message as object) }))
  process.stdout.write(`Content-Length: ${payload.length}\r\n\r\n`)
  process.stdout.write(payload)
}

// Messages arrive as LSP-style frames: a Content-Length header, a blank line,
// then that many bytes of JSON.
let buffer = Buffer.alloc(0)
process.stdin.on('data', (chunk: Buffer) => {
  buffer = Buffer.concat([buffer, chunk])
  for (;;) {
    const headerEnd = buffer.indexOf('\r\n\r\n')
    if (headerEnd === -1) return
    const length = Number(
      /Content-Length:\s*(\d+)/i.exec(buffer.subarray(0, headerEnd).toString())?.[1],
    )
    const start = headerEnd + 4
    if (!Number.isInteger(length) || buffer.length < start + length) return
    const payload = buffer.subarray(start, start + length).toString()
    buffer = buffer.subarray(start + length)
    let id: string | number | null = null
    try {
      const request = Schema.decodeUnknownSync(Request)(JSON.parse(payload))
      id = request.id
      send({ id, result: handle(request.method, request.params) })
    } catch (error) {
      send({
        id,
        error: { code: -32603, message: error instanceof Error ? error.message : String(error) },
      })
    }
  }
})
