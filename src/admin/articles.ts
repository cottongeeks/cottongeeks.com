import { Effect, Schema } from 'effect'
import { parse } from 'yaml'
import { ArticleFrontmatter } from '../domain/Article'
import { frontmatterBlock, frontmatterYaml } from '../markdown/frontmatter'

// Every article's Markdown source, which Vite bundles into the server at build.
// The admin reads articles from here rather than from Astro's content
// collection, so it runs without Astro.
const sources = import.meta.glob<string>('../content/articles/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})

// Every article's frontmatter, drafts included, newest first.
export const listArticles = Effect.forEach(Object.values(sources), source =>
  Effect.try(
    () => parse(frontmatterBlock.exec(source)?.[1] ?? '', frontmatterYaml) as unknown,
  ).pipe(Effect.flatMap(Schema.decodeUnknownEffect(ArticleFrontmatter))),
).pipe(Effect.map(articles => articles.toSorted((a, b) => b.date.getTime() - a.date.getTime())))
