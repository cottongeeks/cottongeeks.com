import { Schema } from 'effect'
import { UiSchema } from 'effect/ui'
import { Html } from 'effect/ui/html'

// In an article: <Counter initial={5} />
const CounterProps = Schema.Struct({
  initial: Schema.optionalKey(Schema.Number),
})

const CounterMessage = UiSchema.TaggedEnum({
  ClickedDecrement: {},
  ClickedIncrement: {},
})

const buttonClass = 'rounded bg-gray-700 px-4 py-2 text-white hover:bg-gray-600'

export const Counter = Html.component({
  name: 'Counter',
  props: CounterProps,
  model: Schema.Struct({ count: Schema.Number }),
  message: CounterMessage,
}).make({
  init: $ => ({ count: $.props.initial ?? 0 }),
  update: {
    ClickedDecrement: $ => ({ count: $.model.count - 1 }),
    ClickedIncrement: $ => ({ count: $.model.count + 1 }),
  },
  view: (h, model) =>
    h.div
      .class('flex items-center gap-4 rounded-lg border border-gray-700 bg-gray-800 p-4')
      .children(
        h.button
          .attr('type', 'button')
          .attr('aria-label', 'Decrement')
          .class(buttonClass)
          .on('click', CounterMessage.ClickedDecrement())
          .children('-'),
        h.output.class('text-xl font-medium text-white').children(String(model.count)),
        h.button
          .attr('type', 'button')
          .attr('aria-label', 'Increment')
          .class(buttonClass)
          .on('click', CounterMessage.ClickedIncrement())
          .children('+'),
      ),
})
