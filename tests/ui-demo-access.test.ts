import { describe, expect, it } from 'vitest'
import { COOKIES_BLOCKED_MESSAGE, describeEnterError, limitMessage, personaForRoute, pickStoredUser, takeDemoCode } from '../src/lib/demo-access'

describe('?demo= entry link', () => {
  it('takes the code out of the URL and keeps the rest', () => {
    expect(takeDemoCode('https://x.sslip.io/?demo=abc123')).toEqual({ code: 'abc123', cleanHref: '/' })
    expect(takeDemoCode('https://x.sslip.io/student?a=1&demo=abc%20d#top')).toEqual({ code: 'abc d', cleanHref: '/student?a=1#top' })
  })

  it('leaves a URL without the parameter alone, and ignores an empty one', () => {
    expect(takeDemoCode('https://x.sslip.io/student?a=1')).toEqual({ code: null, cleanHref: 'https://x.sslip.io/student?a=1' })
    expect(takeDemoCode('https://x.sslip.io/?demo=').code).toBeNull()
  })
})

describe('stored persona', () => {
  const users = [{ id: 'prof-mueller' }, { id: 'demo:v:alex' }]
  it('is kept only when the server still lists it (no stale or foreign persona is ever sent)', () => {
    expect(pickStoredUser('demo:v:alex', users)).toBe('demo:v:alex')
    expect(pickStoredUser('student-alex', users)).toBeNull()
    expect(pickStoredUser(null, users)).toBeNull()
    expect(pickStoredUser('demo:v:alex', [])).toBeNull()
  })
})

describe('limit banners', () => {
  it('words 429 and 503 politely with the wait, and ignores other errors', () => {
    expect(limitMessage({ status: 429, message: 'You are going a little fast.', retryAfterSec: 12 })).toBe('You are going a little fast. Try again in 12 s.')
    expect(limitMessage({ status: 503, message: 'The tutor is busy right now.', retryAfterSec: 5 })).toBe('The tutor is busy right now. Try again in 5 s.')
    expect(limitMessage({ status: 429, message: 'Too many wrong codes.', retryAfterSec: 600 })).toBe('Too many wrong codes. Try again in 10 min.')
    expect(limitMessage({ status: 429, message: 'This conversation reached its turn limit. Use "Reset demo".' })).toBe('This conversation reached its turn limit. Use "Reset demo".')
    expect(limitMessage({ status: 500, message: 'boom' })).toBeNull()
    expect(limitMessage({ status: 409, message: 'locked' })).toBeNull()
  })
})

describe('deep links without a chosen persona', () => {
  const users = [
    { id: 'prof-mueller', role: 'teacher' as const },
    { id: 'demo:v:alex', role: 'student' as const },
    { id: 'demo:v:sam', role: 'student' as const },
  ]
  const [teacher, alex, sam] = users as [(typeof users)[0], (typeof users)[1], (typeof users)[2]]
  it('picks the first persona of the role the route needs, only when none is chosen', () => {
    expect(personaForRoute('/student', users, null)).toEqual({ select: 'demo:v:alex' })
    expect(personaForRoute('/student/lecture/lec-1', users, null)).toEqual({ select: 'demo:v:alex' })
    expect(personaForRoute('/teacher', users, null)).toEqual({ select: 'prof-mueller' })
    expect(personaForRoute('/student', users, sam)).toBeNull() // already acting as a student
  })
  it('switches a stored persona of the wrong role to the route\'s role (a stored teacher on /student, a stored student on /teacher)', () => {
    expect(personaForRoute('/student/lecture/lec-1', users, teacher)).toEqual({ select: alex.id })
    expect(personaForRoute('/teacher', users, sam)).toEqual({ select: teacher.id })
    expect(personaForRoute('/teacher', users, teacher)).toBeNull()
  })
  it('does not undo a switch made from the page the guard last judged (the top bar sets the persona, then navigates)', () => {
    // The urgent persona update renders before the router's transition: Sam is chosen while the path is still /teacher.
    expect(personaForRoute('/teacher', users, sam, '/teacher')).toBeNull()
    // The same path with no judgement yet (a deep link or reload), or a new path, is still judged.
    expect(personaForRoute('/teacher', users, sam, null)).toEqual({ select: teacher.id })
    expect(personaForRoute('/teacher', users, sam, '/student')).toEqual({ select: teacher.id })
    // No persona chosen is always judged.
    expect(personaForRoute('/student', users, null, '/student')).toEqual({ select: alex.id })
  })
  it('needs no persona on other routes, and sends home when the role has none', () => {
    expect(personaForRoute('/', users, null)).toBeNull()
    expect(personaForRoute('/debug/visual/x', users, null)).toBeNull()
    expect(personaForRoute('/studentship', users, null)).toBeNull()
    expect(personaForRoute('/teacher', [users[1]!], null)).toEqual({ home: true })
  })
})

describe('what the gate page says after a failed entry', () => {
  it('words a wrong code, a 429 and a network failure; cookies blocked has its own text with a new-tab hint', () => {
    expect(describeEnterError({ status: 401, message: 'That code is not valid.' })).toBe('That code is not valid.')
    expect(describeEnterError({ status: 429, message: 'Too many wrong codes. Wait a few minutes.', retryAfterSec: 600 })).toBe('Too many wrong codes. Wait a few minutes. Try again in 10 min.')
    expect(describeEnterError(new TypeError('Failed to fetch'))).toMatch(/could not reach the server/i)
    expect(COOKIES_BLOCKED_MESSAGE).toBe('Cookies seem blocked (for example in an embedded frame).')
  })
})
