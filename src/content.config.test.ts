import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'

const repo = resolve(import.meta.dirname, '..')

// An article whose frontmatter decodes, with the given slug.
const article = (slug: string) => `---
title: 'Fixture'
slug: '${slug}'
date: 2024-01-01
draft: false
description: 'A fixture.'
---

Body.
`

// Syncs a scratch project with this site's collections and two articles that
// share a slug. The project is new, so its content cache is cold, as on CI,
// where Astro's own duplicate check misses two new files with one slug.
it('fails the content sync when two articles share a slug', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cg-slugs-'))
  try {
    mkdirSync(join(dir, 'src/content/articles'), { recursive: true })
    symlinkSync(join(repo, 'node_modules'), join(dir, 'node_modules'))
    // Its own cache directory, so the sync can't touch the repository's.
    writeFileSync(join(dir, 'astro.config.mjs'), "export default { cacheDir: './.cache' }\n")
    writeFileSync(
      join(dir, 'src/content.config.ts'),
      `export { collections } from ${JSON.stringify(join(repo, 'src/content.config.ts'))}\n`,
    )
    writeFileSync(join(dir, 'src/content/articles/first.md'), article('same'))
    writeFileSync(join(dir, 'src/content/articles/second.md'), article('same'))
    const sync = spawnSync(join(repo, 'node_modules/.bin/astro'), ['sync', '--root', dir], {
      encoding: 'utf8',
    })
    expect(sync.status).not.toBe(0)
    expect(sync.stdout + sync.stderr).toMatch(
      /Slug "same" is used by both \S+(first|second)\.md and \S+(first|second)\.md/,
    )
  } finally {
    rmSync(dir, { recursive: true })
  }
}, 30_000)
