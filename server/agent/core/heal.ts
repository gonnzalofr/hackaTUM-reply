import type { z } from 'zod'

/**
 * Models sometimes send a structured argument as a JSON string ('"recall"', 'true', '3', '["a","b"]').
 * Before validation we undo that, but only when it is unambiguous: the field must reject the raw string and
 * accept the decoded value. Anything else (plain strings, string-or-array unions, unparseable text) is left alone.
 */

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function fieldSchemas(schema: z.ZodType): Record<string, z.ZodType> | null {
  const shape = (schema as { shape?: unknown }).shape
  return isPlainObject(shape) ? (shape as Record<string, z.ZodType>) : null
}

function decode(raw: string, field: z.ZodType): { value: unknown } | null {
  if (field.safeParse(raw).success) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  return field.safeParse(parsed).success ? { value: parsed } : null
}

export function healEncodedArguments(args: unknown, schema: z.ZodType): unknown {
  const fields = fieldSchemas(schema)
  if (!fields || !isPlainObject(args)) return args
  let result: Record<string, unknown> | null = null
  for (const [key, value] of Object.entries(args)) {
    const field = fields[key]
    if (typeof value !== 'string' || !field) continue
    const decoded = decode(value, field)
    if (!decoded) continue
    result ??= { ...args }
    result[key] = decoded.value
  }
  return result ?? args
}
