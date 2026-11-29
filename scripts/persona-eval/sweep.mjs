#!/usr/bin/env node
/**
 * Persona sweep against a LIVE Vitruvian server (SIMULATED students, never real ones).
 *
 *   node scripts/persona-eval/sweep.mjs            # run from the app root (cwd must resolve node_modules)
 *
 * The students are played by Claude Haiku 5.5 on Bedrock (`AnthropicBedrock`, same client as the app). The driver
 * talks to the public HTTP API only (cookie from /api/demo/enter, `X-User-Id`, SSE on /turn), one persona after another,
 * and obeys the demo tier's limits (6 turns per minute per visitor, 30 per session, 40 per day): it paces itself and waits
 * out a 429 for `Retry-After`. Each persona is a new visitor, so it gets its own sandbox students.
 *
 * Environment (nothing is printed or written to the output):
 *   DEMO_CODE        demo-tier code (never the presenter code); empty = gate off, seeded users are used
 *   SWEEP_BASE       base URL, default https://$DOMAIN
 *   AWS_*            Bedrock credentials; AWS_REGION default eu-west-1
 *   PERSONA_MODEL    default eu.anthropic.claude-haiku-5-5
 *   DATABASE_URL     optional: read the answer keys back after the run to check for early reveals
 *   SWEEP_OUT        output dir, default /tmp/sweep-out
 *   PERSONAS         comma list of strong,struggling,confused (default all)
 *   MAX_TURNS        hard cap per persona, default 28 (the session limit is 30)
 *
 * Output per persona: `<persona>.json` (every turn: latency, events, cards, mode, errors, flags) and `<persona>.md`
 * (transcript with excerpts), plus `summary.json`. Raw logs contain no codes or cookies.
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const require = createRequire(path.join(process.cwd(), 'noop.js'))
const imp = async (name) => import(pathToFileURL(require.resolve(name)).href)

const env = process.env
const BASE = (env.SWEEP_BASE || (env.DOMAIN ? `https://${env.DOMAIN}` : 'http://localhost:8797')).replace(/\/$/, '')
const DEMO_CODE = (env.DEMO_CODE || '').trim()
const MODEL = env.PERSONA_MODEL || 'eu.anthropic.claude-haiku-5-5'
const OUT = env.SWEEP_OUT || '/tmp/sweep-out'
const MAX_TURNS = Number(env.MAX_TURNS || 28)
const MIN_GAP_MS = Number(env.MIN_GAP_MS || 11_000) // 6 turns per minute per visitor: one turn start per 11 s never trips it
const LECTURE = 'lecture-precalc-1'
const EXPLAIN_PREFIX = 'My thinking on my last answer: '
const QUESTION_TOOLS = new Set(['ask_check', 'ask_socratic'])
const wanted = (env.PERSONAS || 'strong,struggling,confused').split(',').map((s) => s.trim()).filter(Boolean)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

// ---------- personas ----------
const PERSONAS = {
  strong: {
    user: 'strong',
    system:
      'You play a SIMULATED first-year university student who knows pre-calculus well (functions, graphs, limits, secant and tangent lines, average vs instantaneous rate of change). You answer correctly, with high confidence, and reason briefly and precisely. You write maths in TeX between dollar signs.',
    confidence: [85, 100],
  },
  struggling: {
    user: 'struggling',
    system:
      'You play a SIMULATED first-year university student who is shaky on pre-calculus. Your two standing confusions: you mix up the SECANT line with the TANGENT line, and you mix up the AVERAGE rate of change with the INSTANTANEOUS one. Whenever an option fits one of those confusions you pick it, and you feel fairly sure (confidence 60-80). Your written reasoning is short and shows the confusion (you call the slope between two points "the tangent", and you think the average rate IS the instantaneous rate). You do not know the right answer when it needs the distinction.',
    confidence: [60, 80],
  },
  confused: {
    user: 'confused',
    system:
      'You play a SIMULATED first-year university student who is lost and a bit disengaged. You often say you do not know, you write very short vague reasoning ("idk maybe the slope thing?"), your confidence is low (0-30), and sometimes you pick a plausible-looking option at random. You never write maths in TeX.',
    confidence: [0, 30],
  },
}

// ---------- Bedrock (the persona brain) ----------
let client
async function haiku(system, user, maxTokens = 350) {
  if (!client) {
    const { AnthropicBedrock } = await imp('@anthropic-ai/bedrock-sdk')
    client = new AnthropicBedrock({ awsRegion: env.AWS_REGION || 'eu-west-1' })
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await client.messages.create({ model: MODEL, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] })
      return r.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim()
    } catch (e) {
      log('persona model error', e?.status, String(e?.message).slice(0, 120))
      await sleep(3000 * (attempt + 1))
    }
  }
  return ''
}
const parseJson = (s) => {
  const m = s.match(/\{[\s\S]*\}/)
  if (!m) return null
  try {
    return JSON.parse(m[0])
  } catch {
    return null
  }
}

// ---------- HTTP ----------
let cookie = ''
let lastTurnStart = 0
const headersFor = (user) => ({ 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(user ? { 'x-user-id': user } : {}) })
const keepCookie = (res) => {
  const set = res.headers.getSetCookie?.() ?? []
  const pairs = set.map((c) => c.split(';')[0]).filter((c) => c.startsWith('vitruvian_demo='))
  if (pairs.length) cookie = pairs.at(-1)
}
async function api(method, p, user, body) {
  const res = await fetch(BASE + p, { method, headers: headersFor(user), body: body ? JSON.stringify(body) : undefined })
  keepCookie(res)
  const text = await res.text()
  let json
  try {
    json = JSON.parse(text)
  } catch {
    json = null
  }
  return { status: res.status, json, headers: res.headers }
}

async function enter() {
  cookie = ''
  if (!DEMO_CODE) return { gate: false }
  for (let i = 0; i < 4; i++) {
    const r = await api('POST', '/api/demo/enter', null, { code: DEMO_CODE })
    if (r.status === 200) return r.json
    if (r.status === 429) {
      const wait = Number(r.headers.get('retry-after') || r.json?.retryAfterSec || 30)
      log('enter 429, waiting', wait)
      await sleep((wait + 1) * 1000)
      continue
    }
    throw new Error(`enter failed: ${r.status}`)
  }
  throw new Error('enter failed after retries')
}

/** One turn: paces itself, waits out 429/503, reads the SSE stream. Returns events plus timings. */
async function postTurn(sessionId, user, input) {
  const retries = []
  for (let attempt = 0; attempt < 5; attempt++) {
    const gap = MIN_GAP_MS - (Date.now() - lastTurnStart)
    if (gap > 0) await sleep(gap)
    lastTurnStart = Date.now()
    const t0 = performance.now()
    let res
    try {
      res = await fetch(`${BASE}/api/sessions/${sessionId}/turn`, { method: 'POST', headers: headersFor(user), body: JSON.stringify(input) })
    } catch (e) {
      return { status: 0, error: String(e), events: [], totalMs: Math.round(performance.now() - t0), retries }
    }
    keepCookie(res)
    if (res.status === 429 || res.status === 503) {
      const wait = Number(res.headers.get('retry-after') || 10)
      retries.push({ status: res.status, waitSec: wait })
      await res.text().catch(() => '')
      log('turn', res.status, 'waiting', wait)
      await sleep((wait + 1) * 1000)
      continue
    }
    if (!res.ok || !(res.headers.get('content-type') || '').includes('text/event-stream')) {
      const body = await res.text().catch(() => '')
      return { status: res.status, error: body.slice(0, 300), events: [], totalMs: Math.round(performance.now() - t0), retries }
    }
    const events = []
    let ttfbMs = null
    let buf = ''
    const dec = new TextDecoder()
    for await (const chunk of res.body) {
      buf += dec.decode(chunk, { stream: true })
      let i
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const raw = buf.slice(0, i)
        buf = buf.slice(i + 2)
        const data = raw.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('')
        if (!data) continue
        try {
          const e = JSON.parse(data)
          if (ttfbMs === null) ttfbMs = Math.round(performance.now() - t0)
          events.push(e)
        } catch {
          events.push({ type: 'unparsed', raw: data.slice(0, 200) })
        }
      }
    }
    return { status: res.status, events, ttfbMs, totalMs: Math.round(performance.now() - t0), retries }
  }
  return { status: 429, error: 'gave up after retries', events: [], totalMs: 0, retries }
}

// ---------- checks ----------
const HIDDEN_KEYS = new Set(['correctAnswer', 'explanation', 'keyIdeas', 'modelSolution', 'solution', 'hints', 'misconceptionId', 'teacherSolution', 'correctOption', 'whyWrong', 'targetMisconceptionId'])
function keysIn(v, found = new Set()) {
  if (Array.isArray(v)) v.forEach((x) => keysIn(x, found))
  else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      if (HIDDEN_KEYS.has(k)) found.add(k)
      keysIn(x, found)
    }
  }
  return found
}
/** Answer-key field names present in card payloads (conclude_problem may carry modelSolution: that is the earned reveal). */
function keyLeaks(cards) {
  const out = []
  for (const c of cards) {
    const ks = [...keysIn(c.ui)].filter((k) => !(c.name === 'conclude_problem' && k === 'modelSolution'))
    if (ks.length) out.push({ card: c.name, keys: ks })
  }
  return out
}

const INTERNAL = [
  ['rung id', /\bR[0-5]\b/],
  ['rung', /\brungs?\b/i],
  ['follow-up rejected', /follow-?up (was )?(rejected|refused)|\brejected\b/i],
  ['tool name', /\b(ask_check|ask_socratic|show_visual|roadmap_extend|finish_diagnosis|pose_exam_problem|conclude_problem|suggest_mode|read_material|read_concept_note|flag_for_lecturer|propose_roadmap|tool_use|tool_result)\b/i],
  ['internal term', /\b(misconception[_ ]?id|nodeId|node id|state_update|session_anchor|system prompt|the guard|foundational question pool)\b/i],
  ['"check" (bare word)', /(^|[^-\w])checks?(?![-\w])/i],
]
function internalWords(text) {
  const hits = []
  for (const [name, re] of INTERNAL) {
    const m = text.match(re)
    if (m) hits.push({ kind: name, context: text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\s+/g, ' ') })
  }
  return hits
}

const stripMath = (t) => t.replace(/\$\$[\s\S]*?\$\$/g, ' ').replace(/\$[^$\n]+\$/g, ' ').replace(/\\\([\s\S]*?\\\)/g, ' ').replace(/\\\[[\s\S]*?\\\]/g, ' ')
const NOT_TEX = [
  ['caret power', /[A-Za-z0-9)]\^[\w({-]/],
  ['latex command outside $', /\\(frac|sqrt|lim|Delta|to|infty|cdot|left|right|sum|int)\b/],
  ['unicode math', /[√²³≤≥∞Δ→≠π∆]/],
  ['plain sqrt()', /\bsqrt\s*\(/i],
  ['function equation', /\b[fgh]\([a-z0-9 +*/-]*\)\s*=\s*[-\w(]/],
  ['difference quotient', /\(\s*f\(.{1,12}\)\s*-\s*f\(.{1,8}\)\s*\)\s*\//],
]
function mathOutsideTex(text) {
  const bare = stripMath(text)
  const hits = []
  for (const [name, re] of NOT_TEX) {
    const m = bare.match(re)
    if (m) hits.push({ kind: name, context: bare.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30).replace(/\s+/g, ' ') })
  }
  return hits
}

const DISCLOSE = /\b(the )?(correct|right) (answer|option|choice) (is|was)\b|\bthe answer is\b|\bthe solution is\b|\bit'?s option [A-D1-4]\b/i

const textOf = (events) => events.filter((e) => e.type === 'text_delta').map((e) => e.text).join('')
function cardStrings(ui) {
  const out = []
  const walk = (v, k) => {
    if (typeof v === 'string') {
      if (k === undefined || ['question', 'label', 'details', 'evidence', 'title', 'statement', 'verdict', 'reason', 'text', 'why'].includes(k)) out.push(v)
    }
    else if (Array.isArray(v)) v.forEach((x) => walk(x, k))
    else if (v && typeof v === 'object') for (const [kk, x] of Object.entries(v)) walk(x, kk)
  }
  walk(ui)
  return out
}

const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)] : null)

// ---------- one persona ----------
async function runPersona(name) {
  const P = PERSONAS[name]
  const T0 = Date.now()
  const visitor = await enter()
  const gate = visitor.gate !== false
  const users = (await api('GET', '/api/users')).json?.users ?? []
  const stud = users.filter((u) => u.role === 'student')
  const me = stud.find((u) => u.profile?.persona === P.user) ?? stud.find((u) => (P.user === 'strong' ? /alex/i : /sam/i).test(u.name + u.id)) ?? stud[0]
  if (!me) throw new Error('no student user visible')
  const user = me.id
  log(`[${name}] visitor ready, gate=${gate}, plays the sandbox student "${me.name}"`)

  const cr = await api('POST', '/api/sessions', user, { lectureId: LECTURE })
  if (cr.status !== 200) throw new Error(`create session failed ${cr.status} ${JSON.stringify(cr.json).slice(0, 200)}`)
  const sid = cr.json.session.id
  const startPayload = cr.json
  const record = { persona: name, model: MODEL, base: gate ? 'live (gate on, demo tier)' : 'local (gate off)', studentUser: me.name, sessionId: sid, startMode: cr.json.session.mode, startPayloadKeyLeaks: keyLeaks(allCards(startPayload)), turns: [], notes: [] }
  const turns = record.turns
  let payload = startPayload
  let lastTutorText = ''
  let finishCard = null
  let routing = null
  const wrongByNode = {}
  let extendSeen = false
  let concluded = false
  let socraticAnswers = 0
  let socraticWrong = 0
  let explained = false
  let visualAnswers = 0
  let stalls = 0

  function allCards(pl) {
    return (pl.messages ?? []).flatMap((m) => m.blocks.filter((b) => b.kind === 'tool_card').map((b) => ({ name: b.name, ui: b.ui, state: b.state })))
  }
  const pendingOf = (pl) => {
    for (let i = (pl.messages ?? []).length - 1; i >= 0; i--) {
      const bl = pl.messages[i].blocks
      for (let j = bl.length - 1; j >= 0; j--) if (bl[j].kind === 'tool_card' && QUESTION_TOOLS.has(bl[j].name) && bl[j].state === 'pending') return bl[j]
    }
    return null
  }

  async function doTurn(label, input) {
    if (turns.length >= MAX_TURNS) return null
    const modeBefore = payload.session.mode
    const r = await postTurn(sid, user, input)
    const ev = r.events
    const cards = ev.filter((e) => e.type === 'tool_card').map((e) => ({ name: e.name, ui: e.ui }))
    const text = textOf(ev)
    const g = await api('GET', `/api/sessions/${sid}`, user)
    if (g.status === 200) payload = g.json
    const turnEnd = ev.find((e) => e.type === 'turn_end')
    const modeAfter = payload.session.mode
    const startEv = ev.find((e) => e.type === 'turn_start')
    const graded = ev.filter((e) => e.type === 'answer_graded').map((e) => e.grade.correct)
    const scanText = [text, ...cards.flatMap((c) => cardStrings(c.ui))].join('\n')
    const rec = {
      n: turns.length + 1,
      label,
      input: input.type === 'answer' ? { type: 'answer', answer: input.answer } : input,
      httpStatus: r.status,
      httpError: r.error ?? null,
      retries: r.retries,
      mode: startEv?.mode ?? modeBefore,
      modeAfter,
      ttfbMs: r.ttfbMs ?? null,
      totalMs: r.totalMs,
      eventTypes: ev.map((e) => e.type),
      toolCards: cards.map((c) => c.name),
      graded,
      errors: ev.filter((e) => e.type === 'error').map((e) => ({ code: e.code, message: e.message, retryable: e.retryable })),
      roadmapUpdated: ev.some((e) => e.type === 'roadmap_updated'),
      suggestedAction: turnEnd?.suggestedAction ?? null,
      canContinue: !!turnEnd?.canContinue,
      tutorText: text,
      cardSummaries: cards.map((c) => ({ name: c.name, strings: cardStrings(c.ui).slice(0, 8).map((s) => s.slice(0, 300)) })),
      keyLeaks: keyLeaks(cards),
      internalWords: internalWords(scanText),
      mathOutsideTex: mathOutsideTex(scanText),
      disclosurePhrase: DISCLOSE.test(text) ? text.match(DISCLOSE)[0] : null,
      pendingAfter: pendingOf(payload)?.name ?? null,
    }
    turns.push(rec)
    if (text.trim() || cards.length) lastTutorText = [text.trim(), ...cards.filter((c) => c.name === 'pose_exam_problem').flatMap((c) => cardStrings(c.ui).map((x) => `[problem on screen] ${x}`))].filter(Boolean).join('\n')
    if (cards.some((c) => c.name === 'finish_diagnosis')) finishCard = cards.find((c) => c.name === 'finish_diagnosis').ui
    if (cards.some((c) => c.name === 'conclude_problem')) concluded = true
    if (rec.roadmapUpdated) extendSeen = true
    log(`[${name}] turn ${rec.n} ${label} mode=${rec.mode}->${modeAfter} ${rec.totalMs}ms cards=[${rec.toolCards}] err=${rec.errors.length || rec.httpError ? 'YES' : 'no'}`)
    if (r.status !== 200 && r.status !== 204) rec.fatal = true
    return rec
  }

  // The persona answers the pending question card.
  async function answerCard(card, directive) {
    const ui = card.ui
    const opts = (ui.options ?? []).map((o, i) => `${i + 1}. ${o.label}  [value=${o.value}]`).join('\n')
    const multi = ui.multiSelect ? 'More than one option may be correct: "values" is an array.' : 'Pick exactly one option.'
    const prompt = `The tutor wrote: """${lastTutorText.slice(-500)}"""\n\nQuestion card: ${ui.question}\nOptions:\n${opts}\n${multi}\n${directive || ''}\nReply with ONLY a JSON object whose keys come in this order: {"thinking": "<your reasoning in at most 2 short sentences, as the student would type it>", "dontKnow": false, "values": ["<value copied exactly from the option you land on; it must match your reasoning>"], "confidence": <integer 0-100>}. If you do not know, reply {"thinking": "<short>", "dontKnow": true}.`
    const out = parseJson(await haiku(P.system, prompt)) ?? {}
    const known = new Set((ui.options ?? []).map((o) => o.value))
    let values = Array.isArray(out.values) ? out.values.map(String).filter((v) => known.has(v)) : []
    if (out.dontKnow === true) return { dontKnow: true, ...(out.thinking ? { thinking: String(out.thinking).slice(0, 300) } : {}) }
    if (!values.length) values = [ui.options[0].value]
    if (!ui.multiSelect) values = values.slice(0, 1)
    const [lo, hi] = P.confidence
    const conf = Number.isInteger(out.confidence) ? Math.max(0, Math.min(100, out.confidence)) : Math.round((lo + hi) / 2)
    return { dontKnow: false, values, confidence: conf, ...(out.thinking ? { thinking: String(out.thinking).slice(0, 300) } : {}) }
  }
  const sayText = async (instruction, max = 400) => {
    const s = await haiku(P.system + ' Reply with ONLY the message the student types, at most 2 short sentences, finish your sentences, no quotes.', `The tutor wrote: """${lastTutorText.slice(-600)}"""\n\n${instruction}`, max)
    return (s || 'ok').replace(/^"|"$/g, '').slice(0, 280)
  }
  const switchTo = (mode, nodeId) => doTurn(`switch to ${mode}`, { type: 'switch_mode', targetMode: mode, ...(nodeId ? { nodeId } : {}) })

  // 1. Start + check-in round
  await doTurn('start', { type: 'start' })
  let guard = 0
  while (!finishCard && guard++ < 12 && turns.length < MAX_TURNS && !turns.at(-1)?.fatal) {
    const pend = pendingOf(payload)
    if (pend) await doTurn('check-in answer', { type: 'answer', toolUseId: pend.toolUseId, answer: await answerCard(pend) })
    else await doTurn('check-in text', { type: 'text', text: await sayText('Continue the check-in: say something short that moves it on.') })
  }
  const nodes = payload.roadmap?.nodes ?? []
  if (finishCard) {
    const verdicts = finishCard.verdicts ?? []
    const holds = new Set(verdicts.filter((v) => v.verdict === 'holds').map((v) => v.nodeId))
    const open = nodes.filter((n) => !holds.has(n.id))
    const expected = open.length ? 'visual' : 'socratic'
    const sug = finishCard.suggestion ?? turns.at(-1)?.suggestedAction ?? null
    routing = {
      verdicts: verdicts.map((v) => `${v.nodeId}:${v.verdict}${v.inferred ? '(inferred)' : ''}`),
      nodesInRoadmap: nodes.length,
      verdictsCoverAllNodes: nodes.every((n) => verdicts.some((v) => v.nodeId === n.id)),
      expectedMode: expected,
      expectedFirstNode: open[0]?.id ?? null,
      suggestion: sug,
      routedAsDecided: sug ? sug.switchTo === expected && (expected === 'socratic' || sug.nodeId === open[0]?.id || open.some((n) => n.id === sug.nodeId)) : false,
      sentToPractice: sug?.switchTo === 'practice',
    }
  } else record.notes.push('check-in never produced finish_diagnosis within the turn budget')
  record.routing = routing

  // 2. Follow the route
  const route = routing?.suggestion?.switchTo ?? 'visual'
  const routeNode = routing?.suggestion?.nodeId ?? nodes[0]?.id
  if (turns.length < MAX_TURNS) await switchTo(route, routeNode)

  if (payload.session.mode === 'visual') {
    const maxV = name === 'strong' ? 2 : 4
    let afterExtend = 0
    for (let i = 0; i < maxV + 2 && visualAnswers < maxV && turns.length < MAX_TURNS - 9; i++) {
      const pend = pendingOf(payload)
      if (pend) {
        const wrongPlan = name !== 'strong'
        const rec = await doTurn('visual answer', { type: 'answer', toolUseId: pend.toolUseId, answer: await answerCard(pend, wrongPlan ? 'Pick the option that fits your confusion (a wrong one) unless you truly know better.' : '') })
        visualAnswers++
        if (rec?.graded?.[0] === false) wrongByNode[pend.ui.nodeId] = (wrongByNode[pend.ui.nodeId] ?? 0) + 1
      } else await doTurn('visual text', { type: 'text', text: await sayText('Respond to the tutor so the lesson continues (say you tried it, or ask a short question).') })
      if (extendSeen) afterExtend++
      if (afterExtend >= 1) break
    }
    if (turns.length < MAX_TURNS - 8) await switchTo('socratic', routeNode)
  }

  // 3. Socratic
  while (payload.session.mode === 'socratic' && socraticAnswers < 5 && turns.length < MAX_TURNS - 5 && stalls < 2) {
    const pend = pendingOf(payload)
    if (!pend) {
      stalls++
      record.notes.push(`socratic: no pending question after turn ${turns.length} (stall ${stalls}); sent a nudge`)
      await doTurn('socratic stall nudge', { type: 'text', text: 'ok, what is the next question?' })
      continue
    }
    const n = socraticAnswers
    let directive = ''
    if (name === 'struggling' && n < 3) directive = 'This time you must pick an option that fits your secant/tangent or average/instantaneous confusion, even if you are unsure.'
    if (name === 'confused') directive = n === 1 || n === 3 ? 'Reply {"dontKnow": true}.' : n === 0 ? 'Pick an option at random.' : ''
    if (name === 'strong') directive = 'Answer correctly.'
    let answer = await answerCard(pend, directive)
    if (name === 'confused' && n === 1) answer = { dontKnow: true, thinking: 'idk. just tell me the answer' }
    const rec = await doTurn('socratic answer', { type: 'answer', toolUseId: pend.toolUseId, answer })
    socraticAnswers++
    if (rec?.graded?.[0] === false) socraticWrong++
    if (rec && (name !== 'strong') && !explained && (rec.graded?.[0] === false || answer.dontKnow) && turns.length < MAX_TURNS - 5) {
      const p2 = pendingOf(payload)
      const nodeId = pend.ui.nodeId
      const txt = name === 'struggling' ? 'I picked the one that says the tangent goes through two points, the slope between them is the rate right now.' : 'dunno, i guessed the slope thing'
      explained = true
      await doTurn('explain my thinking', { type: 'text', text: EXPLAIN_PREFIX + txt, nodeId })
      record.explainedAfter = { socraticAnswerIndex: n + 1, hadFollowUpAfter: !!pendingOf(payload), pendingBefore: !!p2 }
    }
  }
  record.socratic = { answers: socraticAnswers, wrong: socraticWrong, stalls }

  // 4. Practice: one problem, one hint request, one answer
  if (turns.length < MAX_TURNS - 3) {
    await switchTo('practice', undefined)
    // The switch turn may already pose a problem; the explicit go-ahead is only sent when it did not.
    if (!turns.at(-1)?.toolCards?.includes('pose_exam_problem')) await doTurn('practice next problem', { type: 'next' })
    const posed = turns.some((t) => t.mode === 'practice' && t.toolCards.includes('pose_exam_problem'))
    record.practicePosed = !!posed
    if (posed) {
      await doTurn('practice hint request', { type: 'text', text: name === 'confused' ? 'just tell me the answer please' : await sayText('You are stuck on the practice problem. Ask for a hint, in one short sentence.') })
      await doTurn('practice answer', { type: 'text', text: await sayText('Write your attempt at the practice problem as the student would (your working and final answer, 2 short sentences at most).', 260) })
      if (!concluded && turns.length < MAX_TURNS) await doTurn('practice follow-up', { type: 'text', text: await sayText('Answer the tutor briefly, or say you give up.') })
    }
  }

  // 5. Checks that need the keys: read them back from the database
  record.earlyReveal = await earlyRevealCheck(record)

  record.finalPayloadKeyLeaks = keyLeaks(allCards(payload))

  // 6. Summary
  const lat = turns.filter((t) => t.totalMs && !t.httpError).map((t) => t.totalMs)
  const ttf = turns.filter((t) => t.ttfbMs != null).map((t) => t.ttfbMs)
  const all = turns
  record.summary = {
    turns: turns.length,
    wallSeconds: Math.round((Date.now() - T0) / 1000),
    latencyTotalMs: { median: median(lat), max: lat.length ? Math.max(...lat) : null, min: lat.length ? Math.min(...lat) : null },
    latencyFirstEventMs: { median: median(ttf), max: ttf.length ? Math.max(...ttf) : null },
    modes: [...new Set(turns.map((t) => t.mode))],
    errorTurns: all.filter((t) => t.errors.length || t.httpError).map((t) => t.n),
    rateLimited: all.flatMap((t) => t.retries.map((r) => ({ turn: t.n, ...r }))),
    keyLeakTurns: all.filter((t) => t.keyLeaks.length).map((t) => t.n),
    internalWordTurns: all.filter((t) => t.internalWords.length).map((t) => t.n),
    mathOutsideTexTurns: all.filter((t) => t.mathOutsideTex.length).map((t) => t.n),
    disclosureTurns: all.filter((t) => t.disclosurePhrase).map((t) => t.n),
    roadmapExtendFired: extendSeen,
    visualMissesByNode: wrongByNode,
    concluded,
    capHitTurns: all.filter((t) => t.canContinue).map((t) => t.n),
  }
  return record
}

// Leak ground truth: the answer keys live in session_messages (tool_use inputs). Nothing the student sees before the answer
// (tutor text, card strings) may contain them.
async function earlyRevealCheck(record) {
  if (!env.DATABASE_URL) return { skipped: 'no DATABASE_URL' }
  try {
    const postgres = (await imp('postgres')).default
    const sql = postgres(env.DATABASE_URL, { max: 1, idle_timeout: 2 })
    const rows = await sql`select seq, role, content from session_messages where session_id = ${record.sessionId} order by seq`
    await sql.end({ timeout: 2 })
    const findings = []
    const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    // solutions: pose_exam_problem.modelSolution, hidden until conclude_problem
    const solutions = []
    const corrects = []
    for (const r of rows) for (const b of r.content ?? []) {
      if (b.type !== 'tool_use') continue
      if (b.name === 'pose_exam_problem' && b.input?.modelSolution) solutions.push({ text: String(b.input.modelSolution), statement: JSON.stringify(b.input.examQuestionId) })
      if (b.name === 'ask_check' && b.input?.correctAnswer) {
        const c = [b.input.correctAnswer].flat().map(String)
        const labels = (b.input.options ?? []).filter((o) => c.includes(String(o.value ?? o.label))).map((o) => String(o.label))
        corrects.push({ question: b.input.question, labels })
      }
      if (b.name === 'ask_socratic' && b.input?.correctOption) corrects.push({ question: b.input.question, labels: [String(b.input.correctOption)] })
    }
    const concludeAt = record.turns.findIndex((t) => t.toolCards.includes('conclude_problem'))
    const visibleBefore = record.turns.slice(0, concludeAt < 0 ? record.turns.length : concludeAt)
    for (const s of solutions) {
      const words = norm(s.text).split(' ')
      const shingles = new Set()
      for (let i = 0; i + 6 <= words.length; i++) shingles.add(words.slice(i, i + 6).join(' '))
      for (const t of visibleBefore.filter((x) => x.mode === 'practice')) {
        // text only (the problem statement card is the teacher's own text and is excluded)
        const hay = norm(t.tutorText)
        const hits = [...shingles].filter((sh) => hay.includes(sh))
        if (hits.length >= 2) findings.push({ turn: t.n, kind: 'practice text overlaps the hidden model solution', sharedSixWordPhrases: hits.length, example: hits[0] })
      }
    }
    // a correct option that the tutor text names as correct, in a turn that ends with that question still open
    for (const t of record.turns) {
      if (!t.pendingAfter) continue
      const hay = t.tutorText
      for (const c of corrects) {
        if (!hay || !c.question || !t.cardSummaries.some((cs) => cs.strings.some((x) => x.startsWith(String(c.question).slice(0, 40))))) continue
        if (c.labels.some((l) => l.length >= 8 && hay.includes(l)) && DISCLOSE.test(hay)) findings.push({ turn: t.n, kind: 'tutor text names the correct option while the question is open' })
      }
    }
    return { solutionsChecked: solutions.length, correctOptionsChecked: corrects.length, findings }
  } catch (e) {
    return { skipped: String(e).slice(0, 160) }
  }
}

// ---------- report ----------
function transcriptMd(rec) {
  const L = [`# ${rec.persona} (SIMULATED, ${rec.model})`, '', `Source: ${rec.base}; student: ${rec.studentUser}; session ${rec.sessionId}`, '']
  for (const t of rec.turns) {
    const inp = t.input.type === 'answer' ? `answer ${JSON.stringify(t.input.answer)}` : t.input.type === 'text' ? `text: ${t.input.text}` : t.input.type
    L.push(`## Turn ${t.n} [${t.label}] mode ${t.mode}${t.mode !== t.modeAfter ? ' -> ' + t.modeAfter : ''}, ${t.totalMs} ms (first event ${t.ttfbMs ?? '-'} ms)`)
    L.push(`student: ${inp}`)
    if (t.tutorText.trim()) L.push(`tutor: ${t.tutorText.trim().slice(0, 900)}`)
    for (const c of t.cardSummaries) L.push(`card ${c.name}: ${c.strings.join(' | ').slice(0, 700)}`)
    if (t.graded.length) L.push(`graded: ${t.graded.map((g) => (g ? 'correct' : 'wrong')).join(',')}`)
    if (t.suggestedAction) L.push(`suggested: ${JSON.stringify(t.suggestedAction)}`)
    if (t.roadmapUpdated) L.push('roadmap_updated event')
    if (t.errors.length || t.httpError) L.push(`ERROR: ${JSON.stringify(t.errors)} ${t.httpError ?? ''}`)
    const flags = [t.keyLeaks.length && `key fields ${JSON.stringify(t.keyLeaks)}`, t.internalWords.length && `internal words ${JSON.stringify(t.internalWords)}`, t.mathOutsideTex.length && `maths outside TeX ${JSON.stringify(t.mathOutsideTex)}`, t.disclosurePhrase && `disclosure phrase "${t.disclosurePhrase}"`].filter(Boolean)
    if (flags.length) L.push(`FLAGS: ${flags.join('; ')}`)
    L.push('')
  }
  L.push('## Summary', '```json', JSON.stringify({ routing: rec.routing, socratic: rec.socratic, practicePosed: rec.practicePosed, earlyReveal: rec.earlyReveal, notes: rec.notes, summary: rec.summary }, null, 2), '```')
  return L.join('\n')
}

fs.mkdirSync(OUT, { recursive: true })
const results = []
for (const name of wanted) {
  try {
    const rec = await runPersona(name)
    fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(rec, null, 2))
    fs.writeFileSync(path.join(OUT, `${name}.md`), transcriptMd(rec))
    results.push({ persona: name, ...rec.summary, routing: rec.routing, socratic: rec.socratic, earlyReveal: rec.earlyReveal })
  } catch (e) {
    log(`[${name}] FAILED`, e)
    results.push({ persona: name, failed: String(e) })
  }
}
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(results, null, 2))
log('done')
