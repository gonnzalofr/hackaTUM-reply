/** /student/lecture/:id : roadmap on the left, tutoring session on the right. */
import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { NodeState } from '@shared/core'
import type { EffectiveRoadmap } from '@shared/roadmap'
import { RoadmapPanel } from '../features/student/RoadmapPanel'
import { SessionView } from '../features/session/SessionView'
import { openSession, type SessionPayload } from '../lib/api'
import { useAsync } from '../lib/use-async'
import { useUser } from '../lib/user-state'

export function LecturePage() {
  const { id = '' } = useParams()
  const { user } = useUser()
  const { data, error, loading } = useAsync((signal) => openSession(id, undefined, signal), `${user?.id}:${id}`)
  return (
    <main className="mx-auto flex h-[calc(100dvh-3.25rem)] max-w-6xl flex-col px-4 py-3">
      <Link to="/student" className="mb-2 text-sm text-muted-foreground hover:text-foreground">
        &larr; Lectures
      </Link>
      {loading && <p className="text-sm text-muted-foreground">Opening your session…</p>}
      {error && (
        <p role="alert" className="rounded-md border border-red/30 bg-red/10 p-3 text-sm text-destructive-foreground">
          Could not open the session: {error}
        </p>
      )}
      {data && <LectureBody key={data.session.id} data={data} />}
    </main>
  )
}

/** Keyed by session id, so roadmap updates and focus never leak across personas or lectures. */
function LectureBody({ data }: { data: SessionPayload }) {
  // Live roadmap: the server's full roadmap on `roadmap_updated`, with `node_states` patched over it.
  const [live, setLive] = useState<EffectiveRoadmap | null>(null)
  const [patch, setPatch] = useState<{ currentNodeId: string | null; nodeStates: Record<string, NodeState> } | null>(null)
  const [focused, setFocused] = useState<string | null>(null)

  const onNodeStates = useCallback((currentNodeId: string | null, nodeStates: Record<string, NodeState>) => setPatch({ currentNodeId, nodeStates }), [])
  const onRoadmap = useCallback((rm: EffectiveRoadmap) => {
    setLive(rm)
    setPatch(null) // the new roadmap already carries current states
  }, [])

  const base = live ?? data.roadmap ?? null
  const roadmap: EffectiveRoadmap | null =
    base && patch
      ? { ...base, currentNodeId: patch.currentNodeId, nodes: base.nodes.map((n) => ({ ...n, state: patch.nodeStates[n.id] ?? n.state })) }
      : base

  return (
    <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[18rem_1fr]">
      <aside className="min-h-0 overflow-y-auto">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Roadmap</h2>
        <RoadmapPanel roadmap={roadmap} focusedNodeId={focused} onFocusNode={setFocused} />
      </aside>
      <section className="min-h-0 overflow-hidden rounded-xl border border-border">
        <SessionView sessionId={data.session.id} focusNodeId={focused} onNodeStates={onNodeStates} onRoadmap={onRoadmap} />
      </section>
    </div>
  )
}
