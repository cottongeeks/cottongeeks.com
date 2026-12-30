import { DateTime, Schema } from 'effect'

// Frontmatter of one article. The content collection, the article pages, the
// RSS feed and the admin all read articles through this schema.
export const ArticleFrontmatter = Schema.Struct({
  title: Schema.String,
  // The URL segment after the date, such as `fun-with-uv-and-pep-723`.
  slug: Schema.String.check(Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)),
  // YAML reads an unquoted `2025-06-24` as a Date and a quoted one as a string.
  date: Schema.Union([Schema.Date, Schema.DateFromString]),
  draft: Schema.Boolean,
  description: Schema.String,
})

export type ArticleFrontmatter = typeof ArticleFrontmatter.Type

// The UTC calendar day keeps URLs and labels the same on every machine.
const utc = (date: Date) => DateTime.fromDateUnsafe(date)

// `/articles/2025-06-24-fun-with-uv-and-pep-723`.
export const articlePath = ({ date, slug }: Pick<ArticleFrontmatter, 'date' | 'slug'>) =>
  `/articles/${DateTime.formatIsoDate(utc(date))}-${slug}`

// `June 24, 2025`.
export const formatArticleDate = (date: Date) =>
  DateTime.format(utc(date), { locale: 'en-US', dateStyle: 'long' })
