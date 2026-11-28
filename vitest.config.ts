import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@shared': fileURLToPath(new URL('./shared', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'node',
    // Tests must never hit AWS or Postgres, whatever is in the developer's .env.
    // The demo gate stays off too (a developer's DEMO_CODE must not change behaviour); tests that need it configure it.
    env: { DATABASE_URL: '', AWS_ACCESS_KEY_ID: '', AWS_SECRET_ACCESS_KEY: '', DEMO_CODE: '', PRESENTER_CODE: '', DEMO_COOKIE_SECRET: '', TRUSTED_PROXIES: '' },
  },
})
