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
      const val = Number(s.slice(i, end))
      if (!Number.isFinite(val) || Math.abs(val) > 1e4) {
        throw new Error(`Invalid or out-of-bounds number "${s.slice(i, end)}".`)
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
      if (exp.type === 'bin' && exp.op === '^') {
        throw new Error('Nested exponents are disallowed.')
      }
      if (exp.type === 'num' && Math.abs(exp.val) > MAX_EXP) {
        throw new Error(`Exponent must be <= ${MAX_EXP}.`)
      }
      if (exp.type === 'neg' && exp.arg.type === 'num' && Math.abs(exp.arg.val) > MAX_EXP) {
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

/** Exact 3x3 linear system solver with rank classification for Planes3DLab & tests. */
export interface LinearSystem3DResult {
  det: number
  rankA: number
  rankAug: number
  status: 'unique' | 'infinite' | 'inconsistent'
  solution: [number, number, number] | null
}

function matrixRank(rows: number[][], tol = 1e-5): number {
  const m = rows.map((r) => [...r])
  const nRows = m.length
  const nCols = m[0]?.length ?? 0
  let rank = 0
  for (let col = 0; col < nCols && rank < nRows; col++) {
    let pivot = rank
    for (let r = rank + 1; r < nRows; r++) {
      if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r
    }
    if (Math.abs(m[pivot][col]) < tol) continue
    ;[m[rank], m[pivot]] = [m[pivot], m[rank]]
    const pVal = m[rank][col]
    for (let c = col; c < nCols; c++) m[rank][c] /= pVal
    for (let r = 0; r < nRows; r++) {
      if (r === rank) continue
      const f = m[r][col]
      for (let c = col; c < nCols; c++) m[r][c] -= f * m[rank][c]
    }
    rank++
  }
  return rank
}

export function solveLinear3x3(
  A: [[number, number, number], [number, number, number], [number, number, number]],
  b: [number, number, number],
): LinearSystem3DResult {
  const [[a, b1, c], [d, e, f], [g, h, k]] = A
  const det = a * (e * k - f * h) - b1 * (d * k - f * g) + c * (d * h - e * g)
  const rankA = matrixRank(A)
  const rankAug = matrixRank(A.map((row, i) => [...row, b[i]]))

  if (Math.abs(det) >= 1e-5) {
    // Cramer's rule (exact for 3x3)
    const detX = b[0] * (e * k - f * h) - b1 * (b[1] * k - f * b[2]) + c * (b[1] * h - e * b[2])
    const detY = a * (b[1] * k - f * b[2]) - b[0] * (d * k - f * g) + c * (d * b[2] - b[1] * g)
    const detZ = a * (e * b[2] - b[1] * h) - b1 * (d * b[2] - b[1] * g) + b[0] * (d * h - e * g)
    return {
      det,
      rankA: 3,
      rankAug: 3,
      status: 'unique',
      solution: [detX / det, detY / det, detZ / det],
    }
  }

  return {
    det,
    rankA,
    rankAug,
    status: rankA === rankAug ? 'infinite' : 'inconsistent',
    solution: null,
  }
}
