import { Effect, Schema } from 'effect'
import type { Component as UiComponent } from 'effect/ui'
import type { Placeholder } from './placeholder.ts'

// Components in Markdown. A page that renders Markdown passes a `Components`
// map, the way MDX takes a `components` prop: the names an article may use
// and a lazy import of each. Nothing here names a component, so each
// collection or page can bring its own map.

// An Effect UI component, mounted in the browser where its tag stands. Its
// props Schema is `.props`.
// oxlint-disable-next-line typescript/no-explicit-any -- Props, Model and Msg are invariant, so only `any` admits every component.
export type Component = UiComponent.Members<string, any, any, any, any, never, any, any>

// Names an article may use, each with a lazy import of its component, so the
// browser loads a component only on a page that places it. Write each as an
// `async` arrow: TypeScript then keeps each component's own type, which
// CheckTag needs, where `.then(m => m.Counter)` would widen it to any
// component.
export type Components = Readonly<Record<string, () => Promise<Component>>>

// The component a placeholder names in `components`, with its props decoded
// by the component's Schema. A placeholder that doesn't fit the map is the
// article's mistake, so it fails with the tag's `file:line`.
export const loadComponent = Effect.fnUntraced(function* (
  placeholder: Placeholder,
  components: Components,
) {
  const fail = (message: string) => Effect.die(new Error(`${placeholder.at}: ${message}`))
  const load = Object.hasOwn(components, placeholder.name)
    ? components[placeholder.name]
    : undefined
  if (load === undefined) {
    return yield* fail(
      `Unknown component <${placeholder.name}>. Known components: ${Object.keys(components).join(', ')}.`,
    )
  }
  const component = yield* Effect.promise(load)
  const props: unknown = yield* Schema.decodeUnknownEffect(component.props)(placeholder.props).pipe(
    Effect.catch(error => fail(`Invalid props for <${placeholder.name}>: ${error.message}`)),
  )
  return { component, props }
})

// The props a tag must write for component `C`: its props Schema's decoded
// type. The browser decodes the tag's JSON, which is the encoded side, but
// Effect UI types `.props` as `Codec<Props, any>` and keeps no encoded type.
// So components take props whose two sides match, plain JSON values: a
// transforming prop such as `Schema.DateFromString` would fail this check.
type TagProps<C> = C extends { readonly props: { readonly Type: infer Props } } ? Props : never

// The type-level check of a page's tags. The content mapper in
// src/markdown/content-mapper turns each tag of an article into a call such as
// `tag("Counter", { initial: 5 })` of this type, so a name missing from the
// map or a wrong, missing or unknown prop is a type error at the tag in the
// Markdown file.
export type CheckTag<M extends Components> = <Name extends keyof M & string>(
  name: Name,
  props: TagProps<Awaited<ReturnType<M[Name]>>>,
) => void
