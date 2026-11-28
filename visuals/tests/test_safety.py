"""Security, sandbox-validation, and edge-case tests for parameterized Manim templates."""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT))

from visuals.templates.safe_expr import (  # noqa: E402
    SafeExpression,
    SafeExpressionError,
    continuous_segments,
    safe_axis_bounds,
)
from visuals.templates.validation import (  # noqa: E402
    build_scalar_fn,
    escape_tex_text,
    payload_hash,
    validate_payload,
    validate_slug,
)


def assert_raises(exc_type: type[Exception], fn, label: str) -> None:
    try:
        fn()
    except exc_type:
        return
    raise AssertionError(f"Expected {exc_type.__name__} for case: {label}")


def test_injection_and_dos_blocked() -> None:
    malicious_exprs = [
        "__import__('os').system('id')",
        "().__class__.__base__.__subclasses__()",
        "open('/etc/passwd').read()",
        "lambda x: x",
        "[x for x in range(1000)]",
        "9**9**9",
        "x**99",
        "x + " * 40 + "1",
        r"\input{/etc/passwd}",
        "eval('1+1')",
        "sin(x, 2)",
    ]
    for bad in malicious_exprs:
        assert_raises(SafeExpressionError, lambda s=bad: SafeExpression(s), f"expr={bad!r}")

    malicious_labels = [
        r"\input{/etc/passwd}",
        r"\write18{whoami}",
        "Hello __import__('os')",
        "eval('1+1')",
        "import os",
    ]
    for bad_lbl in malicious_labels:
        assert_raises(
            ValueError,
            lambda lbl=bad_lbl: validate_payload({
                "templateId": "unit_circle_phasor",
                "params": {"title": lbl, "thetaDeg": 45},
            }),
            f"label={bad_lbl!r}",
        )

    # Ordinary English words containing substrings like "eval"/"exec"/"import" must NOT be blocked
    for ok_lbl in ("Evaluating limits at x = 0", "Executive summary of eigenvalues", "Important theorem"):
        canon_lbl = validate_payload({
            "templateId": "unit_circle_phasor",
            "params": {"title": ok_lbl, "thetaDeg": 45},
        })
        assert canon_lbl["params"]["title"] == ok_lbl

    # Non-boolean showDerivativeTrace (e.g. string "false") and non-integer order counts must fail
    assert_raises(
        ValueError,
        lambda: validate_payload({
            "templateId": "derivative_tangent",
            "params": {"fn": {"kind": "poly", "coeffs": [1, 0, 1]}, "x0": 1, "showDerivativeTrace": "false"},
        }),
        "string boolean showDerivativeTrace",
    )
    assert_raises(
        ValueError,
        lambda: validate_payload({
            "templateId": "riemann_integral",
            "params": {"fn": {"kind": "poly", "coeffs": [1, 0, 1]}, "a": 0, "b": 2, "nSteps": [4.7]},
        }),
        "float nSteps",
    )

    # Unknown keys inside fn_spec must be stripped so cache keys stay canonical
    clean_p = validate_payload({
        "templateId": "derivative_tangent",
        "params": {"fn": {"kind": "poly", "coeffs": [1, 0, 1]}, "x0": 1},
    })
    dirty_p = validate_payload({
        "templateId": "derivative_tangent",
        "params": {"fn": {"kind": "poly", "coeffs": [1, 0, 1], "cacheBuster": "junk"}, "x0": 1},
    })
    assert "cacheBuster" not in dirty_p["params"]["fn"]
    assert payload_hash(clean_p) == payload_hash(dirty_p)

    for bad_slug in ("../etc/passwd", "matrix_transform_2d-ZZZZZZZZZZZZ", "a; rm -rf /"):
        assert_raises(ValueError, lambda s=bad_slug: validate_slug(s), f"slug={bad_slug!r}")

    escaped = escape_tex_text(r"\input{x} A & B % $ # _ ^ 2WBB0 -> 5EZA0 · 3D Eigenvalue λ Δt θ α β γ π")
    assert r"\input" not in escaped
    assert r"\&" in escaped and r"\%" in escaped and r"\$" in escaped and r"\#" in escaped
    assert r"\_" in escaped and r"\textasciicircum{}" in escaped and r"$\to$" in escaped and r"$\cdot$" in escaped
    for greek_raw, greek_tex in (
        ("λ", r"$\lambda$"),
        ("Δ", r"$\Delta$"),
        ("θ", r"$\theta$"),
        ("α", r"$\alpha$"),
        ("β", r"$\beta$"),
        ("γ", r"$\gamma$"),
        ("π", r"$\pi$"),
    ):
        assert greek_raw not in escaped
        assert greek_tex in escaped


def test_non_hardcoded_edge_cases() -> None:
    # Rational function with vertical asymptote at x = 0.5
    se = SafeExpression("(x^2 - 1) / (x - 0.5)")
    assert math.isnan(se.eval1d(0.5))
    assert math.isfinite(se.eval1d(1.5))
    assert r"\frac" in se.latex and "\\" not in se.raw
    xs = [-3.0 + i * 0.05 for i in range(131)]
    ys = [se.eval1d(x) for x in xs]
    y_lo, y_hi, y_step = safe_axis_bounds(ys)
    assert y_hi - y_lo >= 1.6 and y_step > 0
    segs = continuous_segments(se.eval1d, -3.0, 3.5, y_lo, y_hi)
    assert len(segs) >= 2, f"Expected asymptote split, got {segs}"

    # Flat constant curve must not collapse axis range to 0
    lo, hi, step = safe_axis_bounds([3.0] * 50)
    assert hi - lo >= 1.6 and step > 0

    # Domain errors return NaN cleanly instead of throwing
    assert math.isnan(SafeExpression("sqrt(x)").eval1d(-4.0))
    assert math.isnan(SafeExpression("ln(x)").eval1d(0.0))
    assert math.isnan(SafeExpression("exp(100*x)").eval1d(5.0))

    # Undefined tangent point rejected at validation time
    assert_raises(
        ValueError,
        lambda: validate_payload({
            "templateId": "expr_2d_plot",
            "params": {"expr": "1 / x", "xMin": -2, "xMax": 2, "tangentAt": 0.0},
        }),
        "tangent at pole",
    )


def test_latex_emission_snapshots() -> None:
    """Verify AST-to-LaTeX handles inverse trig, unary/nested powers, subtraction, tiny floats, and negative shifts."""
    assert SafeExpression("asin(x)").latex == r"\arcsin(x)"
    assert SafeExpression("acos(x)").latex == r"\arccos(x)"
    assert SafeExpression("atan(x)").latex == r"\arctan(x)"
    assert SafeExpression("(x^2)^3").latex == r"(x^{2})^{3}"
    assert SafeExpression("(-x)^2").latex == r"(-x)^{2}"
    assert SafeExpression("-x^2").latex == r"-x^{2}"
    assert SafeExpression("x - (-1)").latex == r"x - (-1)"
    assert SafeExpression("0.00001 * x").latex == r"10^{-5}\,x"
    assert "e-" not in SafeExpression("0.000025 * x").latex

    # Negative shift renders as "- 1.2" instead of "+ -1.2"
    _, _, _, sin_tex = build_scalar_fn({"kind": "sin", "amplitude": 1.2, "frequency": 1.0, "shift": -1.2})
    assert "- 1.2" in sin_tex and "+ -" not in sin_tex


def test_plane_box_clipping_and_bsp() -> None:
    """Verify cube clipping keeps all plane vertices flush in [-B, B]^3 and splits seams cleanly."""
    try:
        import numpy as np
    except ImportError:
        return  # numpy is installed inside the Manim container; skip gracefully on minimal host Python
    from visuals.plane_box import clip_plane_to_box, plane_pair_segment_in_box, split_plane_fragments

    B = 2.0
    # Vertical plane (n_z = 0) and tilted plane must both clip strictly inside [-B, B]^3
    vert_poly = clip_plane_to_box(np.array([1.0, 1.0, 0.0]), 0.5, box_half=B)
    assert len(vert_poly) >= 3
    for v in vert_poly:
        assert all(-B - 1e-5 <= float(c) <= B + 1e-5 for c in v)

    planes = [
        (np.array([1.0, 0.5, 0.45]), 0.85),
        (np.array([-0.45, 1.0, 0.35]), 0.55),
        (np.array([0.25, -0.35, 1.0]), 0.45),
    ]
    full_poly, frags = split_plane_fragments(0, planes, box_half=B)
    assert len(full_poly) >= 3 and len(frags) >= 3
    seg = plane_pair_segment_in_box(planes[0][0], planes[0][1], planes[1][0], planes[1][1], box_half=B)
    assert seg is not None
    for end in seg:
        assert all(-B - 1e-5 <= float(c) <= B + 1e-5 for c in end)


def test_all_example_files_validate() -> None:
    examples = sorted((REPO_ROOT / "visuals" / "examples").glob("*.json"))
    assert len(examples) >= 14, f"Expected >= 14 examples, found {len(examples)}"
    for ex in examples:
        data = json.loads(ex.read_text(encoding="utf-8"))
        canon = validate_payload(data)
        assert canon["templateId"] == data["templateId"]


if __name__ == "__main__":
    test_injection_and_dos_blocked()
    test_non_hardcoded_edge_cases()
    test_latex_emission_snapshots()
    test_plane_box_clipping_and_bsp()
    test_all_example_files_validate()
    print("All Python safety, AST, LaTeX snapshot, and non-hardcoded edge-case tests passed.")
