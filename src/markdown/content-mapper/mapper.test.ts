import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const repo = resolve(import.meta.dirname, '../../..')

// The scratch project's component map: the site's Counter, and Note, whose
// prop is required, so a missing prop can be checked. tsc only reads it.
const fixtureComponents = `import { Schema } from 'effect'
import { UiSchema } from 'effect/ui'
import { Html } from 'effect/ui/html'
import type { Components } from ${JSON.stringify(join(repo, 'src/markdown-components/components.ts'))}

const Note = Html.component({
  name: 'Note',
  props: Schema.Struct({ text: Schema.String }),
  model: Schema.Struct({}),
  message: UiSchema.TaggedEnum({ Clicked: {} }),
}).make({ init: () => ({}), update: { Clicked: $ => $.model }, view: h => h.p.children(h.props.text) })

export const components = {
  Counter: async () => (await import(${JSON.stringify(join(repo, 'src/components/Counter.ts'))})).Counter,
  Note: async () => Note,
} satisfies Components
`

// Runs tsc over `articles`, by file name, as the articles of a scratch project
// that registers the mapper as tsconfig.check.json does, and returns each
// error as `file(line,column): code`, in tsc's order. tsc reports no type
// errors while any file has a syntax error, so a call checks one kind or the
// other.
const check = (articles: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), 'cg-mapper-'))
  try {
    for (const [file, markdown] of Object.entries(articles))
      writeFileSync(join(dir, file), markdown)
    writeFileSync(join(dir, 'components.ts'), fixtureComponents)
    // So the map's `effect` imports resolve.
    symlinkSync(join(repo, 'node_modules'), join(dir, 'node_modules'))
    writeFileSync(
      join(dir, 'tsconfig.json'),
      JSON.stringify({
        extends: join(repo, 'tsconfig.json'),
        include: ['*.md'],
        contentMappers: [
          {
            package: join(repo, 'src/markdown/content-mapper'),
            extensions: ['.md'],
            options: {
              components: { module: './components.ts', export: 'components' },
              frontmatter: {
                module: join(repo, 'src/domain/Article.ts'),
                export: 'ArticleFrontmatter',
              },
            },
          },
        ],
      }),
    )
    const tsc = spawnSync(
      join(repo, 'node_modules/.bin/tsc'),
      ['--noEmit', '--runExternalCode', '--pretty', 'false', '-p', '.'],
      { cwd: dir, encoding: 'utf8' },
    )
    return [...tsc.stdout.matchAll(/^(\S+?\.md)\((\d+,\d+)\): error (\S+?):/gm)].map(
      ([, file, location, code]) => `${file}(${location}): ${code}`,
    )
  } finally {
    rmSync(dir, { recursive: true })
  }
}

// `file(line,column): code` for the error expected at `text` on that line.
const at = (file: string, markdown: string, line: number, text: string, code: string) =>
  `${file}(${line},${(markdown.split('\n')[line - 1] ?? '').indexOf(text) + 1}): ${code}`

// Frontmatter that decodes, seven lines long.
const frontmatter = `---
title: 'Fixture'
slug: 'fixture'
date: 2024-01-01
draft: false
description: 'A fixture.'
---
`

describe('the content mapper', () => {
  it('reports each wrong tag at its place in the Markdown', () => {
    const article = `${frontmatter}
<Counter initial="5" />

<Countr />

<Note />

<Note text={3} />

<Counter initial={2} client:load />

<Note text="A valid tag" />

<Counter
  initial={7}
/>
`
    expect(check({ 'tags.md': article })).toEqual([
      at('tags.md', article, 9, 'initial', 'TS2322'),
      at('tags.md', article, 11, 'Countr', 'TS2345'),
      // A missing prop is reported from the tag's name.
      at('tags.md', article, 13, 'Note', 'TS2741'),
      at('tags.md', article, 15, 'text', 'TS2322'),
      // A directive from the old islands is now an unknown prop.
      at('tags.md', article, 17, 'client:load', 'TS2353'),
    ])
  }, 30_000)

  it('reports each wrong frontmatter field on its line', () => {
    const wrongType = frontmatter.replace('draft: false', "draft: 'no'")
    const misspelled = frontmatter.replace('description:', 'descripton:')
    const missing = frontmatter.replace("slug: 'fixture'\n", '')
    expect(
      check({
        'wrong-type.md': wrongType,
        'misspelled.md': misspelled,
        'missing.md': missing,
      }).toSorted(),
    ).toEqual(
      [
        at('wrong-type.md', wrongType, 5, 'draft', 'TS2322'),
        // The Schema would ignore an unknown key, and with it the typo.
        at('misspelled.md', misspelled, 6, 'descripton', 'TS2561'),
        // A missing field is reported at the opening fence.
        at('missing.md', missing, 1, '---', 'TS2741'),
      ].toSorted(),
    )
  }, 30_000)

  it('reports a tag or frontmatter the build would reject as a syntax error', () => {
    const tags = `${frontmatter}\nText with <Counter /> inline.\n\n<Counter initial={2}>\n`
    const yaml = frontmatter.replace("title: 'Fixture'", "title: 'Fixture")
    expect(check({ 'tags.md': tags, 'yaml.md': yaml })).toEqual([
      at('tags.md', tags, 9, '<Counter', 'markdown1'),
      at('tags.md', tags, 11, '>', 'markdown1'),
      // YAML reports a missing closing quote where the line ends.
      'yaml.md(2,16): markdown2',
    ])
  }, 30_000)
})
