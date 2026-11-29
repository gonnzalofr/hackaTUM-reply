import { renderToStaticMarkup } from 'react-dom/server'
import { StaticRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AppRoutes } from '@/App'
import { UserContext, type UserState } from '@/lib/user-state'

const users: UserState['users'] = [
  { id: 't', role: 'teacher', name: 'Prof. Müller', profile: { label: 'Teacher' } },
  { id: 'a', role: 'student', name: 'Alex', profile: { persona: 'strong', note: 'Quick and confident.' } },
]
const state: UserState = {
  user: users[0], users, status: 'ready', demo: { tier: 'demo' }, gate: null,
  setUserId: () => {}, enter: async () => {}, reset: async () => {}, reload: () => {},
}
const at = (location: string) =>
  renderToStaticMarkup(
    <UserContext.Provider value={state}>
      <StaticRouter location={location}>
        <AppRoutes />
      </StaticRouter>
    </UserContext.Provider>,
  )

describe('entry route', () => {
  it('renders the entry page without the top bar, with the persona rows', () => {
    const html = at('/')
    expect(html).toContain('Prepare to learn.')
    expect(html).toContain('Continue as')
    expect(html).toContain('Strong')
    expect(html).not.toContain('aria-label="Persona"') // the TopBar's persona switcher
  })
  it('offers Reset demo on the entry page in the public demo sandbox', () => {
    expect(at('/')).toContain('Reset demo')
  })
  it('keeps the top bar on the teacher page', () => {
    expect(at('/teacher')).toContain('aria-label="Persona"')
  })
})
