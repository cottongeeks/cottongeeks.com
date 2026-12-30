import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Config, Effect, Schema } from 'effect'
import { parse } from 'yaml'
import { ArticleFrontmatter } from '../domain/Article.ts'
import { frontmatterBlock, frontmatterYaml } from '../markdown/frontmatter.ts'

// The directory the admin reads articles' Markdown from: ARTICLES_DIR, or the
// repository's articles when it runs from the repository root. It reads the
// files rather than Astro's content collection, so it runs without Astro.
const articlesDir = Config.String('ARTICLES_DIR').pipe(Config.withDefault('src/content/articles'))

// Every article's frontmatter, drafts included, newest first, read on each call
// so the list shows the files as they are now.
export const listArticles = Effect.gen(function* () {
  const dir = yield* articlesDir
  const files = (yield* Effect.promise(() => readdir(dir))).filter(file => file.endsWith('.md'))
  const articles = yield* Effect.forEach(files, file =>
    Effect.promise(() => readFile(join(dir, file), 'utf8')).pipe(
      Effect.flatMap(source =>
        Effect.try(
          () => parse(frontmatterBlock.exec(source)?.[1] ?? '', frontmatterYaml) as unknown,
        ),
      ),
      Effect.flatMap(Schema.decodeUnknownEffect(ArticleFrontmatter)),
    ),
  )
  return articles.toSorted((a, b) => b.date.getTime() - a.date.getTime())
})
