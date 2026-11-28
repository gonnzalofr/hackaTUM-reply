/**
 * Derived from LearnHarness `src/core/argument-heal.ts` (`healEncodedArguments`) and `src/agent/tools/heal.ts`
 * (`withArgumentHeal`: the heal runs BEFORE validation on every tool call).
 *
 * Weak-model wobble: the model sends a JSON-encoded stand-in for the schema-expected shape (`"mode": "\"recall\""`,
 * `"options": "[...]"`, `"multiSelect": "true"`). A STRING where the schema expects a literal union / boolean / null /
 * number / array is JSON.parse-d and kept when the parsed value satisfies the expectation. Well-formed args pass
 * through UNTOUCHED (same reference); unhealable values stay for validation to reject honestly.
 *
 * Adapted: LearnHarness read TypeBox schemas; this reads the JSON Schema `z.toJSONSchema()` emits (`const`, `enum`,
 * `anyOf`, `type`).
 */
import { z } from 'zod'

interface PropSchema {
  type?: string | string[]
  const?: unknown
  enum?: unknown[]
  anyOf?: PropSchema[]
}

const schemaCache = new WeakMap<z.ZodType, { properties?: Record<string, PropSchema> } | null>()

function jsonSchemaOf(schema: z.ZodType): { properties?: Record<string, PropSchema> } | null {
  if (schemaCache.has(schema)) return schemaCache.get(schema) ?? null
  let json: { properties?: Record<string, PropSchema> } | null = null
  try {
    json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as { properties?: Record<string, PropSchema> }
  } catch {
    json = null
  }
  schemaCache.set(schema, json)
  return json
}

/** The literal values a property accepts ([] when it is not a literal union / bare literal). */
function literalsOf(prop: PropSchema): unknown[] {
  if (prop.anyOf) return prop.anyOf.flatMap(literalsOf)
  if (prop.enum) return prop.enum
  return 'const' in prop ? [prop.const] : []
}

function typesOf(prop: PropSchema): string[] {
  if (prop.anyOf) return prop.anyOf.flatMap(typesOf)
  if (prop.const !== undefined || prop.enum) return []
  return Array.isArray(prop.type) ? prop.type : prop.type ? [prop.type] : []
}

function tryParse(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return undefined
  }
}

export function healEncodedArguments(args: unknown, schema: z.ZodType): unknown {
  if (typeof args !== 'object' || args === null || Array.isArray(args)) return args
  const properties = jsonSchemaOf(schema)?.properties
  if (!properties) return args
  let healed: Record<string, unknown> | null = null
  for (const [key, prop] of Object.entries(properties)) {
    const raw = (args as Record<string, unknown>)[key]
    if (typeof raw !== 'string') continue
    const types = typesOf(prop)
    // A free string is valid as it is (also for string|array unions: ambiguous, so leave it).
    if (types.includes('string')) continue
    const parsed = tryParse(raw)
    let fixed: unknown
    const literals = literalsOf(prop)
    if (literals.length > 0) {
      if (literals.includes(raw)) continue // already a valid member
      if (literals.includes(parsed)) fixed = parsed
    }
    if (fixed === undefined && types.includes('null') && parsed === null) fixed = null
    if (fixed === undefined && types.includes('boolean') && typeof parsed === 'boolean') fixed = parsed
    if (fixed === undefined && (types.includes('number') || types.includes('integer')) && typeof parsed === 'number') fixed = parsed
    if (fixed === undefined && types.includes('array') && Array.isArray(parsed)) fixed = parsed
    if (fixed === undefined && types.includes('object') && typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) fixed = parsed
    if (fixed !== undefined) {
      healed ??= { ...(args as Record<string, unknown>) }
      healed[key] = fixed
    }
  }
  return healed ?? args
}
