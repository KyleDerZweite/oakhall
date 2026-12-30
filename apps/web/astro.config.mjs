import { defineConfig } from 'astro/config'
import react from '@astrojs/react'
import tailwind from '@tailwindcss/vite'

import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const search = createHash('sha256')
for (const file of ['fight', 'order-cache']) search.update(readFileSync(new URL(`./src/core/${file}.ts`, import.meta.url)))

export default defineConfig({
  integrations: [react()],
  devToolbar: { enabled: false },
  redirects: { '/simulator': '/sim/combat' },
  vite: { define: { ORDER_SEARCH_HASH: JSON.stringify(search.digest('hex')) }, plugins: [tailwind()], server: { proxy: { '/api': 'http://127.0.0.1:4322' } }, worker: { format: 'es' } },
})
