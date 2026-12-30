import rss from '@astrojs/rss'
import type { APIContext } from 'astro'
import { getCollection } from 'astro:content'
import { articlePath } from '../domain/Article'

export async function GET(context: APIContext) {
  const site = context.site ?? 'https://www.cottongeeks.com'
  const articles = await getCollection('articles', ({ data }) => !data.draft)

  return rss({
    title: 'Cottongeeks Blog',
    description: 'latest articles from cottongeeks',
    site,
    trailingSlash: false,
    items: articles.map(({ data }) => ({
      title: data.title,
      pubDate: data.date,
      link: articlePath(data),
      content: `${data.description} <a href="${new URL(articlePath(data), site).href}" style="text-decoration:none">→</a>`,
    })),
    customData: '<language>en-us</language>',
  })
}
