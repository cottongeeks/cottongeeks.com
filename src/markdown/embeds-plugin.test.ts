import { Option } from 'effect'
import { markdownToHtml } from 'satteri'
import { describe, expect, it } from 'vitest'
import { defineEmbed, type Embed, embedsPlugin } from './embeds-plugin'
import { tweet } from './embeds/tweet'
import { youTube } from './embeds/youtube'

const compile = (markdown: string, embeds: readonly Embed[] = [youTube, tweet]) =>
  markdownToHtml(markdown, { mdastPlugins: [embedsPlugin(embeds)] }).html.trim()

// The player URL in a compiled YouTube embed.
const playerOf = (html: string) => /<iframe src="([^"]+)"/.exec(html)?.[1]

describe('embeds', () => {
  it.each([
    ['https://www.youtube.com/watch?v=AE4wxt70aUM', 'https://www.youtube.com/embed/AE4wxt70aUM'],
    [
      'https://m.youtube.com/watch?feature=share&v=AE4wxt70aUM',
      'https://www.youtube.com/embed/AE4wxt70aUM',
    ],
    ['https://youtu.be/AE4wxt70aUM?si=abc', 'https://www.youtube.com/embed/AE4wxt70aUM'],
    ['<https://youtu.be/AE4wxt70aUM>', 'https://www.youtube.com/embed/AE4wxt70aUM'],
    ['https://www.youtube.com/shorts/AE4wxt70aUM', 'https://www.youtube.com/embed/AE4wxt70aUM'],
    ['https://youtu.be/AE4wxt70aUM?t=1m30s', 'https://www.youtube.com/embed/AE4wxt70aUM?start=90'],
    [
      'https://www.youtube.com/watch?v=AE4wxt70aUM&t=42',
      'https://www.youtube.com/embed/AE4wxt70aUM?start=42',
    ],
  ])('embeds the YouTube video %s', (url, player) => {
    const html = compile(`Before.\n\n${url}\n\nAfter.`)
    expect(playerOf(html)).toBe(player)
    expect(html).toContain('<div class="youtube-embed"><iframe')
    expect(html).toContain('<p>Before.</p>')
    expect(html).toContain('<p>After.</p>')
  })

  it.each([
    'https://x.com/vikhyatk/status/1915356257164419168',
    'https://twitter.com/vikhyatk/status/1915356257164419168/photo/1',
  ])('embeds the post %s in the dark theme', url => {
    expect(compile(url)).toBe(
      '<blockquote class="twitter-tweet" data-theme="dark" data-dnt="true"><a href="https://twitter.com/vikhyatk/status/1915356257164419168">https://twitter.com/vikhyatk/status/1915356257164419168</a></blockquote>\n<script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>',
    )
  })

  it.each([
    ['inside text', 'Watch https://youtu.be/AE4wxt70aUM now.'],
    ['with its own text', '[The talk](https://youtu.be/AE4wxt70aUM)'],
    ['in a list', '- https://youtu.be/AE4wxt70aUM'],
    ['a channel', 'https://www.youtube.com/@cottongeeks'],
    ['a malformed video id', 'https://youtu.be/AE4wxt70aU'],
    ['a profile', 'https://x.com/vikhyatk'],
    ['a post id that is not a number', 'https://x.com/vikhyatk/status/abc'],
    ['another host', 'https://example.com/watch?v=AE4wxt70aUM'],
  ])('leaves a URL %s as a link', (_, markdown) => {
    const html = compile(markdown)
    expect(html).not.toContain('<iframe')
    expect(html).not.toContain('twitter-tweet')
    expect(html).toContain('<a href=')
  })

  it('embeds only the kinds it is given', () => {
    const gist = defineEmbed({
      name: 'Gist',
      match: url =>
        url.hostname === 'gist.github.com' ? Option.some(url.pathname) : Option.none(),
      render: path => `<script src="https://gist.github.com${path}.js"></script>`,
    })
    const markdown = 'https://gist.github.com/a/1\n\nhttps://youtu.be/AE4wxt70aUM'
    expect(compile(markdown, [gist])).toBe(
      '<script src="https://gist.github.com/a/1.js"></script>\n<p><a href="https://youtu.be/AE4wxt70aUM">https://youtu.be/AE4wxt70aUM</a></p>',
    )
  })
})
