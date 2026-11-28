// TODO(E1): finalize (schema path and credentials are already right; add migrations out dir if wanted).
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'postgresql',
  schema: './server/db/schema.ts',
  dbCredentials: { url: process.env.DATABASE_URL ?? 'postgres://vitruvian:vitruvian@localhost:5432/vitruvian' },
})
