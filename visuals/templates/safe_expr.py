"""Safe mathematical expression parser, evaluator, and LaTeX emitter.

Replaces hardcoded function presets with an AST-validated math evaluator that:
- Never calls eval() or exec() on untrusted strings.
- Strictly allowlists numeric constants, arithmetic ops, and safe math functions.
- Enforces expression length, AST node count, tree depth, and exponent caps to block DoS.
- Synthesizes clean LaTeX purely from validated AST nodes (zero raw LLM strings in TeX).
- Handles singularities / asymptotes / flat functions cleanly via segment splitting and safe bounds.
"""

from __future__ import annotations

import ast
import math
from typing import Callable

MAX_EXPR_LEN = 100
MAX_AST_NODES = 42
MAX_AST_DEPTH = 10
MAX_EXPONENT = 8.0
MAX_ABS_VALUE = 1e6

CONSTANTS: dict[str, float] = {
    "pi": math.pi,
    "e": math.e,
    "tau": math.tau,
}


def _safe_ln(x: float) -> float:
    return math.log(x) if x > 1e-9 else math.nan


def _safe_log10(x: float) -> float:
    return math.log10(x) if x > 1e-9 else math.nan


def _safe_sqrt(x: float) -> float:
    return math.sqrt(x) if x >= 0.0 else math.nan


def _safe_exp(x: float) -> float:
    if x > 20.0:
        return math.nan
    if x < -40.0:
        return 0.0
    return math.exp(x)


def _safe_tan(x: float) -> float:
    c = math.cos(x)
    if abs(c) < 1e-4:
        return math.nan
    return math.sin(x) / c


def _safe_asin(x: float) -> float:
    return math.asin(x) if -1.0 <= x <= 1.0 else math.nan


def _safe_acos(x: float) -> float:
    return math.acos(x) if -1.0 <= x <= 1.0 else math.nan


SAFE_FUNCS: dict[str, Callable[[float], float]] = {
    "sin": math.sin,
    "cos": math.cos,
    "tan": _safe_tan,
    "asin": _safe_asin,
    "acos": _safe_acos,
    "atan": math.atan,
    "sinh": lambda x: math.sinh(x) if abs(x) < 18.0 else math.nan,
    "cosh": lambda x: math.cosh(x) if abs(x) < 18.0 else math.nan,
    "tanh": math.tanh,
    "exp": _safe_exp,
    "ln": _safe_ln,
    "log": _safe_ln,
    "log10": _safe_log10,
    "sqrt": _safe_sqrt,
    "abs": abs,
}


class SafeExpressionError(ValueError):
    """Raised when an expression violates safety, syntax, or complexity rules."""


def _validate_ast(node: ast.AST, allowed_vars: set[str], depth: int = 0) -> int:
    if depth > MAX_AST_DEPTH:
        raise SafeExpressionError(f"Expression nesting depth exceeds limit ({MAX_AST_DEPTH})")

    if isinstance(node, ast.Expression):
        return 1 + _validate_ast(node.body, allowed_vars, depth)

    if isinstance(node, ast.Constant):
        if isinstance(node.value, bool) or not isinstance(node.value, (int, float)):
            raise SafeExpressionError("Only numeric constants are allowed")
        val = float(node.value)
        if not math.isfinite(val) or abs(val) > 1e4:
            raise SafeExpressionError("Numeric constant out of bounds")
        return 1

    if isinstance(node, ast.Name):
        if node.id in allowed_vars or node.id in CONSTANTS:
            return 1
        raise SafeExpressionError(f"Unknown identifier {node.id!r}")

    if isinstance(node, ast.UnaryOp):
        if not isinstance(node.op, (ast.UAdd, ast.USub)):
            raise SafeExpressionError("Unsupported unary operator")
        return 1 + _validate_ast(node.operand, allowed_vars, depth + 1)

    if isinstance(node, ast.BinOp):
        if not isinstance(node.op, (ast.Add, ast.Sub, ast.Mult, ast.Div, ast.Pow)):
            raise SafeExpressionError("Unsupported binary operator")
        if isinstance(node.op, ast.Pow):
            # Prevent nested exponents (e.g. 9**9**9, x**-2**3) and huge literal exponents (e.g. x**-9)
            rhs = node.right
            while isinstance(rhs, ast.UnaryOp) and isinstance(rhs.op, (ast.UAdd, ast.USub)):
                rhs = rhs.operand
            if isinstance(rhs, ast.BinOp) and isinstance(rhs.op, ast.Pow):
                raise SafeExpressionError("Nested exponents are disallowed")
            if isinstance(rhs, ast.Constant) and isinstance(rhs.value, (int, float)) and not isinstance(rhs.value, bool):
                if abs(float(rhs.value)) > MAX_EXPONENT:
                    raise SafeExpressionError(f"Exponent magnitude must be <= {MAX_EXPONENT}")
            left_n = _validate_ast(node.left, allowed_vars, depth + 1)
            right_n = _validate_ast(node.right, allowed_vars, depth + 1)
            return 1 + left_n + right_n
        # Match TypeScript parser: flat left-associative + / - / * / / chains do not increase nesting depth
        is_add = isinstance(node.op, (ast.Add, ast.Sub))
        left_same_or_higher = isinstance(node.left, ast.BinOp) and (
            isinstance(node.left.op, (ast.Add, ast.Sub, ast.Mult, ast.Div))
            if is_add
            else isinstance(node.left.op, (ast.Mult, ast.Div))
        )
        right_higher = (
            is_add
            and isinstance(node.right, ast.BinOp)
            and isinstance(node.right.op, (ast.Mult, ast.Div))
        )
        left_depth = depth if left_same_or_higher else depth + 1
        right_depth = depth if right_higher else depth + 1
        left_n = _validate_ast(node.left, allowed_vars, left_depth)
        right_n = _validate_ast(node.right, allowed_vars, right_depth)
        return 1 + left_n + right_n

    if isinstance(node, ast.Call):
        if not isinstance(node.func, ast.Name) or node.func.id not in SAFE_FUNCS:
            raise SafeExpressionError("Only allowlisted 1-argument math functions are permitted")
        if node.keywords or len(node.args) != 1:
            raise SafeExpressionError(f"{node.func.id}() takes exactly 1 positional argument")
        return 1 + _validate_ast(node.args[0], allowed_vars, depth + 1)

    raise SafeExpressionError(f"Disallowed expression construct: {type(node).__name__}")


def _eval_node(node: ast.AST, env: dict[str, float]) -> float:
    if isinstance(node, ast.Expression):
        return _eval_node(node.body, env)
    if isinstance(node, ast.Constant):
        return float(node.value)  # type: ignore[arg-type]
    if isinstance(node, ast.Name):
        if node.id in env:
            return env[node.id]
        return CONSTANTS[node.id]
    if isinstance(node, ast.UnaryOp):
        val = _eval_node(node.operand, env)
        return val if isinstance(node.op, ast.UAdd) else -val
    if isinstance(node, ast.BinOp):
        a = _eval_node(node.left, env)
        b = _eval_node(node.right, env)
        if not (math.isfinite(a) and math.isfinite(b)):
            return math.nan
        if isinstance(node.op, ast.Add):
            res = a + b
        elif isinstance(node.op, ast.Sub):
            res = a - b
        elif isinstance(node.op, ast.Mult):
            res = a * b
        elif isinstance(node.op, ast.Div):
            if abs(b) < 1e-9:
                return math.nan
            res = a / b
        else:  # Pow
            if abs(b) > MAX_EXPONENT:
                return math.nan
            if a < 0 and abs(b - round(b)) > 1e-9:
                return math.nan
            try:
                res = math.pow(a, b)
            except (ValueError, OverflowError):
                return math.nan
        return res if math.isfinite(res) and abs(res) <= MAX_ABS_VALUE else math.nan
    if isinstance(node, ast.Call):
        arg = _eval_node(node.args[0], env)
        if not math.isfinite(arg):
            return math.nan
        fn = SAFE_FUNCS[node.func.id]  # type: ignore[attr-defined]
        try:
            res = fn(arg)
        except (ValueError, OverflowError):
            return math.nan
        return res if math.isfinite(res) and abs(res) <= MAX_ABS_VALUE else math.nan
    return math.nan


_LATEX_FUNC_NAMES: dict[str, str] = {
    "sin": r"\sin",
    "cos": r"\cos",
    "tan": r"\tan",
    "asin": r"\arcsin",
    "acos": r"\arccos",
    "atan": r"\arctan",
    "sinh": r"\sinh",
    "cosh": r"\cosh",
    "tanh": r"\tanh",
}


def fmt_tex_num(val: float, sig: int = 2) -> str:
    """Format finite floats for MathTex without raw scientific notation like 1e-05 or 1.2e+02."""
    if not math.isfinite(val):
        return r"\text{undef}"
    if abs(val) < 1e-12:
        return "0"
    if abs(val - round(val)) < 1e-9 and abs(val) < 1e6:
        return str(int(round(val)))
    if 1e-4 <= abs(val) < 1e4:
        s = f"{val:.{sig}g}"
        if "e" not in s and "E" not in s:
            return s
        return f"{val:.{sig}f}".rstrip("0").rstrip(".")
    mant_str, exp_str = f"{val:.{sig}e}".split("e")
    exp_int = int(exp_str)
    mant_clean = f"{float(mant_str):.{sig}f}".rstrip("0").rstrip(".")
    if mant_clean == "1":
        return rf"10^{{{exp_int}}}"
    if mant_clean == "-1":
        return rf"-10^{{{exp_int}}}"
    return rf"{mant_clean}\times 10^{{{exp_int}}}"


def _fmt_latex_num(val: float) -> str:
    """Format finite floats for LaTeX without emitting raw scientific notation like 1e-05."""
    if abs(val) < 1e-12:
        return "0"
    if abs(val - round(val)) < 1e-9 and abs(val) < 1e6:
        return str(int(round(val)))
    if 1e-4 <= abs(val) < 1e4:
        return f"{val:.4f}".rstrip("0").rstrip(".")
    mant_str, exp_str = f"{val:.3e}".split("e")
    exp_int = int(exp_str)
    mant_clean = f"{float(mant_str):.3f}".rstrip("0").rstrip(".")
    if mant_clean == "1":
        return rf"10^{{{exp_int}}}"
    if mant_clean == "-1":
        return rf"-10^{{{exp_int}}}"
    return rf"{mant_clean}\times 10^{{{exp_int}}}"


def _ast_to_latex(node: ast.AST, parent_prec: int = 0) -> str:
    """Emit safe LaTeX strictly from validated AST nodes (never interpolates raw text)."""
    if isinstance(node, ast.Expression):
        return _ast_to_latex(node.body, 0)
    if isinstance(node, ast.Constant):
        val = float(node.value)  # type: ignore[arg-type]
        s = _fmt_latex_num(val)
        return f"({s})" if val < 0 and parent_prec >= 2 else s
    if isinstance(node, ast.Name):
        if node.id == "pi":
            return r"\pi"
        if node.id == "tau":
            return r"2\pi"
        return node.id
    if isinstance(node, ast.UnaryOp):
        inner = _ast_to_latex(node.operand, 3)
        if isinstance(node.op, ast.UAdd):
            return inner
        s = f"-{inner}"
        return f"({s})" if parent_prec >= 2 else s
    if isinstance(node, ast.BinOp):
        if isinstance(node.op, ast.Add):
            r_prec = 2 if isinstance(node.right, ast.UnaryOp) else 1
            s = f"{_ast_to_latex(node.left, 1)} + {_ast_to_latex(node.right, r_prec)}"
            return f"({s})" if parent_prec > 1 else s
        if isinstance(node.op, ast.Sub):
            s = f"{_ast_to_latex(node.left, 1)} - {_ast_to_latex(node.right, 2)}"
            return f"({s})" if parent_prec > 1 else s
        if isinstance(node.op, ast.Mult):
            l_tex = _ast_to_latex(node.left, 2)
            r_tex = _ast_to_latex(node.right, 2)
            sep = r"\cdot " if (r_tex[0].isdigit() if r_tex else False) else r"\,"
            s = f"{l_tex}{sep}{r_tex}"
            return f"({s})" if parent_prec > 2 else s
        if isinstance(node.op, ast.Div):
            frac = rf"\frac{{{_ast_to_latex(node.left, 0)}}}{{{_ast_to_latex(node.right, 0)}}}"
            return rf"\left({frac}\right)" if parent_prec >= 4 else frac
        # Pow: parent_prec=4 wraps unary bases like (-x)^2 and nested bases like (x^2)^3
        base = _ast_to_latex(node.left, 4)
        exp = _ast_to_latex(node.right, 0)
        s = rf"{base}^{{{exp}}}"
        return f"({s})" if parent_prec >= 4 else s
    if isinstance(node, ast.Call):
        name = node.func.id  # type: ignore[attr-defined]
        inner = _ast_to_latex(node.args[0], 0)
        if name == "sqrt":
            return rf"\sqrt{{{inner}}}"
        if name == "abs":
            return rf"\left|{inner}\right|"
        if name == "exp":
            s = rf"e^{{{inner}}}"
            return f"({s})" if parent_prec >= 4 else s
        if name in ("ln", "log"):
            return rf"\ln({inner})"
        if name == "log10":
            return rf"\log_{{10}}({inner})"
        cmd = _LATEX_FUNC_NAMES.get(name, rf"\operatorname{{{name}}}")
        return rf"{cmd}({inner})"
    return ""


class SafeExpression:
    """Validated, callable mathematical expression with safe LaTeX rendering."""

    def __init__(self, raw_expr: str, allowed_vars: tuple[str, ...] = ("x",)) -> None:
        if not isinstance(raw_expr, str):
            raise SafeExpressionError("Expression must be a string")
        cleaned = raw_expr.strip().replace("^", "**")
        if not cleaned or len(cleaned) > MAX_EXPR_LEN:
            raise SafeExpressionError(f"Expression length must be 1..{MAX_EXPR_LEN} characters")
        if "__" in cleaned or "\\" in cleaned:
            raise SafeExpressionError("Disallowed token in expression")
        try:
            tree = ast.parse(cleaned, mode="eval")
        except SyntaxError as exc:
            raise SafeExpressionError(f"Invalid math syntax: {exc.msg}") from exc
        nodes = _validate_ast(tree, set(allowed_vars))
        if nodes > MAX_AST_NODES:
            raise SafeExpressionError(f"Expression too complex ({nodes} > {MAX_AST_NODES} AST nodes)")
        self._tree = tree
        self.raw = raw_expr.strip()
        self.latex = _ast_to_latex(tree)

    def eval1d(self, x: float) -> float:
        return _eval_node(self._tree, {"x": x, "t": x})

    def eval2d(self, x: float, y: float) -> float:
        return _eval_node(self._tree, {"x": x, "y": y})

    def deriv1d(self, x: float, h: float = 1e-4) -> float:
        y1 = self.eval1d(x + h)
        y0 = self.eval1d(x - h)
        if not (math.isfinite(y1) and math.isfinite(y0)):
            return math.nan
        return (y1 - y0) / (2.0 * h)

    def grad2d(self, x: float, y: float, h: float = 1e-4) -> tuple[float, float]:
        fx = (self.eval2d(x + h, y) - self.eval2d(x - h, y)) / (2.0 * h)
        fy = (self.eval2d(x, y + h) - self.eval2d(x, y - h)) / (2.0 * h)
        return (fx if math.isfinite(fx) else 0.0, fy if math.isfinite(fy) else 0.0)

    def integrate1d(self, a: float, b: float, steps: int = 200) -> float:
        """Composite Simpson integration skipping NaN singularities gracefully."""
        n = steps if steps % 2 == 0 else steps + 1
        dx = (b - a) / n
        total = 0.0
        for i in range(0, n, 2):
            x0 = a + i * dx
            x1 = x0 + dx
            x2 = x0 + 2 * dx
            y0, y1, y2 = self.eval1d(x0), self.eval1d(x1), self.eval1d(x2)
            if math.isfinite(y0) and math.isfinite(y1) and math.isfinite(y2):
                total += (dx / 3.0) * (y0 + 4.0 * y1 + y2)
        return total


def safe_axis_bounds(
    values: list[float],
    min_span: float = 1.6,
    clamp_abs: float = 25.0,
    pad_ratio: float = 0.16,
) -> tuple[float, float, float]:
    """Compute crash-proof (y_min, y_max, y_step) even for flat, huge, or NaN-heavy curves."""
    finite = [v for v in values if math.isfinite(v) and abs(v) <= clamp_abs]
    if not finite:
        return (-2.0, 2.0, 1.0)
    finite.sort()
    # Trim extreme 3% tails so vertical asymptotes don't flatten the interesting region
    lo_idx = int(len(finite) * 0.03)
    hi_idx = max(lo_idx, int(len(finite) * 0.97) - 1)
    lo = finite[lo_idx]
    hi = finite[hi_idx]
    span = hi - lo
    if span < min_span:
        mid = 0.5 * (lo + hi)
        lo = mid - 0.5 * min_span
        hi = mid + 0.5 * min_span
        span = min_span
    pad = span * pad_ratio
    y_lo = lo - pad
    y_hi = hi + pad
    raw_step = (y_hi - y_lo) / 4.5
    mag = 10 ** math.floor(math.log10(max(raw_step, 1e-6)))
    nice = min((1, 2, 2.5, 5, 10), key=lambda m: abs(m * mag - raw_step)) * mag
    return (round(y_lo, 3), round(y_hi, 3), round(max(nice, 0.2), 3))


def continuous_segments(
    fn: Callable[[float], float],
    x_min: float,
    x_max: float,
    y_lo: float,
    y_hi: float,
    samples: int = 240,
) -> list[tuple[float, float]]:
    """Split [x_min, x_max] into continuous finite intervals free of asymptotes or huge jumps."""
    xs = [x_min + (i / samples) * (x_max - x_min) for i in range(samples + 1)]
    ys = [fn(x) for x in xs]
    jump_limit = (y_hi - y_lo) * 0.55

    segments: list[tuple[float, float]] = []
    seg_start: float | None = None
    prev_y: float | None = None

    for i, (x, y) in enumerate(zip(xs, ys)):
        valid = math.isfinite(y) and (y_lo - 0.5 <= y <= y_hi + 0.5)
        discontinuous = valid and prev_y is not None and abs(y - prev_y) > jump_limit
        if valid and not discontinuous:
            if seg_start is None:
                seg_start = x
            prev_y = y
        else:
            if seg_start is not None and i > 0 and xs[i - 1] - seg_start > (x_max - x_min) * 0.015:
                segments.append((seg_start, xs[i - 1]))
            seg_start = x if valid else None
            prev_y = y if valid else None

    if seg_start is not None and xs[-1] - seg_start > (x_max - x_min) * 0.015:
        segments.append((seg_start, xs[-1]))
    return segments
