"""Strict parameter validation, safe math evaluation, and content-addressed hashing.

Guardrails in code:
- Agents only supply bounded numeric parameters, allowlisted presets, or AST-verified expressions.
- Zero raw user/LLM strings are ever interpolated into LaTeX (`MathTex`).
- All text labels pass strict character allowlists and block control/TeX metacharacters.
- Matrix entries, intervals, grid counts, and output slugs are strictly bounded.
"""

from __future__ import annotations

import hashlib
import json
import math
import re
from typing import Any, Callable

from visuals.templates.safe_expr import SafeExpression, fmt_tex_num

# Explicitly excludes \, {, }, $, %, #, ~, &, _, backticks, and newlines to prevent injection
SAFE_TEXT_RE = re.compile(r"[^A-Za-z0-9 .,;:()+\-*/=<>^'\[\]·→αβγθλΔπ]")
FORBIDDEN_TEX_PATTERNS = re.compile(
    r"(\\input|\\include|\\write|\\openin|\\catcode|__|\b(?:import|exec|eval)\b)",
    re.IGNORECASE,
)
SLUG_RE = re.compile(r"^[a-z0-9_]+-[0-9a-f]{12}$")

TEMPLATE_CLASS_MAP: dict[str, str] = {
    "matrix_transform_2d": "ParamMatrixTransform2D",
    "eigen_2d": "ParamEigen2D",
    "orthogonal_projection_2d": "ParamOrthogonalProjection2D",
    "derivative_tangent": "ParamDerivativeTangent",
    "riemann_integral": "ParamRiemannIntegral",
    "unit_circle_phasor": "ParamUnitCirclePhasor",
    "ode_slope_field": "ParamODESlopeField",
    "surface_3d_gradient": "ParamSurface3DGradient",
    "taylor_approximation": "ParamTaylorApproximation",
    "linear_system_2d": "ParamLinearSystem2D",
    "fourier_synthesis": "ParamFourierSynthesis",
    "expr_2d_plot": "ParamExpr2DPlot",
    "linear_system_3d": "ParamLinearSystem3D",
    "bode_pole_zero": "ParamBodePoleZero",
}


def sanitize_label(value: Any, fallback: str, max_len: int = 56) -> str:
    if not isinstance(value, str):
        return fallback
    if FORBIDDEN_TEX_PATTERNS.search(value):
        raise ValueError("Label contains forbidden command or token")
    cleaned = SAFE_TEXT_RE.sub("", value).strip()
    return cleaned[:max_len] if cleaned else fallback


def finite_float(value: Any, name: str, lo: float, hi: float, default: float | None = None) -> float:
    if value is None and default is not None:
        return default
    if not isinstance(value, (int, float)) or isinstance(value, bool):
        raise ValueError(f"{name} must be a number")
    fval = float(value)
    if not math.isfinite(fval):
        raise ValueError(f"{name} must be finite")
    if fval < lo or fval > hi:
        raise ValueError(f"{name}={fval} out of safe bounds [{lo}, {hi}]")
    return fval


def strict_int(value: Any, name: str, lo: int, hi: int) -> int:
    if isinstance(value, bool):
        raise ValueError(f"{name} must be an integer")
    if isinstance(value, float):
        if not math.isfinite(value) or not value.is_integer():
            raise ValueError(f"{name} must be an integer")
        value = int(value)
    elif not isinstance(value, int):
        raise ValueError(f"{name} must be an integer")
    if value < lo or value > hi:
        raise ValueError(f"{name}={value} out of safe bounds [{lo}, {hi}]")
    return value


def parse_matrix_2x2(value: Any, name: str = "matrix") -> list[list[float]]:
    if not isinstance(value, list) or len(value) != 2:
        raise ValueError(f"{name} must be a 2x2 array [[a, b], [c, d]]")
    out: list[list[float]] = []
    for r_idx, row in enumerate(value):
        if not isinstance(row, list) or len(row) != 2:
            raise ValueError(f"{name}[{r_idx}] must have length 2")
        out.append([
            finite_float(row[0], f"{name}[{r_idx}][0]", -10.0, 10.0),
            finite_float(row[1], f"{name}[{r_idx}][1]", -10.0, 10.0),
        ])
    return out


def parse_matrix_3x3(value: Any, name: str = "matrix") -> list[list[float]]:
    if not isinstance(value, list) or len(value) != 3:
        raise ValueError(f"{name} must be a 3x3 array")
    out: list[list[float]] = []
    for r_idx, row in enumerate(value):
        if not isinstance(row, list) or len(row) != 3:
            raise ValueError(f"{name}[{r_idx}] must have length 3")
        vals = [finite_float(row[c], f"{name}[{r_idx}][{c}]", -8.0, 8.0) for c in range(3)]
        if math.sqrt(vals[0] ** 2 + vals[1] ** 2 + vals[2] ** 2) < 1e-3:
            raise ValueError(f"{name}[{r_idx}] normal vector cannot be zero")
        out.append(vals)
    return out


def parse_vec(value: Any, name: str, dim: int = 2, nonzero: bool = False, bound: float = 10.0) -> list[float]:
    if not isinstance(value, list) or len(value) != dim:
        raise ValueError(f"{name} must be a {dim}-element vector")
    out = [finite_float(value[i], f"{name}[{i}]", -bound, bound) for i in range(dim)]
    if nonzero and math.sqrt(sum(v * v for v in out)) < 1e-3:
        raise ValueError(f"{name} must be non-zero")
    return out


def _fmt_shift(shift: float) -> str:
    if abs(shift) < 1e-4:
        return ""
    return f" + {fmt_tex_num(shift)}" if shift > 0 else f" - {fmt_tex_num(abs(shift))}"


def normalize_scalar_fn_spec(spec: dict[str, Any]) -> dict[str, Any]:
    """Validate and strip unknown keys from a scalar function spec for canonical caching."""
    kind = spec.get("kind", "poly")
    if kind == "expr":
        se = SafeExpression(str(spec.get("expr", "")), allowed_vars=("x", "t"))
        return {"kind": "expr", "expr": se.raw}
    if kind == "poly":
        raw_coeffs = spec.get("coeffs", [1.0, -0.5, 0.25])
        if not isinstance(raw_coeffs, list) or not (1 <= len(raw_coeffs) <= 4):
            raise ValueError("poly coeffs must be a list of 1..4 numbers [c0, c1, c2, c3]")
        coeffs = [finite_float(c, f"coeffs[{i}]", -6.0, 6.0) for i, c in enumerate(raw_coeffs)]
        return {"kind": "poly", "coeffs": coeffs}
    if kind in ("sin", "cos"):
        return {
            "kind": kind,
            "amplitude": finite_float(spec.get("amplitude", 1.2), "amplitude", -4.0, 4.0),
            "frequency": finite_float(spec.get("frequency", 1.0), "frequency", 0.25, 4.0),
            "shift": finite_float(spec.get("shift", 1.2), "shift", -3.0, 3.0),
        }
    if kind == "exp":
        rate = finite_float(spec.get("rate", 0.5), "rate", -1.5, 1.5)
        if abs(rate) < 1e-3:
            rate = 0.5
        return {
            "kind": "exp",
            "amplitude": finite_float(spec.get("amplitude", 0.7), "amplitude", -4.0, 4.0),
            "rate": rate,
            "shift": finite_float(spec.get("shift", 0.0), "shift", -3.0, 3.0),
        }
    raise ValueError(f"Unsupported function kind: {kind!r}. Allowed: poly, sin, cos, exp, expr")


def build_scalar_fn(
    spec: dict[str, Any],
) -> tuple[Callable[[float], float], Callable[[float], float], Callable[[float, float], float], str]:
    """Return (f, df, definite_integral(a, b), safe_latex_str) from a validated function spec."""
    norm_spec = normalize_scalar_fn_spec(spec)
    kind = norm_spec["kind"]
    if kind == "expr":
        se = SafeExpression(norm_spec["expr"], allowed_vars=("x", "t"))
        return (
            se.eval1d,
            se.deriv1d,
            lambda a, b: se.integrate1d(a, b),
            f"f(x) = {se.latex}",
        )

    if kind == "poly":
        coeffs = list(norm_spec["coeffs"])
        while len(coeffs) < 4:
            coeffs.append(0.0)
        c0, c1, c2, c3 = coeffs

        def f(x: float) -> float:
            return c0 + c1 * x + c2 * x * x + c3 * x * x * x

        def df(x: float) -> float:
            return c1 + 2.0 * c2 * x + 3.0 * c3 * x * x

        def anti(x: float) -> float:
            return c0 * x + 0.5 * c1 * x * x + (c2 / 3.0) * x**3 + 0.25 * c3 * x**4

        terms: list[str] = []
        for deg, coef in ((3, c3), (2, c2), (1, c1), (0, c0)):
            if abs(coef) < 1e-4:
                continue
            sign = "-" if coef < 0 else ("+" if terms else "")
            mag = fmt_tex_num(abs(coef))
            if deg == 0:
                terms.append(f"{sign}{mag}")
            elif deg == 1:
                terms.append(f"{sign}{'' if mag == '1' else mag}x")
            else:
                terms.append(f"{sign}{'' if mag == '1' else mag}x^{deg}")
        tex = " ".join(terms) if terms else "0"
        return f, df, lambda a, b: anti(b) - anti(a), f"f(x) = {tex}"

    amp = norm_spec["amplitude"]
    shift = norm_spec["shift"]
    shift_tex = _fmt_shift(shift)

    if kind == "sin":
        freq = norm_spec["frequency"]
        anti_s = lambda x: -(amp / freq) * math.cos(freq * x) + shift * x
        return (
            lambda x: amp * math.sin(freq * x) + shift,
            lambda x: amp * freq * math.cos(freq * x),
            lambda a, b: anti_s(b) - anti_s(a),
            rf"f(x) = {fmt_tex_num(amp)}\sin({fmt_tex_num(freq)}x){shift_tex}",
        )
    if kind == "cos":
        freq = norm_spec["frequency"]
        anti_c = lambda x: (amp / freq) * math.sin(freq * x) + shift * x
        return (
            lambda x: amp * math.cos(freq * x) + shift,
            lambda x: -amp * freq * math.sin(freq * x),
            lambda a, b: anti_c(b) - anti_c(a),
            rf"f(x) = {fmt_tex_num(amp)}\cos({fmt_tex_num(freq)}x){shift_tex}",
        )
    rate = norm_spec["rate"]
    anti_e = lambda x: (amp / rate) * math.exp(rate * x) + shift * x
    return (
        lambda x: amp * math.exp(rate * x) + shift,
        lambda x: amp * rate * math.exp(rate * x),
        lambda a, b: anti_e(b) - anti_e(a),
        rf"f(x) = {fmt_tex_num(amp)}e^{{{fmt_tex_num(rate)}x}}{shift_tex}",
    )


def validate_payload(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate and normalize a template render payload into canonical form."""
    if not isinstance(payload, dict):
        raise ValueError("Payload must be a JSON object")
    tid = payload.get("templateId")
    if tid not in TEMPLATE_CLASS_MAP:
        raise ValueError(f"Unknown templateId {tid!r}. Allowed: {sorted(TEMPLATE_CLASS_MAP)}")
    params = payload.get("params")
    if not isinstance(params, dict):
        raise ValueError("params must be an object")

    title = sanitize_label(params.get("title"), tid.replace("_", " ").title())
    badge = sanitize_label(params.get("courseBadge"), "Vitruvian · Custom", max_len=28)

    if tid == "matrix_transform_2d":
        mat = parse_matrix_2x2(params.get("matrix"), "matrix")
        vec = parse_vec(params.get("vector", [1.0, 1.0]), "vector", dim=2)
        norm = {"title": title, "courseBadge": badge, "matrix": mat, "vector": vec}
    elif tid == "eigen_2d":
        mat = parse_matrix_2x2(params.get("matrix"), "matrix")
        vec = parse_vec(params.get("testVector", [1.4, 0.3]), "testVector", dim=2, nonzero=True)
        norm = {"title": title, "courseBadge": badge, "matrix": mat, "testVector": vec}
    elif tid == "orthogonal_projection_2d":
        u = parse_vec(params.get("u"), "u", dim=2, nonzero=True)
        v = parse_vec(params.get("v"), "v", dim=2, nonzero=True)
        norm = {"title": title, "courseBadge": badge, "u": u, "v": v}
    elif tid == "derivative_tangent":
        raw_fn = params.get("fn", {"kind": "poly", "coeffs": [1.0, -1.0, 0.5]})
        if not isinstance(raw_fn, dict):
            raise ValueError("fn must be an object")
        fn_spec = normalize_scalar_fn_spec(raw_fn)
        f, df, _, _ = build_scalar_fn(fn_spec)
        x0 = finite_float(params.get("x0", 1.0), "x0", -4.0, 4.0)
        if not (math.isfinite(f(x0)) and math.isfinite(df(x0))):
            raise ValueError(f"Function or derivative is undefined at x0={x0}")
        h_start = finite_float(params.get("hStart", 1.2), "hStart", 0.1, 2.5)
        x_min = finite_float(params.get("xMin", -2.5), "xMin", -8.0, 2.0)
        x_max = finite_float(params.get("xMax", 3.2), "xMax", -1.0, 8.0)
        if x_max - x_min < 1.5:
            raise ValueError("xMax - xMin must be at least 1.5")
        raw_show_df = params.get("showDerivativeTrace", True)
        if not isinstance(raw_show_df, bool):
            raise ValueError("showDerivativeTrace must be a boolean")
        norm = {
            "title": title,
            "courseBadge": badge,
            "fn": fn_spec,
            "x0": x0,
            "hStart": h_start,
            "xMin": x_min,
            "xMax": x_max,
            "showDerivativeTrace": raw_show_df,
        }
    elif tid == "riemann_integral":
        raw_fn = params.get("fn", {"kind": "poly", "coeffs": [0.5, 0.0, 0.45]})
        if not isinstance(raw_fn, dict):
            raise ValueError("fn must be an object")
        fn_spec = normalize_scalar_fn_spec(raw_fn)
        build_scalar_fn(fn_spec)
        a = finite_float(params.get("a", 0.2), "a", -6.0, 6.0)
        b = finite_float(params.get("b", 2.2), "b", -5.0, 7.0)
        if b - a < 0.4:
            raise ValueError("b must be at least a + 0.4")
        rule = params.get("rule", "center")
        if rule not in ("left", "center", "right"):
            raise ValueError("rule must be 'left', 'center', or 'right'")
        raw_steps = params.get("nSteps", [4, 8, 24])
        if not isinstance(raw_steps, list) or not (1 <= len(raw_steps) <= 4):
            raise ValueError("nSteps must have 1..4 integer counts")
        n_steps = [strict_int(n, "nSteps[]", 2, 60) for n in raw_steps]
        norm = {
            "title": title,
            "courseBadge": badge,
            "fn": fn_spec,
            "a": a,
            "b": b,
            "rule": rule,
            "nSteps": n_steps,
        }
    elif tid == "unit_circle_phasor":
        theta_deg = finite_float(params.get("thetaDeg", 90.0), "thetaDeg", -360.0, 360.0)
        radius = finite_float(params.get("radius", 1.0), "radius", 0.3, 1.4)
        norm = {"title": title, "courseBadge": badge, "thetaDeg": theta_deg, "radius": radius}
    elif tid == "ode_slope_field":
        ode_kind = params.get("odeKind", "rc_decay")
        if ode_kind not in ("rc_decay", "exponential", "logistic", "linear"):
            raise ValueError("odeKind must be rc_decay, exponential, logistic, or linear")
        k = finite_float(params.get("k", 0.8), "k", -2.5, 2.5)
        target = finite_float(params.get("target", 2.8), "target", 0.5, 4.0)
        x0 = finite_float(params.get("x0", 0.0), "x0", -1.5, 1.5)
        y0 = finite_float(params.get("y0", 0.3), "y0", -2.5, 3.5)
        norm = {
            "title": title,
            "courseBadge": badge,
            "odeKind": ode_kind,
            "k": k,
            "target": target,
            "x0": x0,
            "y0": y0,
        }
    elif tid == "surface_3d_gradient":
        surf = params.get("surface", "saddle")
        if surf not in ("gaussian", "paraboloid", "saddle", "expr"):
            raise ValueError("surface must be gaussian, paraboloid, saddle, or expr")
        x0 = finite_float(params.get("x0", 0.9), "x0", -1.6, 1.6)
        y0 = finite_float(params.get("y0", -0.7), "y0", -1.6, 1.6)
        norm = {"title": title, "courseBadge": badge, "surface": surf, "x0": x0, "y0": y0}
        if surf == "expr":
            se = SafeExpression(str(params.get("expr", "")), allowed_vars=("x", "y"))
            if not math.isfinite(se.eval2d(x0, y0)):
                raise ValueError(f"3D surface expression is undefined at ({x0}, {y0})")
            norm["expr"] = se.raw
    elif tid == "taylor_approximation":
        target_fn = params.get("targetFn", "sin")
        if target_fn not in ("sin", "cos", "exp", "ln1p"):
            raise ValueError("targetFn must be sin, cos, exp, or ln1p")
        x0 = finite_float(params.get("x0", 0.0), "x0", -1.5, 1.5)
        if target_fn == "ln1p" and x0 <= -0.7:
            raise ValueError("For ln1p, x0 must be > -0.7")
        raw_orders = params.get("orders", [1, 3, 5])
        if not isinstance(raw_orders, list) or not (1 <= len(raw_orders) <= 4):
            raise ValueError("orders must be 1..4 integers in [1, 9]")
        orders = [strict_int(n, "orders[]", 1, 9) for n in raw_orders]
        norm = {"title": title, "courseBadge": badge, "targetFn": target_fn, "x0": x0, "orders": orders}
    elif tid == "linear_system_2d":
        mat = parse_matrix_2x2(params.get("matrix"), "matrix")
        rhs = parse_vec(params.get("rhs"), "rhs", dim=2)
        norm = {"title": title, "courseBadge": badge, "matrix": mat, "rhs": rhs}
    elif tid == "fourier_synthesis":
        wave = params.get("waveform", "square")
        if wave not in ("square", "sawtooth", "triangle"):
            raise ValueError("waveform must be square, sawtooth, or triangle")
        raw_h = params.get("harmonics", [1, 3, 7, 15])
        if not isinstance(raw_h, list) or not (1 <= len(raw_h) <= 4):
            raise ValueError("harmonics must be 1..4 integers in [1, 25]")
        harmonics = [strict_int(n, "harmonics[]", 1, 25) for n in raw_h]
        norm = {"title": title, "courseBadge": badge, "waveform": wave, "harmonics": harmonics}
    elif tid == "expr_2d_plot":
        se = SafeExpression(str(params.get("expr", "")), allowed_vars=("x", "t"))
        x_min = finite_float(params.get("xMin", -4.0), "xMin", -10.0, 4.0)
        x_max = finite_float(params.get("xMax", 4.0), "xMax", -4.0, 10.0)
        if x_max - x_min < 1.0:
            raise ValueError("xMax - xMin must be >= 1.0")
        norm = {"title": title, "courseBadge": badge, "expr": se.raw, "xMin": x_min, "xMax": x_max}
        if params.get("tangentAt") is not None:
            tx = finite_float(params.get("tangentAt"), "tangentAt", x_min, x_max)
            if not math.isfinite(se.eval1d(tx)):
                raise ValueError(f"Expression undefined at tangentAt={tx}")
            norm["tangentAt"] = tx
        if params.get("shadeRange") is not None:
            sr = params.get("shadeRange")
            if not isinstance(sr, list) or len(sr) != 2:
                raise ValueError("shadeRange must be [a, b]")
            sa = finite_float(sr[0], "shadeRange[0]", x_min, x_max)
            sb = finite_float(sr[1], "shadeRange[1]", x_min, x_max)
            if sb <= sa:
                raise ValueError("shadeRange must satisfy a < b")
            norm["shadeRange"] = [sa, sb]
    elif tid == "linear_system_3d":
        mat3 = parse_matrix_3x3(params.get("matrix"), "matrix")
        rhs3 = parse_vec(params.get("rhs"), "rhs", dim=3, bound=8.0)
        norm = {"title": title, "courseBadge": badge, "matrix": mat3, "rhs": rhs3}
    else:  # bode_pole_zero
        order = strict_int(params.get("order", 2), "order", 1, 2)
        wn = finite_float(params.get("wn", 10.0), "wn", 0.5, 500.0)
        zeta = finite_float(params.get("zeta", 0.25), "zeta", 0.05, 3.0)
        gain = finite_float(params.get("gain", 1.0), "gain", 0.1, 20.0)
        norm = {"title": title, "courseBadge": badge, "order": order, "wn": wn, "zeta": zeta, "gain": gain}

    return {"templateId": tid, "params": norm}


def payload_hash(canonical_payload: dict[str, Any]) -> str:
    blob = json.dumps(canonical_payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(blob).hexdigest()[:12]


def validate_slug(slug: str) -> str:
    if not SLUG_RE.match(slug):
        raise ValueError(f"Unsafe artifact slug: {slug!r}")
    return slug


_TEX_ESCAPE_MAP = {
    "&": r"\&",
    "%": r"\%",
    "$": r"\$",
    "#": r"\#",
    "_": r"\_",
    "{": r"\{",
    "}": r"\}",
    "~": r"\textasciitilde{}",
    "^": r"\textasciicircum{}",
    "<": r"$<$",
    ">": r"$>$",
    "α": r"$\alpha$",
    "β": r"$\beta$",
    "γ": r"$\gamma$",
    "θ": r"$\theta$",
    "λ": r"$\lambda$",
    "Δ": r"$\Delta$",
    "π": r"$\pi$",
}


def escape_tex_text(raw: str) -> str:
    """Safely escape arbitrary display text for LaTeX Tex(...) with zero injection risk."""
    s = "".join(ch for ch in raw if ch != "\\" and ord(ch) >= 32)
    out: list[str] = []
    i = 0
    while i < len(s):
        if s[i : i + 2] == "->":
            out.append(r"$\to$")
            i += 2
            continue
        ch = s[i]
        if ch == "·":
            out.append(r"$\cdot$")
        elif ch == "→":
            out.append(r"$\to$")
        elif ch in _TEX_ESCAPE_MAP:
            out.append(_TEX_ESCAPE_MAP[ch])
        else:
            out.append(ch)
        i += 1
    return "".join(out).strip() or "Visual"
