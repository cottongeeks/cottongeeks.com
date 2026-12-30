import { describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'
import { Counter } from './Counter.ts'

// Counter on its own, through its real view, with no page or Markdown around it.
const count = HtmlLocator.role('status')
const increment = HtmlLocator.role('button', { name: 'Increment' })
const decrement = HtmlLocator.role('button', { name: 'Decrement' })

describe('Counter', () => {
  it.effect('starts at its initial prop and counts clicks', () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Counter, { initial: 5 })
      s.expect(count)
        .toHaveText('5')
        .click(increment)
        .click(increment)
        .expect(count)
        .toHaveText('7')
        .click(decrement)
        .expect(count)
        .toHaveText('6')
    }),
  )

  it.effect('starts at 0 without a prop', () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Counter, {})
      s.expect(count).toHaveText('0')
    }),
  )
})
