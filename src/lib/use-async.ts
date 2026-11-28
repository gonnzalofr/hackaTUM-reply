import { useEffect, useState } from 'react'

export interface AsyncState<T> {
  data: T | null
  error: string | null
  loading: boolean
}

interface Settled<T> {
  key: unknown
  data: T | null
  error: string | null
}

/** Run `fn` when `key` changes; the result is ignored after unmount or once a newer key has started. */
export function useAsync<T>(fn: (signal: AbortSignal) => Promise<T>, key: unknown): AsyncState<T> {
  const [settled, setSettled] = useState<Settled<T> | null>(null)
  useEffect(() => {
    const ctl = new AbortController()
    fn(ctl.signal).then(
      (data) => {
        if (!ctl.signal.aborted) setSettled({ key, data, error: null })
      },
      (e: unknown) => {
        if (!ctl.signal.aborted) setSettled({ key, data: null, error: e instanceof Error ? e.message : String(e) })
      },
    )
    return () => ctl.abort()
    // `fn` is deliberately not a dependency: callers re-run by changing `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  // Loading until the settled result belongs to the current key (derived, no setState in the effect).
  const current = settled && Object.is(settled.key, key) ? settled : null
  return { data: current?.data ?? null, error: current?.error ?? null, loading: current === null }
}
