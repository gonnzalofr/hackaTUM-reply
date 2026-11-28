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
  /**
   * Public-demo access gate (server/access.ts). `DEMO_CODE` unset = gate off (dev, tests, CI): every route behaves as
   * before. Set, every /api route needs the signed cookie that /api/demo/enter issues for the matching code.
   */
  /** Exact addresses of the reverse proxy whose `X-Real-IP` is believed (compose: Caddy's pinned address). Loopback is always trusted. */
  trustedProxies: (process.env.TRUSTED_PROXIES ?? '').split(',').map((a) => a.trim()).filter(Boolean),
  demoCode: (process.env.DEMO_CODE ?? '').trim(),
  /** The team's code: same gate, but the cookie carries the presenter tier (teacher writes allowed, canonical students). */
  presenterCode: (process.env.PRESENTER_CODE ?? '').trim(),
  /** HMAC key of the cookie. Unset while the gate is on: a random per-process key (cookies die on restart). */
  demoCookieSecret: process.env.DEMO_COOKIE_SECRET ?? '',
  /**
   * Abuse limits (in-memory, one container). Burst and count limits only: there is deliberately no spend cap. The per-IP
   * defaults are generous because every judge at the venue shares one public address; the per-visitor ones stay tight.
   */
  limits: {
    visitorTurnsPerMin: num('LIMIT_VISITOR_TURNS_PER_MIN', 6),
    visitorTurnsPerDay: num('LIMIT_VISITOR_TURNS_PER_DAY', 40),
    sessionTurns: num('LIMIT_SESSION_TURNS', 30),
    ipTurnsPerMin: num('LIMIT_IP_TURNS_PER_MIN', 60),
    ipTurnsPerDay: num('LIMIT_IP_TURNS_PER_DAY', 1000),
    enterFailuresPer15Min: num('LIMIT_ENTER_FAILURES_PER_15MIN', 10),
    sandboxesPerHour: num('LIMIT_SANDBOXES_PER_HOUR', 100),
  },
  /** Callers allowed to wait for a free Bedrock slot; beyond it a turn is refused with 503. */
  modelQueueMax: num('MODEL_QUEUE_MAX', 12),
  port: num('PORT', 8797),
  /** Empty = run on the in-memory store. */
  databaseUrl: process.env.DATABASE_URL ?? '',
  awsRegion: process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? 'eu-west-1',
  llmProvider: process.env.LLM_PROVIDER ?? 'bedrock',
  llmModel: process.env.LLM_MODEL ?? 'eu.anthropic.claude-haiku-5-5',
  bedrockConcurrency: num('BEDROCK_CONCURRENCY', 4),
  s3Bucket: process.env.S3_BUCKET ?? '',
  uploadDir: process.env.UPLOAD_DIR ?? './data/uploads',
  /**
   * Socratic mode (server/socratic/): Bedrock model id for its own AnthropicBedrock client. Haiku 5.5 is the
   * only Claude model the event account allows (docs/decisions.md, 2026-11-28).
   */
  socraticModel: process.env.SOCRATIC_MODEL ?? 'eu.anthropic.claude-haiku-5-5',
  /** Hard cap per Socratic model call. */
  llmTimeoutMs: num('LLM_TIMEOUT_MS', 15000),
} as const
