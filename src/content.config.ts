import { defineCollection } from 'astro:content'
import { glob } from 'astro/loaders'
import { z } from 'astro/zod'
import { Schema } from 'effect'
import { existsSync } from 'node:fs'
import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ArticleFrontmatter } from './domain/Article'

// Astro validates collections with Zod. This adapter runs an Effect Schema
// instead, so the article model has a single definition that the admin
// shares. Each issue keeps its path, so the error lists every field that is
// wrong, such as `draft: Expected boolean`.
const fromEffectSchema = <S extends Schema.Decoder<unknown>>(schema: S) => {
  const { validate } = Schema.toStandardSchemaV1(schema)['~standard']
  return z.unknown().transform(async (input, ctx): Promise<S['Type']> => {
    const result = await validate(input)
    if (result.issues === undefined) return result.value
    for (const issue of result.issues) {
      ctx.addIssue({
        code: 'custom',
        message: issue.message,
        path: (issue.path ?? []).map(segment => {
          const key = typeof segment === 'object' ? segment.key : segment
          return typeof key === 'symbol' ? String(key) : key
        }),
      })
    }
    return z.NEVER
  })
}

// The article file that declares each slug, and each file's slug. The glob
// loader keys entries by slug, so an article reusing another's slug would
// silently replace it; Astro's own duplicate check misses two files loaded in
// the same sync, as on every cold build. A synchronous check here fails the
// content sync instead, and with it `astro build`, `astro dev`, and the lint
// and typecheck scripts, which start with `astro sync`.
const fileBySlug = new Map<string, string>()
const slugByFile = new Map<string, string>()

const uniqueSlug = ({
  entry,
  base,
  data,
}: {
  entry: string
  base: URL
  data: Record<string, unknown>
}) => {
  // The schema reports a missing slug; until then the path keeps the id unique.
  if (typeof data.slug !== 'string') return entry
  const file = fileURLToPath(new URL(entry, base))
  const other = fileBySlug.get(data.slug)
  // In `astro dev`, the other file may since have taken another slug or gone.
  if (
    other !== undefined &&
    other !== file &&
    slugByFile.get(other) === data.slug &&
    existsSync(other)
  ) {
    throw new Error(
      `Slug "${data.slug}" is used by both ${relative(process.cwd(), other)} and ${relative(process.cwd(), file)}. Each article needs its own slug.`,
    )
  }
  fileBySlug.set(data.slug, file)
  slugByFile.set(file, data.slug)
  return data.slug
}

const articles = defineCollection({
  loader: glob({ pattern: '*.md', base: 'src/content/articles', generateId: uniqueSlug }),
  schema: fromEffectSchema(ArticleFrontmatter),
})

export const collections = { articles }
