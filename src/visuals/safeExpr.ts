/**
 * Pure TypeScript safe mathematical expression parser & evaluator (zero eval / zero Function).
 * Mirrors `visuals/templates/safe_expr.py` so arbitrary agent-supplied 2D & 3D math
 * expressions work interactively in the browser with identical security guardrails.
 */

const MAX_EXPR_LEN = 100
const MAX_TOKENS = 64
const MAX_DEPTH = 10
const MAX_EXP = 8
const MAX_ABS = 1e6

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
}

const FUNCS: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: (x) => (Math.abs(Math.cos(x)) < 1e-4 ? Number.NaN : Math.tan(x)),
  asin: (x) => (x >= -1 && x <= 1 ? Math.asin(x) : Number.NaN),
  acos: (x) => (x >= -1 && x <= 1 ? Math.acos(x) : Number.NaN),
  atan: Math.atan,
  sinh: (x) => (Math.abs(x) < 18 ? Math.sinh(x) : Number.NaN),
  cosh: (x) => (Math.abs(x) < 18 ? Math.cosh(x) : Number.NaN),
  tanh: Math.tanh,
  exp: (x) => (x > 20 ? Number.NaN : x < -40 ? 0 : Math.exp(x)),
  ln: (x) => (x > 1e-9 ? Math.log(x) : Number.NaN),
  log: (x) => (x > 1e-9 ? Math.log(x) : Number.NaN),
  log10: (x) => (x > 1e-9 ? Math.log10(x) : Number.NaN),
  sqrt: (x) => (x >= 0 ? Math.sqrt(x) : Number.NaN),
  abs: Math.abs,
}

type Token =
  | { kind: 'num'; val: number }
  | { kind: 'id'; name: string }
  | { kind: 'op'; op: '+' | '-' | '*' | '/' | '^' }
  | { kind: 'lparen' }
  | { kind: 'rparen' }

type ExprNode =
  | { type: 'num'; val: number }
  | { type: 'var'; name: string }
  | { type: 'neg'; arg: ExprNode }
  | { type: 'bin'; op: '+' | '-' | '*' | '/' | '^'; left: ExprNode; right: ExprNode }
  | { type: 'call'; fn: (x: number) => number; arg: ExprNode }

function tokenize(raw: string): Token[] {
  const s = raw.trim().replace(/\*\*/g, '^')
  if (!s || s.length > MAX_EXPR_LEN) {
    throw new Error(`Expression length must be 1..${MAX_EXPR_LEN} characters.`)
  }
  const tokens: Token[] = []
  let i = 0
  while (i < s.length) {
    const ch = s[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (/[0-9.]/.test(ch)) {
      let end = i
      while (end < s.length && /[0-9.]/.test(s[end])) end++
      const mantissa = s.slice(i, end)
      if (/[0-9]/.test(mantissa) && end < s.length && (s[end] === 'e' || s[end] === 'E')) {
        let expEnd = end + 1
        if (expEnd < s.length && (s[expEnd] === '+' || s[expEnd] === '-')) expEnd++
        const digitStart = expEnd
        while (expEnd < s.length && /[0-9]/.test(s[expEnd])) expEnd++
        if (expEnd > digitStart) {
          end = expEnd
        }
      }
      const slice = s.slice(i, end)
      const val = Number(slice)
      if (!Number.isFinite(val) || Math.abs(val) > 1e4) {
        throw new Error(`Invalid or out-of-bounds number "${slice}".`)
      }
      tokens.push({ kind: 'num', val })
      i = end
      continue
    }
    if (/[A-Za-z]/.test(ch)) {
      let end = i
      while (end < s.length && /[A-Za-z0-9]/.test(s[end])) end++
      const name = s.slice(i, end)
      tokens.push({ kind: 'id', name })
      i = end
      continue
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ kind: 'op', op: ch })
      i++
      continue
    }
    if (ch === '(') {
      tokens.push({ kind: 'lparen' })
      i++
      continue
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen' })
      i++
      continue
    }
    throw new Error(`Disallowed character "${ch}" in expression.`)
  }
  if (tokens.length === 0 || tokens.length > MAX_TOKENS) {
    throw new Error(`Expression complexity exceeds limit (${MAX_TOKENS} tokens).`)
  }
  return tokens
}

function parseTokens(tokens: Token[], allowedVars: Set<string>): ExprNode {
  let pos = 0

  function peek(): Token | undefined {
    return tokens[pos]
  }

  function parseAdd(depth: number): ExprNode {
    if (depth > MAX_DEPTH) throw new Error('Expression nesting too deep.')
    let left = parseMul(depth)
    while (true) {
      const t = peek()
      if (t?.kind === 'op' && (t.op === '+' || t.op === '-')) {
        pos++
        const right = parseMul(depth)
        left = { type: 'bin', op: t.op, left, right }
      } else {
        break
      }
    }
    return left
  }

  function parseMul(depth: number): ExprNode {
    let left = parseUnary(depth)
    while (true) {
      const t = peek()
      if (t?.kind === 'op' && (t.op === '*' || t.op === '/')) {
        pos++
        const right = parseUnary(depth)
        left = { type: 'bin', op: t.op, left, right }
      } else {
        break
      }
    }
    return left
  }

  function parseUnary(depth: number): ExprNode {
    if (depth > MAX_DEPTH) throw new Error('Expression nesting too deep.')
    const t = peek()
    if (t?.kind === 'op' && t.op === '+') {
      pos++
      return parseUnary(depth + 1)
    }
    if (t?.kind === 'op' && t.op === '-') {
      pos++
      return { type: 'neg', arg: parseUnary(depth + 1) }
    }
    return parsePow(depth)
  }

  function parsePow(depth: number): ExprNode {
    const base = parsePrimary(depth)
    const t = peek()
    if (t?.kind === 'op' && t.op === '^') {
      pos++
      const exp = parseUnary(depth + 1)
      let unwrapped = exp
      while (unwrapped.type === 'neg') unwrapped = unwrapped.arg
      if (unwrapped.type === 'bin' && unwrapped.op === '^') {
        throw new Error('Nested exponents are disallowed.')
      }
      if (unwrapped.type === 'num' && Math.abs(unwrapped.val) > MAX_EXP) {
        throw new Error(`Exponent must be <= ${MAX_EXP}.`)
      }
      return { type: 'bin', op: '^', left: base, right: exp }
    }
    return base
  }

  function parsePrimary(depth: number): ExprNode {
    if (depth > MAX_DEPTH) throw new Error('Expression nesting too deep.')
    const t = peek()
    if (!t) throw new Error('Unexpected end of expression.')

    if (t.kind === 'num') {
      pos++
      return { type: 'num', val: t.val }
    }

    if (t.kind === 'id') {
      pos++
      if (Object.hasOwn(CONSTANTS, t.name)) {
        return { type: 'num', val: CONSTANTS[t.name] }
      }
      if (Object.hasOwn(FUNCS, t.name)) {
        if (peek()?.kind !== 'lparen') {
          throw new Error(`Expected "(" after function ${t.name}.`)
        }
        pos++
        const arg = parseAdd(depth + 1)
        if (peek()?.kind !== 'rparen') {
          throw new Error(`Missing closing ")" for ${t.name}().`)
        }
        pos++
        return { type: 'call', fn: FUNCS[t.name], arg }
      }
      if (allowedVars.has(t.name)) {
        return { type: 'var', name: t.name }
      }
      throw new Error(`Unknown identifier "${t.name}".`)
    }

    if (t.kind === 'lparen') {
      pos++
      const inner = parseAdd(depth + 1)
      if (peek()?.kind !== 'rparen') {
        throw new Error('Missing closing ")".')
      }
      pos++
      return inner
    }

    throw new Error('Unexpected token in expression.')
  }

  const root = parseAdd(0)
  if (pos < tokens.length) {
    throw new Error('Unexpected trailing tokens in expression.')
  }
  return root
}

function evalNode(node: ExprNode, env: Record<string, number>): number {
  switch (node.type) {
    case 'num':
      return node.val
    case 'var':
      return env[node.name] ?? Number.NaN
    case 'neg':
      return -evalNode(node.arg, env)
    case 'call': {
      const a = evalNode(node.arg, env)
      if (!Number.isFinite(a)) return Number.NaN
      const r = node.fn(a)
      return Number.isFinite(r) && Math.abs(r) <= MAX_ABS ? r : Number.NaN
    }
    case 'bin': {
      const a = evalNode(node.left, env)
      const b = evalNode(node.right, env)
      if (!Number.isFinite(a) || !Number.isFinite(b)) return Number.NaN
      let r: number
      if (node.op === '+') r = a + b
      else if (node.op === '-') r = a - b
      else if (node.op === '*') r = a * b
      else if (node.op === '/') r = Math.abs(b) < 1e-9 ? Number.NaN : a / b
      else {
        if (Math.abs(b) > MAX_EXP) return Number.NaN
        if (a < 0 && Math.abs(b - Math.round(b)) > 1e-9) return Number.NaN
        r = a ** b
      }
      return Number.isFinite(r) && Math.abs(r) <= MAX_ABS ? r : Number.NaN
    }
  }
}

export interface CompiledSafeExpr {
  raw: string
  eval1d: (x: number) => number
  eval2d: (x: number, y: number) => number
  deriv1d: (x: number) => number
  grad2d: (x: number, y: number) => [number, number]
}

export function compileSafeExpr(raw: string, allowedVars: readonly string[] = ['x', 'y']): CompiledSafeExpr {
  const tokens = tokenize(raw)
  const ast = parseTokens(tokens, new Set(allowedVars))
  const eval1d = (x: number) => evalNode(ast, { x, t: x })
  const eval2d = (x: number, y: number) => evalNode(ast, { x, y })
  const deriv1d = (x: number) => {
    const h = 1e-4
    const d = (eval1d(x + h) - eval1d(x - h)) / (2 * h)
    return Number.isFinite(d) ? d : Number.NaN
  }
  const grad2d = (x: number, y: number): [number, number] => {
    const h = 1e-4
    const fx = (eval2d(x + h, y) - eval2d(x - h, y)) / (2 * h)
    const fy = (eval2d(x, y + h) - eval2d(x, y - h)) / (2 * h)
    return [Number.isFinite(fx) ? fx : 0, Number.isFinite(fy) ? fy : 0]
  }
  return { raw: raw.trim(), eval1d, eval2d, deriv1d, grad2d }
}

/** Exact 3x3 linear system solver with scale-consistent rank classification for Planes3DLab & tests. */
export interface LinearSystem3DResult {
  det: number
  rankA: number
  rankAug: number
  status: 'unique' | 'infinite' | 'inconsistent'
  solution: [number, number, number] | null
}

export function solveLinear3x3(
  A: [[number, number, number], [number, number, number], [number, number, number]],
  b: [number, number, number],
): LinearSystem3DResult {
  const [[a, b1, c], [d, e, f], [g, h, k]] = A
  const det = a * (e * k - f * h) - b1 * (d * k - f * g) + c * (d * h - e * g)

  const maxA = Math.max(...A.flat().map(Math.abs))
  const maxB = Math.max(...b.map(Math.abs))
  const tolA = Math.max(maxA * 1e-6, 1e-12)
  const tolB = Math.max(maxB * 1e-6, 1e-12)

  // Single Gauss-Jordan elimination over the 3 coefficient columns of [A | b]
  const m = A.map((row, i) => [...row, b[i]])
  let rankA = 0
  for (let col = 0; col < 3 && rankA < 3; col++) {
    let pivot = rankA
    for (let r = rankA + 1; r < 3; r++) {
      if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r
    }
    if (Math.abs(m[pivot][col]) <= tolA) continue
    ;[m[rankA], m[pivot]] = [m[pivot], m[rankA]]
    const pVal = m[rankA][col]
    for (let j = col; j < 4; j++) m[rankA][j] /= pVal
    for (let r = 0; r < 3; r++) {
      if (r === rankA) continue
      const factor = m[r][col]
      for (let j = col; j < 4; j++) m[r][j] -= factor * m[rankA][j]
    }
    rankA++
  }

  if (rankA === 3) {
    return {
      det,
      rankA: 3,
      rankAug: 3,
      status: 'unique',
      solution: [m[0][3], m[1][3], m[2][3]],
    }
  }

  let hasInconsistentRow = false
  for (let r = rankA; r < 3; r++) {
    if (Math.abs(m[r][3]) > tolB) {
      hasInconsistentRow = true
      break
    }
  }
  const rankAug = hasInconsistentRow ? rankA + 1 : rankA
  return {
    det,
    rankA,
    rankAug,
    status: hasInconsistentRow ? 'inconsistent' : 'infinite',
    solution: null,
  }
}
