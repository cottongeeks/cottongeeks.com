import { Option, Schema } from 'effect'
import { defineEmbed, escapeHtml } from '../embeds-plugin'

// The hosts a post's URL may name.
const hosts = new Set([
  'x.com',
  'www.x.com',
  'mobile.x.com',
  'twitter.com',
  'www.twitter.com',
  'mobile.twitter.com',
])

// A handle is 1 to 15 letters, digits or `_`; a post id is digits.
const isHandle = Schema.is(Schema.String.check(Schema.isPattern(/^\w{1,15}$/)))
const isPostId = Schema.is(Schema.String.check(Schema.isPattern(/^\d+$/)))

// One post on X: its author's handle and its id, from
// `https://x.com/<handle>/status/<id>`, the same on twitter.com, with
// anything after the id, such as `/photo/1`, ignored.
interface Post {
  readonly handle: string
  readonly id: string
}

const postIn = (url: URL): Option.Option<Post> => {
  if (!hosts.has(url.hostname)) return Option.none()
  const [handle = '', status, id = ''] = url.pathname.split('/').filter(segment => segment !== '')
  return status === 'status' && isHandle(handle) && isPostId(id)
    ? Option.some({ handle, id })
    : Option.none()
}

// X's embed code with the dark theme: a blockquote linking the post, which
// widgets.js replaces with the post. Each embed carries the script, as X's own
// code does, so only pages with a post load it; it runs once however many
// posts a page has. `data-dnt` opts out of X's tracking.
export const tweet = defineEmbed<Post>({
  name: 'Tweet',
  match: postIn,
  render: ({ handle, id }) => {
    const href = escapeHtml(`https://twitter.com/${handle}/status/${id}`)
    return `<blockquote class="twitter-tweet" data-theme="dark" data-dnt="true"><a href="${href}">${href}</a></blockquote>
<script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>`
  },
})
