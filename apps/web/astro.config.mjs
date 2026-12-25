import { defineConfig } from 'astro/config'
import react from '@astrojs/react'
import tailwind from '@tailwindcss/vite'

export default defineConfig({
  integrations: [react()],
  devToolbar: { enabled: false },
  redirects: { '/simulator': '/sim/combat' },
  vite: { plugins: [tailwind()], worker: { format: 'es' } },
})
