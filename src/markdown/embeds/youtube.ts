import { Option, Schema } from 'effect'
import { defineEmbed, escapeHtml } from '../embeds-plugin'

// The hosts that serve a video at /watch?v=…, /embed/…, /shorts/… or /live/….
const hosts = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
])

// Path prefixes followed by the video id.
const idPrefixes = new Set(['embed', 'shorts', 'live', 'v'])

// A video id is 11 letters, digits, `-` or `_`.
const isVideoId = Schema.is(Schema.String.check(Schema.isPattern(/^[\w-]{11}$/)))

// Seconds per unit in a time such as `1h2m3s`.
const secondsPer: Readonly<Record<string, number>> = { h: 3600, m: 60, s: 1 }

// The seconds in a `t` or `start` value: `90`, `90s` or `1h2m3s`.
const seconds = (value: string): Option.Option<number> => {
  let total = 0
  let digits = ''
  for (const char of value) {
    if (char >= '0' && char <= '9') {
      digits += char
      continue
    }
    const unit = secondsPer[char]
    if (unit === undefined || digits === '') return Option.none()
    total += Number(digits) * unit
    digits = ''
  }
  total += Number(digits || '0')
  return total > 0 ? Option.some(total) : Option.none()
}

const videoIdIn = (url: URL): Option.Option<string> => {
  const [first, second] = url.pathname.split('/').filter(segment => segment !== '')
  if (url.hostname === 'youtu.be') return Option.fromNullishOr(first)
  if (!hosts.has(url.hostname)) return Option.none()
  if (first === 'watch') return Option.fromNullishOr(url.searchParams.get('v'))
  return first !== undefined && idPrefixes.has(first) ? Option.fromNullishOr(second) : Option.none()
}

// One video, from a watch, share, shorts, live or embed URL, and the second
// it starts at, from `t` or `start`:
//
//   https://www.youtube.com/watch?v=AE4wxt70aUM
//   https://youtu.be/AE4wxt70aUM?t=1m30s
interface Video {
  readonly id: string
  readonly start: Option.Option<number>
}

// The embed code YouTube's Share > Embed gives. The player has no theme
// setting; it is dark. The wrapper keeps it 16:9 at any width.
export const youTube = defineEmbed<Video>({
  name: 'YouTube',
  match: url =>
    videoIdIn(url).pipe(
      Option.filter(isVideoId),
      Option.map(id => ({
        id,
        start: Option.fromNullishOr(
          url.searchParams.get('t') ?? url.searchParams.get('start'),
        ).pipe(Option.flatMap(seconds)),
      })),
    ),
  render: ({ id, start }) => {
    const src = new URL(`https://www.youtube.com/embed/${id}`)
    if (Option.isSome(start)) src.searchParams.set('start', String(start.value))
    return `<div class="youtube-embed"><iframe src="${escapeHtml(src.href)}" title="YouTube video player" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`
  },
})
