import { Effect, Fiber, Layer } from 'effect'
import { BrowserHost } from 'effect/ui/html'
import { type Components, loadComponent } from './components'

// Defines <cg-component data-name data-props data-at>, the element each
// component tag becomes. When one enters the page, it loads its component
// from `components`, decodes its props and mounts the component inside
// itself; when it leaves, the component stops.
export const mountComponents = (components: Components) => {
  if (customElements.get('cg-component') !== undefined) return

  class CgComponent extends HTMLElement {
    #fiber: Fiber.Fiber<unknown> | undefined

    connectedCallback() {
      if (this.#fiber !== undefined) return
      const placeholder = {
        name: this.dataset.name ?? '',
        props: JSON.parse(this.dataset.props ?? '{}') as Record<string, unknown>,
        at: this.dataset.at ?? '',
      }
      this.#fiber = Effect.runFork(
        loadComponent(placeholder, components).pipe(
          Effect.flatMap(({ component, props }) =>
            Layer.launch(BrowserHost.mount(component, Effect.succeed(props), this)),
          ),
          Effect.tapCause(Effect.logError),
        ),
      )
    }

    disconnectedCallback() {
      if (this.#fiber !== undefined) Effect.runFork(Fiber.interrupt(this.#fiber))
      this.#fiber = undefined
    }
  }

  customElements.define('cg-component', CgComponent)
}
