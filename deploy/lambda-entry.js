// Entry file of the Lambda Web Function package (copied to its root as
// index.js). Lambda passes the address to listen on as AWS_LAMBDA_HTTP_ENDPOINT,
// "host:port", while Astro's standalone Node server reads HOST and PORT.
const endpoint = process.env.AWS_LAMBDA_HTTP_ENDPOINT ?? '127.0.0.1:3000'
const separator = endpoint.lastIndexOf(':')
process.env.HOST = endpoint.slice(0, separator)
process.env.PORT = endpoint.slice(separator + 1)

await import('./dist/server/entry.mjs')
