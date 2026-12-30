import { join } from 'node:path'
import { version } from '@oakhall/web/data'
import { api } from './api'

const { fetch, close } = api({ directory: process.env.OAKSPIRE_DATA ?? join(import.meta.dirname, 'data'), game: version, token: process.env.OAKSPIRE_TOKEN })
const server = Bun.serve({ hostname: process.env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? 4322), maxRequestBodySize: 8 * 1024 * 1024, fetch })
console.log(`Oakspire API at ${server.url}`)
// The first process of a container gets no default handling of signals.
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => { void server.stop(true); close(); process.exit() })
