import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // API runs as a separate process in dev (tsx watch server/index.ts).
    proxy: { '/api': `http://localhost:${process.env.PORT ?? 8797}` },
  },
})
