import { useEffect, useState } from 'react'
import type { EffectiveRoadmap } from '@shared/roadmap'
import { getLectureRoadmap } from '../../lib/api'

export type RoadmapMap = Record<string, EffectiveRoadmap>
const EMPTY: RoadmapMap = {}

/**
 * Every lecture's roadmap for this student, fetched once for the whole shell (sidebar and dashboard share it).
 * Bump `refresh` to fetch again; the previous answers stay on screen meanwhile. A lecture whose roadmap cannot be
 * read is simply absent. Another student's answers are never shown after a persona switch.
 */
export function useLectureRoadmaps(userId: string | undefined, lectureIds: string[], refresh: number): RoadmapMap {
  const [store, setStore] = useState<{ userId: string | undefined; map: RoadmapMap }>({ userId, map: EMPTY })
  const idsKey = lectureIds.join(',')
  useEffect(() => {
    const ids = idsKey ? idsKey.split(',') : []
    if (!userId || ids.length === 0) return
    const ctl = new AbortController()
    void Promise.allSettled(ids.map((id) => getLectureRoadmap(id, ctl.signal))).then((results) => {
      if (ctl.signal.aborted) return
      const fresh: RoadmapMap = {}
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') fresh[ids[i]!] = r.value
      })
      setStore((prev) => ({ userId, map: { ...(prev.userId === userId ? prev.map : EMPTY), ...fresh } }))
    })
    return () => ctl.abort()
  }, [userId, idsKey, refresh])
  return store.userId === userId ? store.map : EMPTY
}
