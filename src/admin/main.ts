import { createServer } from 'node:http'
import { NodeHttpServer, NodeRuntime } from '@effect/platform-node'
import { Config, Layer } from 'effect'
import { HttpRouter } from 'effect/http'
import { AdminRoutes } from './server.ts'

// The admin as its own Node program, with no Astro and no bundler:
// `node src/admin/main.ts`, which Node runs with type stripping. It listens on
// HOST and PORT, by default localhost:4322, beside Astro's dev server on 4321.
const Server = NodeHttpServer.layerConfig(createServer, {
  host: Config.String('HOST').pipe(Config.withDefault('localhost')),
  port: Config.Port('PORT').pipe(Config.withDefault(4322)),
})

HttpRouter.serve(AdminRoutes).pipe(Layer.provide(Server), Layer.launch, NodeRuntime.runMain)
