/** Typed fetch wrappers for the API. OWNER: Teammate B. */
import type { ApiError, AssessRequest, Assessment, Health, PublicKnowledgeGraph, PublicQuestion } from '../types/contracts'

export class ApiFailure extends Error {
  readonly code: ApiError['code'] | 'NETWORK'
  constructor(code: ApiError['code'] | 'NETWORK', message: string) {
    super(message)
    this.code = code
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, init)
  } catch {
    throw new ApiFailure('NETWORK', 'Can’t reach the server. Is it running?')
  }
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const err = body as ApiError | null
    throw new ApiFailure(err?.code ?? 'UPSTREAM', err?.message ?? `Request failed (${res.status})`)
  }
  return body as T
}

export const api = {
  health: () => call<Health>('/api/health'),
  questions: () => call<PublicQuestion[]>('/api/questions'),
  graph: () => call<PublicKnowledgeGraph>('/api/graph'),
  assess: (req: AssessRequest) =>
    call<Assessment>('/api/assess', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req) }),
}
