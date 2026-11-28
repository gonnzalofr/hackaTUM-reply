/**
 * Server configuration, read once at startup from `.env` (if present) and the real environment.
 * Secrets stay server-side: never expose anything here through VITE_* variables.
 * A new variable goes to the core owner for .env.example.
 */
try {
  process.loadEnvFile()
} catch {
  // No .env file: rely on the real environment (hosting env vars).
}

/** A numeric variable; unset, empty or not a finite number falls back to the default. */
function num(name: string, fallback: number): number {
  const n = Number(process.env[name])
  return process.env[name] !== undefined && process.env[name] !== '' && Number.isFinite(n) ? n : fallback
}

export const env = {
  port: num('PORT', 8797),
  /** Empty = run on the in-memory store. */
  databaseUrl: process.env.DATABASE_URL ?? '',
  awsRegion: process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? 'eu-west-1',
  llmProvider: process.env.LLM_PROVIDER ?? 'bedrock',
  /** EU Bedrock inference profile used by every AI client (BEDROCK_MODEL, #44): the agent core and the Socratic checks. */
  llmModel: process.env.BEDROCK_MODEL ?? 'eu.anthropic.claude-haiku-5-5',
  bedrockConcurrency: num('BEDROCK_CONCURRENCY', 4),
  s3Bucket: process.env.S3_BUCKET ?? '',
  uploadDir: process.env.UPLOAD_DIR ?? './data/uploads',
  /** Hard cap per Socratic model call. */
  llmTimeoutMs: num('LLM_TIMEOUT_MS', 15000),
} as const
