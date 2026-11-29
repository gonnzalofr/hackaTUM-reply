import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { PublicMessage } from '@shared/core'
import { SocraticCard } from '../src/features/socratic/SocraticCard'
import { Transcript } from '../src/features/session/Transcript'
import { failureNotice, fromPublicMessages } from '../src/features/session/transcript'
import { useSession } from '../src/features/session/useSession'
import type { SessionPayload } from '../src/lib/api'

const noop = () => {}
const msg = (over: Partial<PublicMessage>): PublicMessage => ({ id: 'm1', seq: 1, role: 'assistant', mode: 'diagnose', blocks: [{ kind: 'text', text: 'Hello there' }], createdAt: '2026-11-29T00:00:00Z', ...over })

describe('the Check-in pill', () => {
  const render = (messages: PublicMessage[]) =>
    renderToStaticMarkup(
      <Transcript items={fromPublicMessages(messages)} busy={false} locked={false} mode={messages[0]!.mode} worked={null} canContinue={false} suggestion={null} error={null} onAnswer={noop} onSwitchMode={noop} onContinue={noop} onRetry={noop} />,
    )
  it('shows when the session opened in the check-in round', () => {
    expect(render([msg({ mode: 'diagnose' })])).toContain('Check-in')
  })
  it('does not show when the session opened in another mode', () => {
    expect(render([msg({ mode: 'visual' })])).not.toContain('Check-in')
    expect(render([msg({ mode: 'practice' })])).not.toContain('Check-in')
  })
})

describe('opening a session', () => {
  const payload = { session: { id: 's1', userId: 'u', lectureId: 'l', kind: 'student', mode: 'visual', currentNodeId: null, createdAt: '', updatedAt: '' }, messages: [msg({ mode: 'visual' })], canContinue: true } as unknown as SessionPayload
  function Probe() {
    const s = useSession({ sessionId: 's1', initial: payload })
    return <p>{JSON.stringify({ loaded: s.loaded, mode: s.mode, items: s.items.length, canContinue: s.canContinue })}</p>
  }
  it('is loaded on the first render when the payload of POST /sessions is passed in, so no second fetch or flash is needed', () => {
    expect(renderToStaticMarkup(<Probe />)).toContain('{&quot;loaded&quot;:true,&quot;mode&quot;:&quot;visual&quot;,&quot;items&quot;:1,&quot;canContinue&quot;:true}')
  })
})

describe('the error line of a failed request', () => {
  it('words a failed Start as a start, not as an unsent message', () => {
    const n = failureNotice({ type: 'start' }, 'Network down.', false)
    expect(n).not.toMatch(/message was not sent/i)
    expect(n).toContain('Could not start the session')
  })
  it('keeps the message wording for a real message and passes a persisted failure through', () => {
    expect(failureNotice({ type: 'text', text: 'hi' }, 'Network down.', false)).toContain('Your message was not sent: send it again.')
    expect(failureNotice({ type: 'start' }, 'Boom.', true)).toBe('Boom.')
  })
})

describe('the Socratic card', () => {
  const ui = { source: 'followup', nodeId: 'n1', question: 'Which is steeper?', options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }] }
    it("shows the student's thinking on the answered card", () => {
    const html = renderToStaticMarkup(
      <SocraticCard toolUseId="t" name="ask_socratic" ui={ui} state="answered" answer={{ dontKnow: false, values: ['a'], confidence: 60, thinking: 'because the slope grows' }} grade={{ correct: false, selected: ['a'], correctAnswer: ['b'], explanation: 'x' }} onAnswer={noop} />,
    )
    expect(html).toContain('because the slope grows')
  })
})
