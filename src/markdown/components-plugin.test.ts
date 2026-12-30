import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { markdownToHtml } from 'satteri'
import { describe, expect, it } from 'vitest'
import { placeholdersIn } from '../markdown-components/placeholder'
import { parseComponentTag } from './component-tag'
import { componentsPlugin } from './components-plugin'

const fileURL = pathToFileURL(`${process.cwd()}/src/content/articles/test.md`)

const compile = (markdown: string) =>
  markdownToHtml(markdown, { mdastPlugins: [componentsPlugin], fileURL }).html

describe('component tags in Markdown', () => {
  it('become placeholders with their props and line', () => {
    const html = compile(`Intro.

<Counter initial={5} />

<Counter
  initial={-3}
/>

<Chart title='say "<hi>" & bye' />
`)
    expect(placeholdersIn(html)).toEqual([
      { name: 'Counter', props: { initial: 5 }, at: 'src/content/articles/test.md:3' },
      { name: 'Counter', props: { initial: -3 }, at: 'src/content/articles/test.md:5' },
      // Props survive the trip through an HTML attribute.
      { name: 'Chart', props: { title: 'say "<hi>" & bye' }, at: 'src/content/articles/test.md:9' },
    ])
  })

  it('count lines from the file when Astro passes only the body', () => {
    // Astro strips the frontmatter and trims what is left before rendering.
    const file = `---\ntitle: 'T'\ndraft: true\n---\n\nIntro.\n\n<Counter />\n`
    const dir = mkdtempSync(join(tmpdir(), 'cg-'))
    const path = join(dir, 'article.md')
    writeFileSync(path, file)
    const body = file.slice(file.indexOf('Intro.')).trim()
    try {
      const { html } = markdownToHtml(body, {
        mdastPlugins: [componentsPlugin],
        fileURL: pathToFileURL(path),
      })
      expect(placeholdersIn(html).map(placeholder => placeholder.at)).toEqual([
        expect.stringMatching(/article\.md:8$/),
      ])
    } finally {
      rmSync(dir, { recursive: true })
    }
  })

  it('leaves lowercase HTML and links alone', () => {
    const html = compile('<div class="note">Hi</div>\n\nhttps://youtu.be/dQw4w9WgXcQ\n')
    expect(placeholdersIn(html)).toEqual([])
    expect(html).toContain('<div class="note">Hi</div>')
    expect(html).toContain('<a href="https://youtu.be/dQw4w9WgXcQ">')
  })

  it.each([
    ['A tag inside text <Counter /> here.', 'test.md:3: Components must stand on their own line'],
    ['## A heading <Counter />', 'test.md:3: Components must stand on their own line'],
    ['| <Counter /> | x |\n| - | - |', 'test.md:3: Components must stand on their own line'],
    ['*<Counter />*', 'test.md:3: Components must stand on their own line'],
    ['<Counter>', 'test.md:3: Components must be self-closing'],
  ])('fail the build for %s', (tag, message) => {
    expect(() => compile(`# Title\n\n${tag}\n`)).toThrow(message)
  })
})

describe('parseComponentTag', () => {
  it('reads quoted, JSON and bare attributes the way JSX does', () => {
    expect(
      parseComponentTag(
        `<Chart data={{ "label": "a}", "points": [1, 2] }} title='say "hi"' wide />`,
      ),
    ).toMatchObject({
      name: 'Chart',
      attributes: { data: { label: 'a}', points: [1, 2] }, title: 'say "hi"', wide: true },
    })
  })

  it.each([
    ['<Chart a="1" a="2" />', 'Duplicate attribute `a`'],
    ['<Chart n={five} />', '`n={five}` must hold a JSON value'],
    ['<Chart /> trailing', 'Unexpected text after the tag'],
  ])('rejects %s', (tag, message) => {
    expect(() => parseComponentTag(tag)).toThrow(message)
  })
})
