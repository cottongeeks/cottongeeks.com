# AGENTS.md

## Project Overview

This is **cottongeeks.com**, the website and blog of the Cottongeeks LLC consultancy. Astro builds every page to static HTML for S3 behind CloudFront, `/admin` is a separate Effect server meant for a Lambda Web Function, articles are Markdown with MDX-style component tags that mount Effect UI components in the browser, and the homepage background is Conway's Game of Life.

## Development Commands

```bash
npm run dev            # Development server
npm run build          # Static build into dist/, every page as an HTML file
npm run preview        # Serve dist/ locally
npm run admin          # Run the admin server (HOST/PORT, default localhost:4322)
npm run lint           # astro sync + oxlint (type-aware, via tsgolint)
npm run typecheck      # astro sync + tsc (TypeScript 7), with articles' frontmatter and component tags checked
npm test               # vitest
npm run fmt            # oxfmt
npm run fmt:check
npm run deploy:scratch # Deploy to the scratch Lambda Web Function (still targets the old server build; see Deployment)
```

## Architecture

### Tech Stack

- **Astro 7** - `output: 'static'`, used only at build for the content layer and HTML; Vite 8 (Rolldown)
- **Effect 4** - Schemas (frontmatter, component props), services and layers, and the HTTP router and Node server (`@effect/platform-node`) the admin runs on
- **Effect UI** (`effect/ui`) - Interactive components, mounted in the browser only and tested on their own with `HtmlScene`
- **Sätteri** (`@astrojs/markdown-satteri`) - Astro's Rust Markdown pipeline, with this site's plugins in `src/markdown/`
- **KaTeX** - Math, rendered at build time
- **Tailwind CSS 4** and **WebTUI** - Styling
- **Oxlint**, **Oxfmt**, **TypeScript 7** (with a content mapper for Markdown), **Vitest** - Toolchain

### Key Directories

- `src/pages/` - Astro pages and routes (index, articles, rss, 404)
- `src/content/articles/` - Articles in Markdown, and `components.ts`, the components they can place; schema in `src/domain/Article.ts`, adapted in `content.config.ts`
- `src/markdown/` - Markdown plugins: component tags, embeds (`embeds/` holds one module per kind), math, heading anchors; `content-mapper/` type-checks component tags for `tsc`
- `src/components/` - Components, one module each with its props Schema and a test beside it, and `MountComponents.astro`, the script that mounts them
- `src/markdown-components/` - The component interface (`components.ts`), the `<cg-component>` placeholder a tag becomes (`placeholder.ts`), and the browser-side element that mounts it (`mount.ts`)
- `src/admin/` - The admin server (Effect, no Astro): `main.ts` serves the routes in `server.ts`; session tokens; the article list it reads from the Markdown files
- `deploy/` and `scripts/` - Lambda packaging and local scripts

### Content System

- **Article frontmatter**: `{ title, slug, date, draft, description }`, checked by an Effect Schema
- **Slugs are unique**: the glob loader keys articles by slug, and `src/content.config.ts` fails the content sync (build, dev, lint, typecheck) when two articles share one, since Astro's own check misses it on a cold cache
- **URL pattern**: `/articles/YYYY-MM-DD-slug`; drafts are left out of listings and RSS but open by URL
- **RSS feed**: `/rss.xml`

### Embeds in Markdown

A YouTube or X URL alone in its paragraph, with a blank line before and after it, becomes that site's embed code at build time (X posts in the dark theme):

```md
https://www.youtube.com/watch?v=AE4wxt70aUM

https://x.com/vikhyatk/status/1915356257164419168
```

- `embedsPlugin` in `src/markdown/embeds-plugin.ts` replaces such a paragraph with the HTML of the first embed that recognizes the URL. Any other URL, a URL inside text or a list, and a link with its own text, such as `[the talk](https://youtu.be/…)`, stay links.
- Each kind is a `defineEmbed({ name, match, render })` module in `src/markdown/embeds/`: `match` reads what it needs from the parsed `URL` (an `Option`), and `render` writes the HTML. To add a kind, write one and add it to the list in `src/markdown/processor.ts`.
- Embeds are HTML only: no component, no site JavaScript and no request at render time. X's `widgets.js` comes with each post's embed code, so only pages with a post load it.

### Components in Markdown

Articles place components with MDX syntax, but without imports or JSX expressions:

```md
<Counter initial={5} />
```

- A tag must be self-closing and stand alone in its block; it may span lines.
- Attribute values are quoted strings, `{JSON}` values, or absent (meaning `true`).
- The build turns each tag into an empty `<cg-component data-name data-props data-at>` element in the page's HTML. In the browser, that element loads its component, decodes the props with the component's Schema and mounts it inside itself, so nothing around it changes. Components are never rendered on the server and never hydrated, so the cached HTML holds only the empty element.
- Which components exist is up to the page: like MDX's `components` prop, `MountComponents.astro` passes `articleComponents` from `src/content/articles/components.ts` to `mountComponents` in the browser.
- `npm run typecheck` checks every tag against that map at compile time. `tsconfig.check.json` registers a TypeScript 7.1 content mapper (`src/markdown/content-mapper/`) for `src/content/articles/*.md`, which turns each tag into a call TypeScript checks against `CheckTag<typeof articleComponents>`, so an unknown name or a wrong, missing or unknown prop is a type error at the tag's line and column in the Markdown. It checks the frontmatter the same way, against the encoded type of `ArticleFrontmatter`, which also catches a misspelled or unknown key that the Schema would ignore. Content mappers need `tsc --runExternalCode`, and oxlint's type-aware rules can't pass that flag, so `tsconfig.json` leaves the mapper out.
- The build checks tag syntax and fails with `file:line`. The browser decodes each tag's props with its component's Schema before it mounts the component, and `npm test` runs that decode on every article, which also catches what a type can't express.

To add a component, write one module in `src/components/` that exports an Effect UI component with its props Schema, test it with `HtmlScene` (see `Counter.test.ts`), and add an `async` line for it to `src/content/articles/components.ts`. A page that renders other Markdown can pass its own map, with its own content mapper entry in `tsconfig.check.json` naming that map and the collection's frontmatter Schema.

### Rendering and Caching

- `astro build` writes every page to `dist/`, `build.format: 'file'` style: `/articles/foo` is `dist/articles/foo.html`. Drafts are built too, so they open by URL, but are left out of listings and RSS. Nothing from Astro runs after the build, so caching is CloudFront's job: HTML and RSS until the next deploy purges them, and the hashed files in `dist/_astro/` for good.
- An article that places a component loads the `<cg-component>` element and the page's component map; each component's code loads only when its element appears. `[slug].astro` renders `MountComponents.astro`, which holds that script, only for such articles, so an article without components loads none of it.

### Admin

- The admin is a stub: `GET /admin` lists every article, drafts included, as HTML; any other path is a 404. It is a plain Node program on Effect's `HttpRouter` and `NodeHttpServer`, with no Astro and no bundler: Node runs `src/admin/main.ts` with type stripping, so the admin's local imports name `.ts` files. It reads the articles' Markdown from `ARTICLES_DIR` (default `src/content/articles`) on each request. Every response is `private, no-store`.
- It needs a `cg_admin_session` cookie: an HS256 JWT signed with `ADMIN_SESSION_SECRET` whose `sub` is listed in `ADMIN_EMAILS`, the shape apps.debugjois.dev issues. Without one it answers 401. Until a sign-in flow exists, mint one with `ADMIN_SESSION_SECRET=… node scripts/admin-session.ts you@example.com`.

### Deployment

- The target: `dist/` goes to S3, and one CloudFront distribution serves it, sending `/admin*` (cookies forwarded, no caching) to the admin running as a Lambda Web Function. Further Effect apps would get their own path prefix, such as `/apps/<name>/`, and their own behavior.
- Today `build-deploy.yml` builds and syncs `dist/` to the `cottongeeks-site` bucket on every push to `main`, which publishes the static site; nothing deploys the admin yet. `scripts/deploy-scratch.sh` and `deploy/lambda-entry.js` still package the old Astro server (`dist/server`), which the static build no longer writes, so they no longer work.

## Development Notes

### Version Control

When developing locally, this repo uses Jujutsu (jj) as the version control system, on top of a colocated Git repo. If you are in a worktree, the colocated Git repo will be found in the default location indicated in .jj/repo

Always attempt to use jj first, falling back to Git only if there are no traces of jj.

### Code comments

Whenever writing code, add terse comments around data structures to indicate what they are for. Whenever a piece of code has complicated or intricate logic, comment clearly to explain the behavior.

### Code changes

After every code change, make sure you format, lint and build the code.

### AWS

Use the aws CLI tool to check the resources in AWS and monitor logs. Ensure you are logged and if not prompt the user to login separately and return.

For logs, prefer `aws logs start-query` instead of `aws logs filter` because the former sometimes handles things like UUIDs better.

### Github Actions Convention

Keep workflow YAML files declarative. Do not inline multiline or complex bash in `run:` blocks — extract any non-trivial shell logic into a script under .github/scripts/ and call it from the workflow step.

Merging to `main` deploys the site. Non-major dependency upgrade PRs merge automatically once CI passes, as described in [Dependency upgrades](README.md#dependency-upgrades).

### Adding Articles

1. Create a Markdown file in `src/content/articles/`
2. Include required frontmatter: `title`, `slug`, `date`, `draft`, `description`
3. Use `draft: true` for unpublished articles
4. Published articles appear in `/articles` and the RSS feed

### Style Development

- We are trying to emulate the look of a Terminal based application, using WebTUI
- Use context7 mcp to read Tailwind CSS 4 and WebTUI docs
- User webtui gitmcp server to read the code for the webtui website in the web/ subfolder
- NEVER use tailwind for padding and margin of text elements. Only use them for divs
- Use ch and lh for specifying padding and margin for text elements, and populate them in the articles.css file.

## Upgrading Astro

When upgrading Astro to a new version:

1. Read the official Astro blog post for the target version (usually included in the prompt) to understand new features, breaking changes, and migration steps.
2. Run the standard Astro upgrade command:

   ```bash
   npx @astrojs/upgrade
   ```

3. After the Astro upgrade, run `npx npm-package-update -u` to upgrade the rest of the dependencies as well.
4. Run `npm run build` to verify the upgrade was successful.
