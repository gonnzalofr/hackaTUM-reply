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
from visuals.templates.validation import escape_tex_text, validate_payload, validate_slug  # noqa: E402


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

    for bad_slug in ("../etc/passwd", "matrix_transform_2d-ZZZZZZZZZZZZ", "a; rm -rf /"):
        assert_raises(ValueError, lambda s=bad_slug: validate_slug(s), f"slug={bad_slug!r}")

    escaped = escape_tex_text(r"\input{x} A & B % $ # _ ^ 2WBB0 -> 5EZA0 · 3D")
    assert r"\input" not in escaped
    assert r"\&" in escaped and r"\%" in escaped and r"\$" in escaped and r"\#" in escaped
    assert r"\_" in escaped and r"\textasciicircum{}" in escaped and r"$\to$" in escaped and r"$\cdot$" in escaped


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
    test_all_example_files_validate()
    print("All Python safety, AST, and non-hardcoded edge-case tests passed.")
