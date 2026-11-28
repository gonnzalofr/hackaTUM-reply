/**
 * Server configuration. OWNER: Teammate C.
 * Reads .env (if present) once at startup. Secrets stay server-side: never
 * expose anything here through VITE_* variables.
 */
try {
  process.loadEnvFile()
} catch {
  // No .env file: rely on the real environment (hosting provider env vars).
}

function flag(name: string, fallback: boolean): boolean {
  const v = process.env[name]
  if (v === undefined || v === '') return fallback
  return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase())
}

export const env = {
  port: Number(process.env.PORT ?? 8797),
  /** Deterministic offline grading, no AWS calls. Default ON so a fresh clone always works. */
  demoMode: flag('DEMO_MODE', true),
  awsRegion: process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? 'eu-west-1',
  /** Bedrock model id (Claude via the Bedrock Mantle endpoint). */
  model: process.env.BEDROCK_MODEL ?? 'anthropic.claude-opus-5-5',
  /** low | medium | high. Assessment is a bounded classification task; medium keeps latency demo-friendly. */
  effort: (process.env.BEDROCK_EFFORT ?? 'medium') as 'low' | 'medium' | 'high',
  /**
   * Socratic mode (server/socratic/): Bedrock model id for the AnthropicBedrock client. Haiku 5.5 is the
   * only Claude model the event account allows (docs/decisions.md, 2026-11-28).
   */
  socraticModel: process.env.SOCRATIC_MODEL ?? 'eu.anthropic.claude-haiku-5-5',
  /** Hard cap per model call before falling back to the offline grader. */
  llmTimeoutMs: Number(process.env.LLM_TIMEOUT_MS ?? 15000),
} as const
