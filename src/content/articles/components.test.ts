import { readdirSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { Effect } from 'effect'
import { markdownToHtml } from 'satteri'
import { it } from 'vitest'
import { componentsPlugin } from '../../markdown/components-plugin'
import { loadComponent } from '../../markdown-components/components'
import { placeholdersIn } from '../../markdown-components/placeholder'
import { articleComponents } from './components'

// `npm run typecheck` checks each tag's name and prop types against
// `articleComponents`. This runs what the browser runs before it mounts a
// component, decoding each tag's props with its component's Schema, on every
// article up front, so what a type can't express, such as a refinement of a
// prop, also fails CI with the tag's file:line.
const articles = readdirSync(import.meta.dirname).filter(file => file.endsWith('.md'))

it.each(articles)('%s places only known components with valid props', async file => {
  const path = `${import.meta.dirname}/${file}`
  const { html } = markdownToHtml(readFileSync(path, 'utf8'), {
    mdastPlugins: [componentsPlugin],
    fileURL: pathToFileURL(path),
  })
  await Effect.runPromise(
    Effect.forEach(placeholdersIn(html), placeholder =>
      loadComponent(placeholder, articleComponents),
    ),
  )
})
