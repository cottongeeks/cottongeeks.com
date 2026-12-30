import katex from 'katex'
import { defineMdastPlugin } from 'satteri'

// Renders `$…$` and `$$…$$` with KaTeX at build time, so pages ship the
// typeset HTML and only KaTeX's stylesheet. Invalid TeX fails the build.
const render = (tex: string, displayMode: boolean) =>
  katex.renderToString(tex, { displayMode, throwOnError: true })

export const mathPlugin = defineMdastPlugin({
  name: 'cottongeeks-math',
  math(node, ctx) {
    ctx.replaceNode(node, { type: 'html', value: render(node.value, true) })
  },
  inlineMath(node, ctx) {
    ctx.replaceNode(node, { type: 'html', value: render(node.value, false) })
  },
})
