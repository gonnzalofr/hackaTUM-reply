import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Tests must never hit AWS, whatever is in the developer's .env.
    env: { DEMO_MODE: 'true' },
  },
})
