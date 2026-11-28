"""Parameterized Manim Community scenes (3Blue1Brown-inspired style) driven purely by validated JSON params.

The AI agent NEVER writes Manim code—it selects one of these 14 templates and passes
numeric values via `VITRUVIAN_PARAMS_FILE`. Each scene auto-computes exact math
results (determinant, eigenvalues, projection error, integral, RK4 trajectory) and
saves a structured `computedMath` JSON summary for the agent's follow-up explanation.
"""

from __future__ import annotations

import json
import math
import os
from pathlib import Path
from typing import Any

import numpy as np
from manim import *  # noqa: F403

from visuals.plane_box import cube_edges, plane_pair_segment_in_box, split_plane_fragments
from visuals.templates.safe_expr import SafeExpression, continuous_segments, safe_axis_bounds
from visuals.templates.validation import build_scalar_fn, validate_payload
from visuals.theme import (
    AXIS_COLOR,
    BLUE_3B1B,
    BLUE_DEEP,
    CORAL_3B1B,
    EMERALD_3B1B,
    GOLD_3B1B,
    GRID_MUTED,
    GRID_SUBTLE,
    SURFACE_COLOR,
    TEAL_3B1B,
    TEXT_LIGHT,
    TEXT_MUTED,
    VIOLET_3B1B,
    add_glow,
    apply_theme,
    make_axes,
    make_backdrop_grid,
    make_colored_matrix_2x2,
    make_floating_plate,
    make_formula_pill,
    make_header,
    make_hud_panel,
    make_tex_label,
)


def load_params() -> dict[str, Any]:
    path = Path(os.environ["VITRUVIAN_PARAMS_FILE"])
    raw = json.loads(path.read_text(encoding="utf-8"))
    return validate_payload(raw)["params"]


def write_computed_math(data: dict[str, Any]) -> None:
    out_path = os.environ.get("VITRUVIAN_META_OUT")
    if out_path:
        Path(out_path).write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


class ParamMatrixTransform2D(Scene):
    def construct(self) -> None:
        apply_theme(self)
        p = load_params()
        M = np.array(p["matrix"], dtype=float)
        v = np.array(p["vector"], dtype=float)
        Av = M @ v
        det = float(np.linalg.det(M))
        rank = int(np.linalg.matrix_rank(M, tol=1e-3))

        header = make_header(p["courseBadge"], p["title"])
        self.play(FadeIn(header, shift=DOWN * 0.12), run_time=0.5)

        max_coord = max(2.8, float(np.max(np.abs(np.vstack([M[:, 0], M[:, 1], M[:, 0] + M[:, 1], v, Av])))) + 0.8)
        scale = min(0.95, 2.7 / max_coord)
        center = np.array([-1.65, -0.35, 0.0])

        def to_pt(xy: np.ndarray) -> np.ndarray:
            return center + np.array([xy[0] * scale, xy[1] * scale, 0.0])

        span = int(math.ceil(max_coord)) + 1
        ghost = NumberPlane(
            x_range=[-span, span, 1],
            y_range=[-span, span, 1],
            x_length=2 * span * scale,
            y_length=2 * span * scale,
            background_line_style={"stroke_color": GRID_MUTED, "stroke_width": 1.1, "stroke_opacity": 0.65},
            axis_config={"stroke_color": GRID_SUBTLE, "stroke_width": 1.4},
        ).move_to(center)
        active = NumberPlane(
            x_range=[-span, span, 1],
            y_range=[-span, span, 1],
            x_length=2 * span * scale,
            y_length=2 * span * scale,
            background_line_style={"stroke_color": BLUE_3B1B, "stroke_width": 1.4, "stroke_opacity": 0.55},
            axis_config={"stroke_color": BLUE_3B1B, "stroke_width": 2.0},
        ).move_to(center)

        t = ValueTracker(0.0)
        I2 = np.eye(2)
        cur = lambda: (1.0 - t.get_value()) * I2 + t.get_value() * M

        poly = always_redraw(
            lambda: Polygon(
                to_pt(np.zeros(2)),
                to_pt(cur() @ np.array([1.0, 0.0])),
                to_pt(cur() @ np.array([1.0, 1.0])),
                to_pt(cur() @ np.array([0.0, 1.0])),
                fill_color=CORAL_3B1B if np.linalg.det(cur()) < 0 else GOLD_3B1B,
                fill_opacity=0.32,
                stroke_color=CORAL_3B1B if np.linalg.det(cur()) < 0 else GOLD_3B1B,
                stroke_width=2.2,
            )
        )
        i_arr = always_redraw(lambda: Arrow(to_pt(np.zeros(2)), to_pt(cur() @ np.array([1.0, 0.0])), buff=0, color=TEAL_3B1B, stroke_width=4.6))
        j_arr = always_redraw(lambda: Arrow(to_pt(np.zeros(2)), to_pt(cur() @ np.array([0.0, 1.0])), buff=0, color=CORAL_3B1B, stroke_width=4.6))
        v_arr = always_redraw(lambda: Arrow(to_pt(np.zeros(2)), to_pt(cur() @ v), buff=0, color=VIOLET_3B1B, stroke_width=4.0))

        card = make_hud_panel(4.3, 4.9).move_to(np.array([4.6, -0.35, 0.0]))
        a, b = M[0]
        c, d = M[1]
        mat_tex = make_colored_matrix_2x2(float(a), float(b), float(c), float(d), label="A", font_size=30).move_to(
            card.get_top() + DOWN * 0.85
        )
        vec_tex = MathTex(rf"A\begin{{bmatrix}}{v[0]:.2g}\\{v[1]:.2g}\end{{bmatrix}} = \begin{{bmatrix}}{Av[0]:.2g}\\{Av[1]:.2g}\end{{bmatrix}}", font_size=24, color=VIOLET_3B1B).next_to(
            mat_tex, DOWN, buff=0.36
        )
        det_lbl = MathTex(r"\det(M) =", font_size=28, color=GOLD_3B1B)
        det_num = DecimalNumber(1.0, num_decimal_places=2, font_size=28, color=GOLD_3B1B)
        det_num.add_updater(lambda m: m.set_value(float(np.linalg.det(cur()))))
        det_row = VGroup(det_lbl, det_num).arrange(RIGHT, buff=0.14).next_to(vec_tex, DOWN, buff=0.45)
        verdict = make_formula_pill(
            r"\text{Singular (rank }" + str(rank) + r"\text{)}" if abs(det) < 1e-3 else rf"\text{{Area}} = {abs(det):.2f}\times",
            accent=CORAL_3B1B if abs(det) < 1e-3 else EMERALD_3B1B,
            font_size=24,
        ).move_to(card.get_bottom() + UP * 0.72)

        self.play(FadeIn(ghost, active, card, mat_tex, det_row), run_time=0.9)
        self.add(poly, i_arr, j_arr, v_arr)
        self.play(ApplyMatrix(M, active, about_point=center), t.animate.set_value(1.0), run_time=3.2, rate_func=smooth)
        self.play(FadeIn(vec_tex, verdict), run_time=0.7)
        self.wait(1.6)

        write_computed_math({
            "matrix": M.tolist(),
            "vector": v.tolist(),
            "imageVector": [round(float(x), 4) for x in Av],
            "determinant": round(det, 4),
            "rank": rank,
            "invertible": abs(det) >= 1e-3,
        })


class ParamEigen2D(Scene):
    def construct(self) -> None:
        apply_theme(self)
        p = load_params()
        A = np.array(p["matrix"], dtype=float)
        v_test = np.array(p["testVector"], dtype=float)
        v_test = v_test / np.linalg.norm(v_test) * 1.35

        eigvals, eigvecs = np.linalg.eig(A)
        real_pairs: list[tuple[float, np.ndarray]] = []
        for idx in range(2):
            if abs(eigvals[idx].imag) < 1e-4:
                lam = float(eigvals[idx].real)
                vec = np.array(eigvecs[:, idx].real, dtype=float)
                norm = np.linalg.norm(vec)
                if norm > 1e-6:
                    vec = vec / norm
                    if not any(abs(np.dot(vec, prev_v)) > 0.995 for _, prev_v in real_pairs):
                        real_pairs.append((lam, vec))

        header = make_header(p["courseBadge"], p["title"])
        self.play(FadeIn(header, shift=DOWN * 0.12), run_time=0.5)

        max_len = max(2.6, float(np.linalg.norm(A @ v_test)), *[abs(lam) * 1.2 for lam, _ in real_pairs], 2.0)
        scale = min(0.85, 2.55 / max_len)
        center = np.array([-1.7, -0.35, 0.0])
        to_pt = lambda xy: center + np.array([xy[0] * scale, xy[1] * scale, 0.0])

        span = int(math.ceil(max_len)) + 1
        plane = NumberPlane(
            x_range=[-span, span, 1], y_range=[-span, span, 1],
            x_length=2 * span * scale, y_length=2 * span * scale,
            background_line_style={"stroke_color": GRID_MUTED, "stroke_width": 1.1, "stroke_opacity": 0.7},
            axis_config={"stroke_color": GRID_SUBTLE, "stroke_width": 1.5},
        ).move_to(center)

        card = make_hud_panel(4.4, 4.9).move_to(np.array([4.55, -0.35, 0.0]))
        a, b = A[0]
        c, d = A[1]
        eq = MathTex(r"A\mathbf{v} = \lambda\mathbf{v}", font_size=34, color=GOLD_3B1B).move_to(card.get_top() + DOWN * 0.65)
        mat_tex = make_colored_matrix_2x2(float(a), float(b), float(c), float(d), label="A", font_size=26).next_to(
            eq, DOWN, buff=0.3
        )
        self.play(FadeIn(plane, card, eq, mat_tex), run_time=0.9)

        t = ValueTracker(0.0)
        interp = lambda vec: (1.0 - t.get_value()) * vec + t.get_value() * (A @ vec)

        off_span = DashedLine(to_pt(-2.0 * v_test), to_pt(2.0 * v_test), color=CORAL_3B1B, stroke_width=1.5, stroke_opacity=0.55)
        off_arr = always_redraw(lambda: Arrow(to_pt(np.zeros(2)), to_pt(interp(v_test)), buff=0, color=CORAL_3B1B, stroke_width=4.4))
        self.play(Create(off_span), FadeIn(off_arr), run_time=0.7)
        self.play(t.animate.set_value(1.0), run_time=1.8, rate_func=smooth)
        self.wait(0.4)

        if real_pairs:
            self.play(t.animate.set_value(0.0), FadeOut(off_span, off_arr), run_time=0.6)
            colors = [GOLD_3B1B, TEAL_3B1B]
            spans = VGroup()
            arrows = []
            lines_tex = VGroup()
            for idx, (lam, vec) in enumerate(real_pairs):
                col = colors[idx % len(colors)]
                spans.add(DashedLine(to_pt(-2.5 * vec), to_pt(2.5 * vec), color=col, stroke_width=2.0))
                arrows.append(always_redraw(lambda v0=vec * 1.1, c0=col: Arrow(to_pt(np.zeros(2)), to_pt(interp(v0)), buff=0, color=c0, stroke_width=4.8)))
                lines_tex.add(MathTex(rf"\lambda_{idx+1} = {lam:.2f}\;\;({vec[0]:.2f},\,{vec[1]:.2f})^T", font_size=22, color=col))
            lines_tex.arrange(DOWN, aligned_edge=LEFT, buff=0.25).next_to(mat_tex, DOWN, buff=0.45)
            self.play(Create(spans), *[FadeIn(arr) for arr in arrows], FadeIn(lines_tex), run_time=0.9)
            self.play(t.animate.set_value(1.0), run_time=2.6, rate_func=smooth)
            self.wait(1.6)
        else:
            tr = float(np.trace(A))
            det = float(np.linalg.det(A))
            complex_pill = make_formula_pill(r"\text{Complex }\lambda\text{ — no real invariant span}", accent=CORAL_3B1B, font_size=21).next_to(
                mat_tex, DOWN, buff=0.55
            )
            info = MathTex(rf"\text{{tr}}(A)={tr:.2f},\;\det(A)={det:.2f}", font_size=22, color=TEXT_MUTED).next_to(
                complex_pill, DOWN, buff=0.35
            )
            self.play(FadeIn(complex_pill, info), run_time=0.9)
            self.wait(2.0)

        write_computed_math({
            "matrix": A.tolist(),
            "hasRealEigenvectors": len(real_pairs) > 0,
            "realEigenpairs": [
                {"lambda": round(lam, 4), "eigenvector": [round(float(x), 4) for x in vec]}
                for lam, vec in real_pairs
            ],
        })


class ParamOrthogonalProjection2D(Scene):
    def construct(self) -> None:
        apply_theme(self)
        p = load_params()
        u = np.array(p["u"], dtype=float)
        v = np.array(p["v"], dtype=float)
        u_hat = u / np.linalg.norm(u)
        scalar = float(np.dot(v, u) / np.dot(u, u))
        v_proj = scalar * u
        err = v - v_proj
        err_norm = float(np.linalg.norm(err))

        header = make_header(p["courseBadge"], p["title"])
        self.play(FadeIn(header, shift=DOWN * 0.12), run_time=0.5)

        max_c = max(2.6, float(np.max(np.abs(np.vstack([u, v, v_proj])))) + 0.8)
        scale = min(0.95, 2.6 / max_c)
        center = np.array([-1.75, -0.35, 0.0])
        to_pt = lambda xy: center + np.array([xy[0] * scale, xy[1] * scale, 0.0])
        span = int(math.ceil(max_c)) + 1

        plane = NumberPlane(
            x_range=[-span, span, 1], y_range=[-span, span, 1],
            x_length=2 * span * scale, y_length=2 * span * scale,
            background_line_style={"stroke_color": GRID_MUTED, "stroke_width": 1.1, "stroke_opacity": 0.7},
            axis_config={"stroke_color": GRID_SUBTLE, "stroke_width": 1.5},
        ).move_to(center)

        line_u = Line(to_pt(-span * u_hat), to_pt(span * u_hat), color=BLUE_3B1B, stroke_width=2.8)
        arr_u = Arrow(to_pt(np.zeros(2)), to_pt(u), buff=0, color=BLUE_3B1B, stroke_width=4.2)
        arr_v = Arrow(to_pt(np.zeros(2)), to_pt(v), buff=0, color=VIOLET_3B1B, stroke_width=4.8)
        arr_p = Arrow(to_pt(np.zeros(2)), to_pt(v_proj), buff=0, color=EMERALD_3B1B, stroke_width=5.2)
        err_line = DashedLine(to_pt(v_proj), to_pt(v), color=CORAL_3B1B, stroke_width=3.2)

        card = make_hud_panel(4.4, 4.9).move_to(np.array([4.55, -0.35, 0.0]))
        eq = MathTex(r"\hat{\mathbf{v}} = \frac{\mathbf{v}\cdot\mathbf{u}}{\mathbf{u}\cdot\mathbf{u}}\,\mathbf{u}", font_size=30, color=TEXT_LIGHT).move_to(
            card.get_top() + DOWN * 0.85
        )
        nums = VGroup(
            MathTex(rf"\mathbf{{u}} = ({u[0]:.2g},\,{u[1]:.2g})^T,\;\mathbf{{v}} = ({v[0]:.2g},\,{v[1]:.2g})^T", font_size=21, color=TEXT_MUTED),
            MathTex(rf"\hat{{\mathbf{{v}}}} = ({v_proj[0]:.2f},\,{v_proj[1]:.2f})^T", font_size=24, color=EMERALD_3B1B),
            MathTex(rf"\|\mathbf{{e}}\| = {err_norm:.2f},\;\;\mathbf{{e}}\cdot\mathbf{{u}} = 0", font_size=23, color=CORAL_3B1B),
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.34).next_to(eq, DOWN, buff=0.45)

        self.play(FadeIn(plane, card, eq), Create(line_u), Create(arr_u), Create(arr_v), run_time=1.3)
        self.play(Create(err_line), GrowArrow(arr_p), FadeIn(nums), run_time=1.5)
        if err_norm > 0.15:
            p_dir = err / err_norm
            sq = 0.25 / max(scale, 0.35) * 0.7
            ra = VMobject(color=GOLD_3B1B, stroke_width=2.3).set_points_as_corners([
                to_pt(v_proj + sq * u_hat),
                to_pt(v_proj + sq * u_hat + sq * p_dir),
                to_pt(v_proj + sq * p_dir),
            ])
            self.play(Create(ra), run_time=0.5)
        self.wait(1.8)

        write_computed_math({
            "u": u.tolist(),
            "v": v.tolist(),
            "scalarFactor": round(scalar, 4),
            "projection": [round(float(x), 4) for x in v_proj],
            "residual": [round(float(x), 4) for x in err],
            "residualNorm": round(err_norm, 4),
            "dotErrorU": round(float(np.dot(err, u)), 6),
        })


class ParamDerivativeTangent(Scene):
    def construct(self) -> None:
        apply_theme(self)
        p = load_params()
        fn, dfn, _, fn_tex = build_scalar_fn(p["fn"])
        x0_init = float(p["x0"])
        h_init = float(p["hStart"])
        x_min, x_max = float(p["xMin"]), float(p["xMax"])

        xs = np.linspace(x_min, x_max, 120)
        ys = [fn(float(x)) for x in xs]
        y_lo, y_hi, y_step = safe_axis_bounds(ys)

        header = make_header(p["courseBadge"], p["title"])
        self.play(FadeIn(header, shift=DOWN * 0.12), run_time=0.5)

        axes = make_axes(
            [x_min, x_max, max(1.0, round((x_max - x_min) / 5.0))],
            [y_lo, y_hi, y_step],
            7.3,
            5.2,
        ).move_to(np.array([-2.2, -0.35, 0.0]))
        segs = continuous_segments(fn, x_min + 0.05, x_max - 0.05, y_lo, y_hi)
        curve = VGroup(*[add_glow(axes.plot(fn, x_range=[s0, s1], color=BLUE_3B1B, stroke_width=3.6), BLUE_3B1B, factor=0.8) for s0, s1 in segs])

        h = ValueTracker(h_init)
        slope_at = lambda hv: (fn(x0_init + hv) - fn(x0_init)) / hv if abs(hv) > 1e-4 else dfn(x0_init)
        secant = always_redraw(
            lambda: Line(
                axes.c2p(x0_init - 1.3, fn(x0_init) + slope_at(h.get_value()) * -1.3),
                axes.c2p(x0_init + 1.5, fn(x0_init) + slope_at(h.get_value()) * 1.5),
                color=GOLD_3B1B,
                stroke_width=3.2,
            )
        )
        p0 = Dot(axes.c2p(x0_init, fn(x0_init)), color=GOLD_3B1B, radius=0.085)
        p1 = always_redraw(lambda: Dot(axes.c2p(x0_init + h.get_value(), fn(x0_init + h.get_value())), color=CORAL_3B1B, radius=0.08))

        card = make_hud_panel(4.35, 4.8).move_to(np.array([4.35, -0.35, 0.0]))
        f_tex = MathTex(fn_tex, font_size=24, color=BLUE_3B1B).move_to(card.get_top() + DOWN * 0.75)
        h_lbl = MathTex(r"h =", font_size=26, color=TEAL_3B1B)
        h_num = DecimalNumber(h_init, num_decimal_places=2, font_size=26, color=TEAL_3B1B)
        h_num.add_updater(lambda m: m.set_value(h.get_value()))
        s_lbl = MathTex(r"\text{slope} =", font_size=26, color=EMERALD_3B1B)
        s_num = DecimalNumber(slope_at(h_init), num_decimal_places=2, include_sign=True, font_size=26, color=EMERALD_3B1B)
        s_num.add_updater(lambda m: m.set_value(slope_at(h.get_value())))
        readout = VGroup(
            MathTex(rf"x_0 = {x0_init:.2f}", font_size=26, color=GOLD_3B1B),
            VGroup(h_lbl, h_num).arrange(RIGHT, buff=0.14),
            VGroup(s_lbl, s_num).arrange(RIGHT, buff=0.14),
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.28).next_to(f_tex, DOWN, buff=0.55)

        exact_pill = make_formula_pill(rf"f'({x0_init:.2g}) = {dfn(x0_init):.2f}", accent=EMERALD_3B1B, font_size=26).move_to(
            card.get_bottom() + UP * 0.7
        )

        self.play(Create(axes), Create(curve), FadeIn(card, f_tex, readout, p0), run_time=1.4)
        self.add(secant, p1)
        self.play(h.animate.set_value(0.005), run_time=3.4, rate_func=smooth)
        self.play(FadeOut(p1), FadeIn(exact_pill), Flash(p0.get_center(), color=GOLD_3B1B), run_time=0.8)
        self.wait(1.6)

        write_computed_math({
            "functionLatex": fn_tex,
            "x0": x0_init,
            "fx0": round(fn(x0_init), 4),
            "derivativeAtX0": round(dfn(x0_init), 4),
            "initialSecantSlope": round(slope_at(h_init), 4),
        })


class ParamRiemannIntegral(Scene):
    def construct(self) -> None:
        apply_theme(self)
        p = load_params()
        fn, _, exact_int, fn_tex = build_scalar_fn(p["fn"])
        a, b = float(p["a"]), float(p["b"])
        rule = str(p["rule"])
        n_steps: list[int] = list(p["nSteps"])

        xs = np.linspace(a - 0.3, b + 0.4, 100)
        ys = [fn(float(x)) for x in xs]
        y_lo, y_hi, y_step = safe_axis_bounds([0.0, *ys])

        header = make_header(p["courseBadge"], p["title"])
        self.play(FadeIn(header, shift=DOWN * 0.12), run_time=0.5)

        axes = make_axes(
            [a - 0.4, b + 0.5, max(0.5, round((b - a) / 4.0, 1))],
            [y_lo, y_hi, y_step],
            7.3,
            5.1,
        ).move_to(np.array([-2.2, -0.35, 0.0]))
        curve = axes.plot(fn, x_range=[a - 0.2, b + 0.25], color=BLUE_3B1B, stroke_width=3.6)

        card = make_hud_panel(4.35, 4.8).move_to(np.array([4.35, -0.35, 0.0]))
        f_tex = MathTex(fn_tex, font_size=23, color=BLUE_3B1B).move_to(card.get_top() + DOWN * 0.7)

        exact = float(exact_int(a, b))

        def riemann_val(n: int) -> float:
            dx = (b - a) / n
            offset = 0.0 if rule == "left" else (dx if rule == "right" else 0.5 * dx)
            return sum(fn(a + i * dx + offset) * dx for i in range(n))

        def make_rects(n: int) -> VGroup:
            return axes.get_riemann_rectangles(
                curve, x_range=[a, b], dx=(b - a) / n, input_sample_type=rule,
                color=(TEAL_3B1B, BLUE_3B1B), fill_opacity=0.62, stroke_width=1.0 if n <= 16 else 0.4, stroke_color=TEXT_LIGHT,
            )

        rects = make_rects(n_steps[0])
        stat = MathTex(rf"n = {n_steps[0]},\;\; \Sigma = {riemann_val(n_steps[0]):.3f}", font_size=25, color=GOLD_3B1B).next_to(f_tex, DOWN, buff=0.55)
        exact_pill = make_formula_pill(rf"\int_{{{a:.2g}}}^{{{b:.2g}}} f(x)\,dx = {exact:.3f}", accent=EMERALD_3B1B, font_size=26).move_to(
            card.get_bottom() + UP * 0.8
        )

        self.play(Create(axes), Create(curve), FadeIn(card, f_tex, rects, stat), run_time=1.5)
        for n in n_steps[1:]:
            new_rects = make_rects(n)
            new_stat = MathTex(rf"n = {n},\;\; \Sigma = {riemann_val(n):.3f}", font_size=25, color=GOLD_3B1B).move_to(stat)
            self.play(Transform(rects, new_rects), Transform(stat, new_stat), run_time=1.2)

        area = axes.get_area(curve, x_range=[a, b], color=(TEAL_3B1B, BLUE_3B1B), opacity=0.55)
        self.play(FadeOut(rects), FadeIn(area, exact_pill), run_time=1.0)
        self.wait(1.6)

        write_computed_math({
            "functionLatex": fn_tex,
            "interval": [a, b],
            "rule": rule,
            "exactIntegral": round(exact, 5),
            "approximations": [{"n": n, "sum": round(riemann_val(n), 5)} for n in n_steps],
        })


class ParamUnitCirclePhasor(Scene):
    def construct(self) -> None:
        apply_theme(self)
        p = load_params()
        theta_deg = float(p["thetaDeg"])
        theta_rad = math.radians(theta_deg)
        r = float(p["radius"])

        header = make_header(p["courseBadge"], p["title"])
        self.play(FadeIn(header, shift=DOWN * 0.12), run_time=0.5)

        origin = np.array([-2.2, -0.35, 0.0])
        px = 1.9
        axes = make_axes([-1.6, 1.6, 1], [-1.6, 1.6, 1], 3.2 * px, 3.2 * px).move_to(origin)
        unit_c = Circle(radius=px, color=GRID_SUBTLE, stroke_width=1.8).move_to(origin)
        r_c = add_glow(Circle(radius=r * px, color=BLUE_3B1B, stroke_width=2.6).move_to(origin), BLUE_3B1B, factor=0.8)

        t = ValueTracker(0.01)
        pt = lambda a: origin + np.array([r * px * math.cos(a), r * px * math.sin(a), 0.0])
        vec = always_redraw(lambda: Arrow(origin, pt(t.get_value()), buff=0, color=GOLD_3B1B, stroke_width=4.2, tip_length=0.22))
        cos_l = always_redraw(lambda: Line(origin, origin + np.array([r * px * math.cos(t.get_value()), 0, 0]), color=TEAL_3B1B, stroke_width=4.6))
        sin_l = always_redraw(lambda: Line(origin + np.array([r * px * math.cos(t.get_value()), 0, 0]), pt(t.get_value()), color=CORAL_3B1B, stroke_width=4.6))

        card = make_hud_panel(4.4, 4.7).move_to(np.array([4.35, -0.35, 0.0]))
        re_val = r * math.cos(theta_rad)
        im_val = r * math.sin(theta_rad)
        polar_tex = MathTex(rf"z = {r:.2g}\,e^{{i\cdot {theta_deg:.0f}^\circ}}", font_size=32, color=VIOLET_3B1B).move_to(card.get_top() + DOWN * 0.9)
        cart_tex = MathTex(rf"z = {re_val:.2f} {'+' if im_val >= 0 else '-'} {abs(im_val):.2f}i", font_size=28, color=TEXT_LIGHT).next_to(
            polar_tex, DOWN, buff=0.55
        )
        mag_tex = MathTex(rf"|z| = {r:.2f},\;\;\arg(z) = {theta_rad/math.pi:.2f}\pi", font_size=24, color=GOLD_3B1B).next_to(cart_tex, DOWN, buff=0.5)

        self.play(Create(axes), Create(unit_c), Create(r_c), FadeIn(card, polar_tex), run_time=1.2)
        self.add(cos_l, sin_l, vec)
        self.play(t.animate.set_value(theta_rad), run_time=2.6, rate_func=smooth)
        self.play(FadeIn(cart_tex, mag_tex), Flash(pt(theta_rad), color=GOLD_3B1B), run_time=0.8)
        self.wait(1.6)

        write_computed_math({
            "thetaDeg": theta_deg,
            "thetaRad": round(theta_rad, 4),
            "radius": r,
            "real": round(re_val, 4),
            "imag": round(im_val, 4),
        })


class ParamODESlopeField(Scene):
    """Parameterizable first-order ODE slope field + RK4 integral curve (2WBB0 C6a / EE RC circuits)."""

    def construct(self) -> None:
        apply_theme(self)
        p = load_params()
        kind = str(p["odeKind"])
        k = float(p["k"])
        target = float(p["target"])
        x0, y0 = float(p["x0"]), float(p["y0"])

        if kind == "rc_decay":
            rhs = lambda x, y: k * (target - y)
            ode_tex = rf"y' = {k:.2g}({target:.2g} - y)"
            subtitle = "RC charging / equilibrium approach"
        elif kind == "exponential":
            rhs = lambda x, y: k * y
            ode_tex = rf"y' = {k:.2g}\,y"
            subtitle = "Exponential growth / decay"
        elif kind == "logistic":
            rhs = lambda x, y: k * y * (1.0 - y / target)
            ode_tex = rf"y' = {k:.2g}\,y\left(1 - \frac{{y}}{{{target:.2g}}}\right)"
            subtitle = "Logistic saturation"
        else:
            rhs = lambda x, y: k * x - 0.35 * y
            ode_tex = rf"y' = {k:.2g}x - 0.35y"
            subtitle = "First-order linear ODE"

        header = make_header(p["courseBadge"], p["title"])
        self.play(FadeIn(header, shift=DOWN * 0.12), run_time=0.5)

        x_lo, x_hi = -1.5, 4.5
        y_lo, y_hi = -1.5, 4.0
        axes = make_axes([x_lo, x_hi, 1], [y_lo, y_hi, 1], 7.3, 5.2).move_to(np.array([-2.2, -0.35, 0.0]))

        # Draw slope field dashes
        field = VGroup()
        for gx in np.linspace(x_lo + 0.35, x_hi - 0.35, 13):
            for gy in np.linspace(y_lo + 0.35, y_hi - 0.35, 10):
                slope = rhs(float(gx), float(gy))
                angle = math.atan(slope)
                dx = 0.16 * math.cos(angle)
                dy = 0.16 * math.sin(angle)
                seg = Line(
                    axes.c2p(gx - dx, gy - dy),
                    axes.c2p(gx + dx, gy + dy),
                    color=BLUE_3B1B,
                    stroke_width=1.7,
                    stroke_opacity=0.6,
                )
                field.add(seg)

        # RK4 integration forward from (x0, y0)
        dt = 0.04
        pts = [(x0, y0)]
        cx, cy = x0, y0
        while cx < x_hi - 0.15 and y_lo <= cy <= y_hi:
            k1 = rhs(cx, cy)
            k2 = rhs(cx + 0.5 * dt, cy + 0.5 * dt * k1)
            k3 = rhs(cx + 0.5 * dt, cy + 0.5 * dt * k2)
            k4 = rhs(cx + dt, cy + dt * k3)
            cy += (dt / 6.0) * (k1 + 2 * k2 + 2 * k3 + k4)
            cx += dt
            if y_lo <= cy <= y_hi:
                pts.append((cx, cy))

        sol_curve = add_glow(
            VMobject(color=GOLD_3B1B, stroke_width=4.0).set_points_smoothly([axes.c2p(px, py) for px, py in pts]),
            GOLD_3B1B,
            factor=0.85,
        )
        init_dot = Dot(axes.c2p(x0, y0), color=CORAL_3B1B, radius=0.095)

        card = make_hud_panel(4.35, 4.8).move_to(np.array([4.35, -0.35, 0.0]))
        ode_m = MathTex(ode_tex, font_size=28, color=TEXT_LIGHT).move_to(card.get_top() + DOWN * 0.85)
        sub_m = make_tex_label(subtitle, font_size=23, color=TEXT_MUTED).next_to(ode_m, DOWN, buff=0.32)
        ic_m = MathTex(rf"y({x0:.2g}) = {y0:.2g}", font_size=26, color=CORAL_3B1B).next_to(sub_m, DOWN, buff=0.5)
        end_x, end_y = pts[-1]
        end_m = make_formula_pill(rf"y({end_x:.1f}) \approx {end_y:.2f}", accent=GOLD_3B1B, font_size=25).move_to(card.get_bottom() + UP * 0.78)

        self.play(Create(axes), FadeIn(card, ode_m, sub_m), run_time=0.9)
        self.play(FadeIn(field, lag_ratio=0.01), run_time=1.3)
        self.play(FadeIn(init_dot, ic_m), run_time=0.6)
        self.play(Create(sol_curve), run_time=2.8, rate_func=smooth)
        self.play(FadeIn(end_m), run_time=0.6)
        self.wait(1.6)

        write_computed_math({
            "odeKind": kind,
            "odeLatex": ode_tex,
            "initialCondition": [x0, y0],
            "initialSlope": round(rhs(x0, y0), 4),
            "endPoint": [round(end_x, 4), round(end_y, 4)],
        })


class ParamSurface3DGradient(ThreeDScene):
    def construct(self) -> None:
        apply_theme(self)
        p = load_params()
        kind = str(p["surface"])
        x0, y0 = float(p["x0"]), float(p["y0"])

        if kind == "gaussian":
            f = lambda x, y: float(2.2 * np.exp(-0.34 * (x * x + y * y)))
            grad = lambda x, y: (-0.68 * x * f(x, y), -0.68 * y * f(x, y))
            eq_tex = r"z = 2.2\,e^{-0.34(x^2+y^2)}"
        elif kind == "paraboloid":
            f = lambda x, y: float(0.24 * (x * x + y * y) + 0.25)
            grad = lambda x, y: (0.48 * x, 0.48 * y)
            eq_tex = r"z = 0.24(x^2 + y^2) + 0.25"
        elif kind == "expr":
            se = SafeExpression(str(p["expr"]), allowed_vars=("x", "y"))
            f = lambda x, y: float(max(-2.5, min(3.5, se.eval2d(x, y)))) if math.isfinite(se.eval2d(x, y)) else 0.0
            grad = se.grad2d
            eq_tex = rf"z = {se.latex}"
        else:
            f = lambda x, y: float(0.28 * (x * x - y * y) + 1.15)
            grad = lambda x, y: (0.56 * x, -0.56 * y)
            eq_tex = r"z = 0.28(x^2 - y^2) + 1.15"

        self.set_camera_orientation(phi=64 * DEGREES, theta=-46 * DEGREES, zoom=0.88)
        header = make_header(p["courseBadge"], p["title"])
        self.add_fixed_in_frame_mobjects(header)
        self.play(FadeIn(header), run_time=0.5)

        axes = ThreeDAxes(
            x_range=[-2.4, 2.4, 1], y_range=[-2.4, 2.4, 1], z_range=[0, 2.6, 1],
            x_length=5.6, y_length=5.6, z_length=3.4,
            axis_config={"color": AXIS_COLOR, "stroke_width": 1.4, "tip_width": 0.14, "tip_height": 0.18},
        ).shift(DOWN * 0.4)
        surf = Surface(
            lambda u, v: axes.c2p(u, v, f(u, v)),
            u_range=[-2.0, 2.0], v_range=[-2.0, 2.0],
            resolution=(24, 24), fill_opacity=0.82, stroke_color=BLUE_3B1B, stroke_width=0.35, stroke_opacity=0.45,
        )
        surf.set_fill_by_value(
            axes=axes,
            colorscale=[(BLUE_DEEP, 0.1), (BLUE_3B1B, 0.8), (TEAL_3B1B, 1.5), (GOLD_3B1B, 2.2)],
            axis=2,
        )
        z0 = f(x0, y0)
        fx, fy = grad(x0, y0)
        x_slice = ParametricFunction(lambda t: axes.c2p(t, y0, f(t, y0)), t_range=[-1.9, 1.9], color=TEAL_3B1B, stroke_width=4.5)
        y_slice = ParametricFunction(lambda t: axes.c2p(x0, t, f(x0, t)), t_range=[-1.9, 1.9], color=CORAL_3B1B, stroke_width=4.5)
        tan_plane = Surface(
            lambda u, v: axes.c2p(x0 + u, y0 + v, z0 + fx * u + fy * v),
            u_range=[-0.75, 0.75], v_range=[-0.75, 0.75],
            resolution=(5, 5), fill_opacity=0.55, checkerboard_colors=[GOLD_3B1B, "#D97706"], stroke_color=GOLD_3B1B, stroke_width=0.9,
        )
        pt = Dot3D(axes.c2p(x0, y0, z0), color=GOLD_3B1B, radius=0.11)
        base = axes.c2p(x0, y0, 0.02)
        g_end = axes.c2p(x0 + 0.85 * fx, y0 + 0.85 * fy, 0.02)
        g_arr = Arrow3D(base, g_end, color=EMERALD_3B1B, thickness=0.04) if math.hypot(fx, fy) > 0.08 else Dot3D(base, color=EMERALD_3B1B, radius=0.09)

        pill_l = make_formula_pill(eq_tex, accent=BLUE_3B1B, font_size=24).to_corner(DL, buff=0.32)
        pill_r = make_formula_pill(rf"\nabla f({x0:.1f},{y0:.1f}) = ({fx:.2f},\,{fy:.2f})^T", accent=EMERALD_3B1B, font_size=24).to_corner(DR, buff=0.32)
        self.add_fixed_in_frame_mobjects(pill_l, pill_r)

        self.play(Create(axes), Create(surf), FadeIn(pill_l), run_time=1.8)
        self.begin_ambient_camera_rotation(rate=0.22)
        self.play(Create(x_slice), Create(y_slice), FadeIn(pt), run_time=1.4)
        self.play(Create(tan_plane), Create(g_arr), FadeIn(pill_r), run_time=1.4)
        self.wait(3.0)
        self.stop_ambient_camera_rotation()

        write_computed_math({
            "surface": kind,
            "point": [x0, y0, round(z0, 4)],
            "gradient": [round(fx, 4), round(fy, 4)],
            "gradientNorm": round(math.hypot(fx, fy), 4),
        })


class ParamTaylorApproximation(Scene):
    """Parameterizable Taylor polynomial convergence around x0 (2WBB0 C3/C4)."""

    def construct(self) -> None:
        apply_theme(self)
        p = load_params()
        kind = str(p["targetFn"])
        x0 = float(p["x0"])
        orders: list[int] = list(p["orders"])

        def nth_deriv(n: int, x: float) -> float:
            if kind == "sin":
                return [math.sin(x), math.cos(x), -math.sin(x), -math.cos(x)][n % 4]
            if kind == "cos":
                return [math.cos(x), -math.sin(x), -math.cos(x), math.sin(x)][n % 4]
            if kind == "exp":
                return math.exp(x)
            # ln(1 + x)
            if n == 0:
                return math.log(1.0 + x)
            return ((-1) ** (n - 1)) * math.factorial(n - 1) / ((1.0 + x) ** n)

        def eval_taylor(order: int, x: float) -> float:
            dx = x - x0
            return sum(nth_deriv(k, x0) * (dx**k) / math.factorial(k) for k in range(order + 1))

        fn_tex = {"sin": r"\sin(x)", "cos": r"\cos(x)", "exp": r"e^x", "ln1p": r"\ln(1+x)"}[kind]
        x_lo, x_hi = (-0.85, 2.8) if kind == "ln1p" else (-3.6, 3.6)
        y_lo, y_hi = (-2.2, 3.2) if kind in ("exp", "ln1p") else (-2.2, 2.2)

        header = make_header(p["courseBadge"], p["title"])
        self.play(FadeIn(header, shift=DOWN * 0.12), run_time=0.5)

        axes = make_axes([x_lo, x_hi, 1], [y_lo, y_hi, 1], 7.4, 5.1).move_to(np.array([-2.2, -0.35, 0.0]))
        true_curve = add_glow(axes.plot(lambda u: nth_deriv(0, u), x_range=[x_lo + 0.05, x_hi - 0.05], color=BLUE_3B1B, stroke_width=3.6), BLUE_3B1B, factor=0.8)
        anchor = Dot(axes.c2p(x0, nth_deriv(0, x0)), color=GOLD_3B1B, radius=0.09)

        card = make_hud_panel(4.35, 4.8).move_to(np.array([4.35, -0.35, 0.0]))
        f_m = MathTex(rf"f(x) = {fn_tex}", font_size=28, color=BLUE_3B1B).move_to(card.get_top() + DOWN * 0.78)
        x0_m = MathTex(rf"\text{{center }} x_0 = {x0:.2g}", font_size=24, color=TEXT_MUTED).next_to(f_m, DOWN, buff=0.3)

        self.play(Create(axes), Create(true_curve), FadeIn(anchor, card, f_m, x0_m), run_time=1.3)

        colors = [CORAL_3B1B, GOLD_3B1B, TEAL_3B1B, EMERALD_3B1B]
        active_poly = None
        active_badge = None
        probe_x = min(x_hi - 0.6, x0 + 1.2)
        errors: list[dict[str, float | int]] = []

        for idx, deg in enumerate(orders):
            col = colors[idx % len(colors)]
            poly_curve = axes.plot(
                lambda u, d=deg: max(y_lo - 0.4, min(y_hi + 0.4, eval_taylor(d, u))),
                x_range=[x_lo + 0.05, x_hi - 0.05],
                color=col,
                stroke_width=3.6,
            )
            err = abs(nth_deriv(0, probe_x) - eval_taylor(deg, probe_x))
            errors.append({"order": deg, "errorAtProbe": round(err, 5)})
            badge = make_formula_pill(rf"T_{deg}(x)\;\;(\text{{err}}={err:.3f})", accent=col, font_size=23).move_to(
                card.get_bottom() + UP * 1.1
            )
            if active_poly is None:
                self.play(Create(poly_curve), FadeIn(badge), run_time=1.1)
                active_poly = poly_curve
                active_badge = badge
            else:
                self.play(Transform(active_poly, poly_curve), FadeTransform(active_badge, badge), run_time=1.2)
                active_badge = badge
            self.wait(0.5)

        self.wait(1.4)
        write_computed_math({
            "targetFn": kind,
            "centerX0": x0,
            "probeX": round(probe_x, 3),
            "orders": errors,
        })


class ParamLinearSystem2D(Scene):
    """Row-picture geometry of 2x2 linear systems Ax = b: unique, parallel, or coincident (5EZA0)."""

    def construct(self) -> None:
        apply_theme(self)
        p = load_params()
        A = np.array(p["matrix"], dtype=float)
        b = np.array(p["rhs"], dtype=float)
        det = float(np.linalg.det(A))
        aug = np.column_stack([A, b])
        rank_a = int(np.linalg.matrix_rank(A, tol=1e-4))
        rank_aug = int(np.linalg.matrix_rank(aug, tol=1e-4))

        if abs(det) >= 1e-4:
            status = "unique"
            sol = np.linalg.solve(A, b)
        elif rank_a == rank_aug:
            status = "infinite"
            sol = None
        else:
            status = "inconsistent"
            sol = None

        header = make_header(p["courseBadge"], p["title"])
        self.play(FadeIn(header, shift=DOWN * 0.12), run_time=0.5)

        bound = max(4.2, float(np.max(np.abs(sol))) + 1.5 if sol is not None else 4.2)
        axes = make_axes([-bound, bound, 1], [-bound, bound, 1], 6.4, 5.2).move_to(np.array([-2.2, -0.35, 0.0]))

        def line_for_row(a1: float, a2: float, rhs: float, color: str) -> Line | None:
            pts: list[tuple[float, float]] = []
            if abs(a2) > 1e-4:
                for x_val in (-bound, bound):
                    y_val = (rhs - a1 * x_val) / a2
                    if -bound <= y_val <= bound:
                        pts.append((x_val, y_val))
            if abs(a1) > 1e-4:
                for y_val in (-bound, bound):
                    x_val = (rhs - a2 * y_val) / a1
                    if -bound <= x_val <= bound:
                        pts.append((x_val, y_val))
            # Deduplicate endpoints
            uniq: list[tuple[float, float]] = []
            for pt in pts:
                if not any(math.hypot(pt[0] - q[0], pt[1] - q[1]) < 1e-2 for q in uniq):
                    uniq.append(pt)
            if len(uniq) < 2:
                return None
            return Line(axes.c2p(uniq[0][0], uniq[0][1]), axes.c2p(uniq[1][0], uniq[1][1]), color=color, stroke_width=4.0)

        l1 = line_for_row(float(A[0, 0]), float(A[0, 1]), float(b[0]), TEAL_3B1B)
        l2 = line_for_row(float(A[1, 0]), float(A[1, 1]), float(b[1]), CORAL_3B1B)

        card = make_hud_panel(4.4, 4.9).move_to(np.array([4.45, -0.35, 0.0]))
        def fmt_row_tex(c1: float, c2: float, r: float) -> str:
            s1 = f"{c1:.2g}x" if abs(c1 - 1.0) > 1e-4 else "x"
            sign2 = "-" if c2 < 0 else "+"
            m2 = abs(c2)
            s2 = f"{m2:.2g}y" if abs(m2 - 1.0) > 1e-4 else "y"
            return rf"{s1} {sign2} {s2} = {r:.2g}"

        sys_tex = VGroup(
            MathTex(fmt_row_tex(float(A[0, 0]), float(A[0, 1]), float(b[0])), font_size=25, color=TEAL_3B1B),
            MathTex(fmt_row_tex(float(A[1, 0]), float(A[1, 1]), float(b[1])), font_size=25, color=CORAL_3B1B),
        ).arrange(DOWN, buff=0.25).move_to(card.get_top() + DOWN * 1.0)
        det_tex = MathTex(rf"\det(A) = {det:.2f},\;\;\text{{rank}}(A)={rank_a}", font_size=22, color=TEXT_MUTED).next_to(sys_tex, DOWN, buff=0.45)

        if status == "unique" and sol is not None:
            verdict = make_formula_pill(rf"\mathbf{{x}}^* = ({sol[0]:.2f},\,{sol[1]:.2f})^T", accent=EMERALD_3B1B, font_size=25)
        elif status == "inconsistent":
            verdict = make_formula_pill(r"\text{Parallel lines} \Rightarrow \text{no solution}", accent=CORAL_3B1B, font_size=22)
        else:
            verdict = make_formula_pill(r"\text{Coincident lines} \Rightarrow \infty\text{ solutions}", accent=GOLD_3B1B, font_size=22)
        verdict.move_to(card.get_bottom() + UP * 0.85)

        self.play(Create(axes), FadeIn(card, sys_tex, det_tex), run_time=1.0)
        if l1:
            self.play(Create(l1), run_time=1.0)
        if l2:
            self.play(Create(l2), run_time=1.0)
        if sol is not None:
            hit = Dot(axes.c2p(float(sol[0]), float(sol[1])), color=GOLD_3B1B, radius=0.11)
            self.play(FadeIn(hit, verdict), Flash(hit.get_center(), color=GOLD_3B1B), run_time=0.9)
        else:
            self.play(FadeIn(verdict), run_time=0.8)
        self.wait(1.6)

        write_computed_math({
            "matrix": A.tolist(),
            "rhs": b.tolist(),
            "determinant": round(det, 4),
            "rankA": rank_a,
            "rankAugmented": rank_aug,
            "status": status,
            "solution": [round(float(x), 4) for x in sol] if sol is not None else None,
        })


class ParamFourierSynthesis(Scene):
    """Fourier partial-sum synthesis bridging trig/complex exponentials to EE Signals (2WBB0 -> 5ESF0)."""

    def construct(self) -> None:
        apply_theme(self)
        p = load_params()
        wave = str(p["waveform"])
        harmonics: list[int] = list(p["harmonics"])

        def target_wave(t: float) -> float:
            u = ((t + math.pi) % (2 * math.pi)) - math.pi
            if wave == "square":
                return 1.0 if u >= 0 else -1.0
            if wave == "sawtooth":
                return u / math.pi
            return 1.0 - 2.0 * abs(u) / math.pi

        def partial_sum(n_max: int, t: float) -> float:
            if wave == "square":
                return (4.0 / math.pi) * sum(math.sin(k * t) / k for k in range(1, n_max + 1, 2))
            if wave == "sawtooth":
                return (2.0 / math.pi) * sum(((-1) ** (k + 1)) * math.sin(k * t) / k for k in range(1, n_max + 1))
            return (8.0 / (math.pi**2)) * sum(((-1) ** ((k - 1) // 2)) * math.cos(k * t) / (k * k) for k in range(1, n_max + 1, 2))

        header = make_header(p["courseBadge"], p["title"])
        self.play(FadeIn(header, shift=DOWN * 0.12), run_time=0.5)

        axes = make_axes([-PI - 0.2, PI + 0.2, PI / 2], [-1.45, 1.45, 1], 7.6, 4.9).move_to(np.array([-2.15, -0.35, 0.0]))
        ref_curve = axes.plot(target_wave, x_range=[-PI + 0.02, PI - 0.02], color=GRID_SUBTLE, stroke_width=2.2, use_smoothing=False)

        card = make_hud_panel(4.2, 4.7).move_to(np.array([4.5, -0.35, 0.0]))
        title_m = make_tex_label(f"{wave.title()} Wave", font_size=30, color=BLUE_3B1B).move_to(card.get_top() + DOWN * 0.72)
        eq_m = MathTex(r"S_N(t) = \sum_{k=1}^{N} c_k e^{ik\omega_0 t}", font_size=26, color=TEXT_LIGHT).next_to(title_m, DOWN, buff=0.38)

        self.play(Create(axes), Create(ref_curve), FadeIn(card, title_m, eq_m), run_time=1.2)

        active_curve = None
        active_pill = None
        ts = np.linspace(-math.pi + 0.05, math.pi - 0.05, 180)
        rms_errors: list[dict[str, float | int]] = []

        for n in harmonics:
            c = axes.plot(lambda u, N=n: partial_sum(N, u), x_range=[-PI + 0.02, PI - 0.02], color=GOLD_3B1B, stroke_width=3.6)
            rms = math.sqrt(sum((target_wave(float(u)) - partial_sum(n, float(u))) ** 2 for u in ts) / len(ts))
            rms_errors.append({"N": n, "rmsError": round(rms, 4)})
            pill = make_formula_pill(rf"N = {n}\;\;(\text{{RMS}}={rms:.3f})", accent=TEAL_3B1B, font_size=24).move_to(
                card.get_bottom() + UP * 1.0
            )
            if active_curve is None:
                self.play(Create(c), FadeIn(pill), run_time=1.1)
                active_curve = c
                active_pill = pill
            else:
                self.play(Transform(active_curve, c), FadeTransform(active_pill, pill), run_time=1.15)
                active_pill = pill
            self.wait(0.4)

        self.wait(1.4)
        write_computed_math({
            "waveform": wave,
            "harmonics": rms_errors,
        })


class ParamExpr2DPlot(Scene):
    """Plot ANY safe mathematical expression f(x) with automatic asymptote splitting,
    optional tangent line at x0, and optional shaded definite integral."""

    def construct(self) -> None:
        apply_theme(self)
        p = load_params()
        se = SafeExpression(str(p["expr"]), allowed_vars=("x", "t"))
        x_min, x_max = float(p["xMin"]), float(p["xMax"])

        sample_xs = np.linspace(x_min, x_max, 240)
        sample_ys = [se.eval1d(float(x)) for x in sample_xs]
        y_lo, y_hi, y_step = safe_axis_bounds(sample_ys)
        segs = continuous_segments(se.eval1d, x_min, x_max, y_lo, y_hi)

        header = make_header(p["courseBadge"], p["title"])
        self.play(FadeIn(header, shift=DOWN * 0.12), run_time=0.5)

        axes = make_axes(
            [x_min, x_max, max(1.0, round((x_max - x_min) / 6.0))],
            [y_lo, y_hi, y_step],
            7.4,
            5.2,
        ).move_to(np.array([-2.2, -0.35, 0.0]))
        grid = make_backdrop_grid(axes, opacity=0.2)

        curves = VGroup(*[add_glow(axes.plot(se.eval1d, x_range=[s0, s1], color=BLUE_3B1B, stroke_width=3.6), BLUE_3B1B, factor=0.85) for s0, s1 in segs])

        # Mark detected discontinuities / asymptotes subtly
        asymptotes = VGroup()
        for idx in range(len(segs) - 1):
            gap_x = 0.5 * (segs[idx][1] + segs[idx + 1][0])
            asymptotes.add(
                DashedLine(axes.c2p(gap_x, y_lo), axes.c2p(gap_x, y_hi), color=CORAL_3B1B, stroke_width=1.6, stroke_opacity=0.65)
            )

        card = make_hud_panel(4.35, 4.85).move_to(np.array([4.35, -0.35, 0.0]))
        eq_m = MathTex(rf"f(x) = {se.latex}", font_size=24, color=BLUE_3B1B).move_to(card.get_top() + DOWN * 0.85)
        if eq_m.width > 3.9:
            eq_m.scale_to_fit_width(3.9)

        info_items: list[Mobject] = []
        computed: dict[str, Any] = {
            "exprLatex": se.latex,
            "domain": [x_min, x_max],
            "yBounds": [y_lo, y_hi],
            "continuousSegments": [[round(a, 3), round(b, 3)] for a, b in segs],
        }

        self.play(FadeIn(grid), Create(axes), Create(curves), FadeIn(asymptotes, card, eq_m), run_time=1.4)

        if p.get("shadeRange") is not None:
            sa, sb = float(p["shadeRange"][0]), float(p["shadeRange"][1])
            area_val = se.integrate1d(sa, sb)
            computed["integral"] = {"range": [sa, sb], "value": round(area_val, 5)}
            area_group = VGroup()
            for s0, s1 in segs:
                lo_c, hi_c = max(s0, sa), min(s1, sb)
                if hi_c - lo_c > 0.04:
                    seg_curve = axes.plot(se.eval1d, x_range=[lo_c, hi_c], color=TEAL_3B1B, stroke_width=0)
                    area_group.add(axes.get_area(seg_curve, x_range=[lo_c, hi_c], color=(TEAL_3B1B, BLUE_3B1B), opacity=0.45))
            if len(area_group) > 0:
                self.play(FadeIn(area_group), run_time=0.8)
            info_items.append(MathTex(rf"\int_{{{sa:.2g}}}^{{{sb:.2g}}} f(x)\,dx \approx {area_val:.3f}", font_size=22, color=TEAL_3B1B))

        if p.get("tangentAt") is not None:
            tx = float(p["tangentAt"])
            ty = se.eval1d(tx)
            slope = se.deriv1d(tx)
            if math.isfinite(ty) and math.isfinite(slope):
                computed["tangent"] = {"x0": tx, "fx0": round(ty, 4), "slope": round(slope, 4)}
                span_t = (x_max - x_min) * 0.22
                x1, x2 = max(x_min, tx - span_t), min(x_max, tx + span_t)
                y1 = max(y_lo, min(y_hi, ty + slope * (x1 - tx)))
                y2 = max(y_lo, min(y_hi, ty + slope * (x2 - tx)))
                t_line = Line(axes.c2p(x1, y1), axes.c2p(x2, y2), color=GOLD_3B1B, stroke_width=3.2)
                t_dot = Dot(axes.c2p(tx, ty), color=GOLD_3B1B, radius=0.09)
                self.play(Create(t_line), FadeIn(t_dot), run_time=0.8)
                info_items.append(MathTex(rf"f({tx:.2g})={ty:.2f},\;\;f'({tx:.2g})={slope:.2f}", font_size=22, color=GOLD_3B1B))

        if len(segs) > 1:
            info_items.append(make_tex_label(f"{len(segs) - 1} discontinuity detected", font_size=23, color=CORAL_3B1B))

        if info_items:
            info_grp = VGroup(*info_items).arrange(DOWN, buff=0.35).next_to(eq_m, DOWN, buff=0.55)
            self.play(FadeIn(info_grp), run_time=0.7)
        self.wait(1.5)
        write_computed_math(computed)


class ParamLinearSystem3D(ThreeDScene):
    """3D geometry of a 3x3 linear system Ax = b: intersecting planes in R^3 (5EZA0)."""

    def construct(self) -> None:
        apply_theme(self)
        p = load_params()
        A = np.array(p["matrix"], dtype=float)
        b = np.array(p["rhs"], dtype=float)
        det = float(np.linalg.det(A))
        rank_a = int(np.linalg.matrix_rank(A, tol=1e-4))
        rank_aug = int(np.linalg.matrix_rank(np.column_stack([A, b]), tol=1e-4))

        if abs(det) >= 1e-4:
            status = "unique"
            sol = np.linalg.solve(A, b)
        elif rank_a == rank_aug:
            status = "infinite"
            sol = None
        else:
            status = "inconsistent"
            sol = None

        self.set_camera_orientation(phi=64 * DEGREES, theta=-42 * DEGREES, zoom=0.86)
        header = make_header(p["courseBadge"], p["title"])
        self.add_fixed_in_frame_mobjects(header)
        self.play(FadeIn(header), run_time=0.5)

        lim = max(2.2, float(np.max(np.abs(sol))) + 1.0 if sol is not None else 2.5)
        axes = ThreeDAxes(
            x_range=[-lim, lim, 1], y_range=[-lim, lim, 1], z_range=[-lim, lim, 1],
            x_length=4.8, y_length=4.8, z_length=4.2,
            tips=False,
            axis_config={"stroke_opacity": 0.0},
        ).shift(DOWN * 0.22)

        cube = VGroup(*[
            Line(axes.c2p(*p1), axes.c2p(*p2), color=AXIS_COLOR, stroke_width=1.3, stroke_opacity=0.55)
            for p1, p2 in cube_edges(lim)
        ])
        cube.add(
            Line(axes.c2p(-lim, 0, 0), axes.c2p(lim, 0, 0), color=TEXT_MUTED, stroke_width=1.0, stroke_opacity=0.32),
            Line(axes.c2p(0, -lim, 0), axes.c2p(0, lim, 0), color=TEXT_MUTED, stroke_width=1.0, stroke_opacity=0.32),
            Line(axes.c2p(0, 0, -lim), axes.c2p(0, 0, lim), color=AXIS_COLOR, stroke_width=1.1, stroke_opacity=0.40),
        )

        plane_specs = [(A[i], float(b[i])) for i in range(3)]
        plane_colors = [BLUE_3B1B, "#F0AC5F", VIOLET_3B1B]
        planes: list[VGroup] = []
        for idx in range(3):
            full_poly, frags = split_plane_fragments(idx, plane_specs, box_half=lim)
            grp = VGroup()
            for frag in frags:
                grp.add(
                    Polygon(
                        *[axes.c2p(*v) for v in frag],
                        fill_color=plane_colors[idx],
                        fill_opacity=0.44,
                        stroke_width=0.0,
                        stroke_opacity=0.0,
                    )
                )
            if full_poly:
                grp.add(
                    Polygon(
                        *[axes.c2p(*v) for v in full_poly],
                        fill_opacity=0.0,
                        stroke_color=plane_colors[idx],
                        stroke_width=2.0,
                        stroke_opacity=0.90,
                    )
                )
            planes.append(grp)

        seams = VGroup()
        for i, j in ((0, 1), (1, 2), (0, 2)):
            seg = plane_pair_segment_in_box(A[i], float(b[i]), A[j], float(b[j]), box_half=lim)
            if seg is not None:
                seams.add(
                    Line3D(
                        start=axes.c2p(*seg[0]),
                        end=axes.c2p(*seg[1]),
                        color=GOLD_3B1B if (status == "infinite" and i == 0 and j == 1) else TEXT_LIGHT,
                        thickness=0.022 if (status == "infinite" and i == 0 and j == 1) else 0.014,
                    )
                )

        verdict_tex = (
            rf"\mathbf{{x}}^* = ({sol[0]:.2f},\,{sol[1]:.2f},\,{sol[2]:.2f})^T"
            if sol is not None
            else (r"\text{Inconsistent (no shared point)}" if status == "inconsistent" else r"\infty\text{ solutions (line/plane)}")
        )
        pill_r = make_formula_pill(
            verdict_tex,
            accent=EMERALD_3B1B if status == "unique" else (CORAL_3B1B if status == "inconsistent" else GOLD_3B1B),
            font_size=24,
        ).to_corner(DR, buff=0.35)
        pill_l = make_formula_pill(
            rf"\det(A)={det:.2f},\;\text{{rank}}(A)={rank_a}",
            accent=BLUE_3B1B,
            font_size=23,
        ).to_corner(DL, buff=0.35)
        self.add_fixed_in_frame_mobjects(pill_l, pill_r)

        self.play(Create(cube), FadeIn(pill_l), run_time=0.9)
        self.begin_ambient_camera_rotation(rate=0.22)
        for pl in planes:
            self.play(FadeIn(pl), run_time=0.8)
        if len(seams) > 0:
            self.play(Create(seams), run_time=0.7)
        if sol is not None:
            hit = Dot3D(axes.c2p(float(sol[0]), float(sol[1]), float(sol[2])), color=GOLD_3B1B, radius=0.14)
            self.play(FadeIn(hit, pill_r), run_time=0.9)
        else:
            self.play(FadeIn(pill_r), run_time=0.8)
        self.wait(3.0)
        self.stop_ambient_camera_rotation()

        write_computed_math({
            "matrix": A.tolist(),
            "rhs": b.tolist(),
            "determinant": round(det, 4),
            "rankA": rank_a,
            "rankAugmented": rank_aug,
            "status": status,
            "solution": [round(float(x), 4) for x in sol] if sol is not None else None,
        })


class ParamBodePoleZero(Scene):
    """EE 1st/2nd-order transfer function Bode magnitude + phase and s-plane pole plot (5EZA0 / 5ESF0)."""

    def construct(self) -> None:
        apply_theme(self)
        p = load_params()
        order = int(p["order"])
        wn = float(p["wn"])
        zeta = float(p["zeta"])
        gain = float(p["gain"])

        def H_jw(w: float) -> complex:
            s = complex(0.0, w)
            if order == 1:
                return gain / (1.0 + s / wn)
            return gain * (wn * wn) / (s * s + 2.0 * zeta * wn * s + wn * wn)

        def mag_db(logw: float) -> float:
            val = abs(H_jw(10.0**logw))
            return max(-42.0, min(28.0, 20.0 * math.log10(max(val, 1e-6))))

        def phase_deg(logw: float) -> float:
            h = H_jw(10.0**logw)
            ang = math.degrees(math.atan2(h.imag, h.real))
            if order == 2 and ang > 10.0:
                ang -= 360.0
            return ang

        log_wn = math.log10(wn)
        lw_lo, lw_hi = log_wn - 1.5, log_wn + 1.5

        header = make_header(p["courseBadge"], p["title"])
        self.play(FadeIn(header, shift=DOWN * 0.12), run_time=0.5)

        mag_axes = make_axes([lw_lo, lw_hi, 1.0], [-42, 26, 20], 6.9, 2.45).move_to(np.array([-2.3, 1.15, 0.0]))
        ph_axes = make_axes([lw_lo, lw_hi, 1.0], [-195, 15, 90], 6.9, 2.25).move_to(np.array([-2.3, -1.95, 0.0]))

        mag_lbl = MathTex(r"|H(j\omega)|\;\text{(dB)}", font_size=21, color=BLUE_3B1B).next_to(mag_axes.y_axis.get_end(), RIGHT, buff=0.1)
        ph_lbl = MathTex(r"\angle H(j\omega)\;(^\circ)", font_size=21, color=VIOLET_3B1B).next_to(ph_axes.y_axis.get_end(), RIGHT, buff=0.1)
        wn_line1 = DashedLine(mag_axes.c2p(log_wn, -40), mag_axes.c2p(log_wn, 24), color=GOLD_3B1B, stroke_width=1.5, stroke_opacity=0.65)
        wn_line2 = DashedLine(ph_axes.c2p(log_wn, -190), ph_axes.c2p(log_wn, 10), color=GOLD_3B1B, stroke_width=1.5, stroke_opacity=0.65)

        mag_curve = add_glow(mag_axes.plot(mag_db, x_range=[lw_lo, lw_hi], color=BLUE_3B1B, stroke_width=3.4), BLUE_3B1B, factor=0.8)
        ph_curve = add_glow(ph_axes.plot(phase_deg, x_range=[lw_lo, lw_hi], color=VIOLET_3B1B, stroke_width=3.2), VIOLET_3B1B, factor=0.8)

        # Right panel: s-plane poles + parameters
        card = make_hud_panel(4.4, 5.35).move_to(np.array([4.45, -0.35, 0.0]))

        s_title = Tex(r"$s$-Plane Poles", font_size=28, color=TEAL_3B1B).move_to(card.get_top() + DOWN * 0.45)
        s_lim = max(1.6 * wn, 1.0)
        s_axes = make_axes([-s_lim, 0.35 * s_lim, s_lim * 0.5], [-s_lim, s_lim, s_lim * 0.5], 3.5, 2.55).next_to(s_title, DOWN, buff=0.25)

        poles: list[complex] = []
        if order == 1:
            poles = [complex(-wn, 0.0)]
        elif zeta < 1.0:
            wd = wn * math.sqrt(1.0 - zeta * zeta)
            poles = [complex(-zeta * wn, wd), complex(-zeta * wn, -wd)]
        else:
            root = wn * math.sqrt(zeta * zeta - 1.0)
            poles = [complex(-zeta * wn + root, 0.0), complex(-zeta * wn - root, 0.0)]

        pole_marks = VGroup()
        for pl in poles:
            pt = s_axes.c2p(max(-s_lim * 0.95, pl.real), max(-s_lim * 0.95, min(s_lim * 0.95, pl.imag)))
            cross = VGroup(
                Line(pt + np.array([-0.1, -0.1, 0]), pt + np.array([0.1, 0.1, 0]), color=CORAL_3B1B, stroke_width=3.4),
                Line(pt + np.array([-0.1, 0.1, 0]), pt + np.array([0.1, -0.1, 0]), color=CORAL_3B1B, stroke_width=3.4),
            )
            pole_marks.add(cross)

        peak_db = max(mag_db(lw_lo + (i / 140) * (lw_hi - lw_lo)) for i in range(141))
        regime = "1st-order low-pass" if order == 1 else ("Underdamped" if zeta < 1.0 else ("Critically damped" if abs(zeta - 1.0) < 0.02 else "Overdamped"))
        meta_tex = VGroup(
            MathTex(rf"\omega_n = {wn:.2g}\;\text{{rad/s}},\;\;\zeta = {zeta:.2f}", font_size=22, color=TEXT_LIGHT),
            MathTex(rf"\text{{Peak}} = {peak_db:.1f}\;\text{{dB}}\;\;(\text{{{regime}}})", font_size=20, color=GOLD_3B1B),
        ).arrange(DOWN, buff=0.22).move_to(card.get_bottom() + UP * 0.8)

        self.play(Create(mag_axes), Create(ph_axes), FadeIn(mag_lbl, ph_lbl, wn_line1, wn_line2, card, s_title, s_axes), run_time=1.2)
        self.play(Create(mag_curve), Create(ph_curve), FadeIn(pole_marks, meta_tex), run_time=1.8)
        self.wait(1.6)

        write_computed_math({
            "order": order,
            "wn": wn,
            "zeta": zeta,
            "gain": gain,
            "regime": regime,
            "dcGainDb": round(20.0 * math.log10(gain), 3),
            "peakMagnitudeDb": round(peak_db, 3),
            "poles": [{"re": round(pl.real, 4), "im": round(pl.imag, 4)} for pl in poles],
            "stable": all(pl.real < 0 for pl in poles),
        })
