import type { DocumentOptions, ParseOptions, SchemaOptions } from 'yaml'

// Frontmatter read the way Astro reads it, for the code that reads articles
// without Astro: the admin and the content mapper.

// Astro's YAML frontmatter: a `---` fence at the top of the file, after an
// optional BOM or blank lines, up to the next `---`. Group 1 is the YAML.
export const frontmatterBlock = /(?:^\uFEFF?|^\s*\n)---([\s\S]*?\n)---/

// The options Astro parses frontmatter YAML with, so an unquoted date is a
// UTC `Date` here as in the content collection.
export const frontmatterYaml: ParseOptions & DocumentOptions & SchemaOptions = {
  customTags: ['timestamp'],
  merge: true,
  schema: 'core',
}
