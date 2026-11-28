"""Scene 6: Linear Algebra (Math 1) — Eigenvectors & Orthogonal Projection.

Authentic 3Blue1Brown style: full-bleed coordinate plane, glowing invariant eigen-spans,
floating symbol-colored equations without boxy cards, and crisp orthogonal projection.
"""

from __future__ import annotations

import numpy as np
from manim import *  # noqa: F403

from visuals.theme import (
    BLUE_3B1B,
    CORAL_3B1B,
    EMERALD_3B1B,
    GOLD_3B1B,
    GRID_MUTED,
    GRID_SUBTLE,
    SANS_FONT,
    TEAL_3B1B,
    TEXT_LIGHT,
    VIOLET_3B1B,
    ChapterRecorder,
    add_glow,
    apply_theme,
    make_colored_matrix_2x2,
    make_floating_plate,
    make_header,
)


class LinalgEigenAndProjection(Scene):
    def construct(self) -> None:
        apply_theme(self)
        rec = ChapterRecorder("linalg-eigen-and-projection")

        # ── Chapter 1: Most vectors rotate off their span under A ──
        rec.mark(self, "non-eigenvectors")
        center = np.array([-1.25, -0.25, 0.0])
        scale = 0.82

        plane = NumberPlane(
            x_range=[-9, 9, 1],
            y_range=[-5, 5, 1],
            x_length=18 * scale,
            y_length=10 * scale,
            background_line_style={"stroke_color": GRID_MUTED, "stroke_width": 1.0, "stroke_opacity": 0.65},
            axis_config={"stroke_color": GRID_SUBTLE, "stroke_width": 1.4},
        ).move_to(center)
        to_pt = lambda v: center + np.array([v[0] * scale, v[1] * scale, 0.0])

        header = make_header("5EZA0 Math 1 · Eigen & Orthogonality", "Eigenvectors & Orthogonal Projection")
        header_bg = BackgroundRectangle(header, color="#04060A", fill_opacity=0.82, buff=0.14)

        A = np.array([[1.75, 0.75], [0.75, 1.75]])

        eq_eigen = MathTex(r"A", r"\mathbf{v}", r" = ", r"\lambda", r"\mathbf{v}", font_size=40, color=TEXT_LIGHT)
        eq_eigen[1].set_color(GOLD_3B1B)
        eq_eigen[3].set_color(TEAL_3B1B)
        eq_eigen[4].set_color(GOLD_3B1B)
        eigen_plate = make_floating_plate(eq_eigen, accent=GOLD_3B1B, buff=0.2).to_corner(UR, buff=0.38)

        mat_grp = make_colored_matrix_2x2(1.75, 0.75, 0.75, 1.75, label="A", font_size=30)
        mat_plate = make_floating_plate(mat_grp, buff=0.18).next_to(eigen_plate, DOWN, buff=0.26, aligned_edge=RIGHT)

        t = ValueTracker(0.0)
        v_off = np.array([1.75, 0.15])
        v_eig1 = np.array([1.15, 1.15])
        v_eig2 = np.array([-1.3, 1.3])

        off_span = DashedLine(to_pt(-2.5 * v_off), to_pt(2.5 * v_off), color=CORAL_3B1B, stroke_width=1.6, stroke_opacity=0.65)
        span1 = DashedLine(to_pt(np.array([-3.8, -3.8])), to_pt(np.array([3.8, 3.8])), color=GOLD_3B1B, stroke_width=2.0, stroke_opacity=0.85)
        span2 = DashedLine(to_pt(np.array([-3.4, 3.4])), to_pt(np.array([3.4, -3.4])), color=TEAL_3B1B, stroke_width=2.0, stroke_opacity=0.85)

        def interp_arrow(v: np.ndarray, color: str) -> Arrow:
            end = (1.0 - t.get_value()) * v + t.get_value() * (A @ v)
            return Arrow(to_pt(np.zeros(2)), to_pt(end), buff=0, color=color, stroke_width=4.8, tip_length=0.22)

        arr_off = always_redraw(lambda: interp_arrow(v_off, CORAL_3B1B))
        arr_e1 = always_redraw(lambda: interp_arrow(v_eig1, GOLD_3B1B))
        arr_e2 = always_redraw(lambda: interp_arrow(v_eig2, TEAL_3B1B))

        self.play(FadeIn(plane, header_bg, header, eigen_plate, mat_plate), run_time=0.9)
        self.play(Create(off_span), FadeIn(arr_off), run_time=0.75)
        self.play(t.animate.set_value(1.0), run_time=1.8, rate_func=rate_functions.ease_in_out_cubic)

        off_note = make_floating_plate(
            Text("Off-axis vector rotates off its span", font=SANS_FONT, font_size=18, color=CORAL_3B1B),
            accent=CORAL_3B1B,
            buff=0.15,
        ).to_corner(DR, buff=0.36)
        self.play(FadeIn(off_note), run_time=0.5)
        self.wait(0.7)

        # ── Chapter 2: Eigenvectors stay locked on their spans & only stretch ──
        rec.mark(self, "eigenvector-spans")
        self.play(t.animate.set_value(0.0), FadeOut(off_span, arr_off, off_note), run_time=0.7)
        self.play(Create(span1), Create(span2), FadeIn(arr_e1, arr_e2), run_time=0.9)

        eig_notes = VGroup(
            MathTex(r"\lambda_1 = 2.5\;\text{ along }(1,1)^T", font_size=25, color=GOLD_3B1B),
            MathTex(r"\lambda_2 = 1.0\;\text{ along }(-1,1)^T", font_size=25, color=TEAL_3B1B),
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.24)
        eig_notes_plate = make_floating_plate(eig_notes, accent=GOLD_3B1B, buff=0.18).to_corner(DR, buff=0.36)

        self.play(
            t.animate.set_value(1.0),
            FadeIn(eig_notes_plate),
            run_time=2.8,
            rate_func=rate_functions.ease_in_out_cubic,
        )
        self.play(Flash(to_pt(A @ v_eig1), color=GOLD_3B1B, line_length=0.24), run_time=0.6)
        self.wait(1.0)

        # ── Chapter 3: Orthogonal projection onto a subspace ──
        rec.mark(self, "orthogonal-projection")
        self.play(FadeOut(span1, span2, arr_e1, arr_e2, eigen_plate, mat_plate, eig_notes_plate), run_time=0.8)

        u = np.array([2.9, 1.15])
        u_hat = u / np.linalg.norm(u)
        v_raw = np.array([1.25, 2.75])
        v_proj = float(np.dot(v_raw, u_hat)) * u_hat

        subspace_line = add_glow(Line(to_pt(-1.8 * u), to_pt(1.8 * u), color=BLUE_3B1B, stroke_width=2.8), BLUE_3B1B, factor=0.8)
        u_arrow = Arrow(to_pt(np.zeros(2)), to_pt(u), buff=0, color=BLUE_3B1B, stroke_width=4.2, tip_length=0.2)
        v_arrow = Arrow(to_pt(np.zeros(2)), to_pt(v_raw), buff=0, color=VIOLET_3B1B, stroke_width=4.8, tip_length=0.22)
        proj_arrow = Arrow(to_pt(np.zeros(2)), to_pt(v_proj), buff=0, color=EMERALD_3B1B, stroke_width=5.4, tip_length=0.22)
        err_line = DashedLine(to_pt(v_proj), to_pt(v_raw), color=CORAL_3B1B, stroke_width=3.2)

        perp_dir = (v_raw - v_proj) / np.linalg.norm(v_raw - v_proj)
        sq = 0.28
        ra_marker = VMobject(color=GOLD_3B1B, stroke_width=2.4).set_points_as_corners([
            to_pt(v_proj + sq * u_hat),
            to_pt(v_proj + sq * u_hat + sq * perp_dir),
            to_pt(v_proj + sq * perp_dir),
        ])

        lbl_v = MathTex(r"\mathbf{v}", font_size=30, color=VIOLET_3B1B).next_to(to_pt(v_raw), UL, buff=0.12)
        lbl_p = MathTex(r"\hat{\mathbf{v}}", font_size=30, color=EMERALD_3B1B).next_to(to_pt(v_proj), DOWN, buff=0.16)
        lbl_e = MathTex(r"\mathbf{e} \perp \mathbf{u}", font_size=26, color=CORAL_3B1B).next_to(
            to_pt(0.5 * (v_proj + v_raw)), RIGHT, buff=0.14
        )

        proj_eq = MathTex(
            r"\hat{\mathbf{v}}", r" = ", r"\frac{\mathbf{v}\cdot\mathbf{u}}{\mathbf{u}\cdot\mathbf{u}}\,\mathbf{u}",
            font_size=34,
            color=TEXT_LIGHT,
        )
        proj_eq[0].set_color(EMERALD_3B1B)
        proj_plate = make_floating_plate(proj_eq, accent=EMERALD_3B1B, buff=0.2).to_corner(UR, buff=0.38)

        err_group = VGroup(
            MathTex(r"\mathbf{e} = \mathbf{v} - \hat{\mathbf{v}},\quad \mathbf{e}\cdot\mathbf{u}=0", font_size=24, color=CORAL_3B1B),
            Text("Shortest distance = least-squares fit", font=SANS_FONT, font_size=17, color=GOLD_3B1B),
        ).arrange(DOWN, buff=0.2)
        err_plate = make_floating_plate(err_group, accent=CORAL_3B1B, buff=0.18).to_corner(DR, buff=0.36)

        self.play(Create(subspace_line), Create(u_arrow), Create(v_arrow), FadeIn(lbl_v, proj_plate), run_time=1.3)
        self.play(Create(err_line), Create(ra_marker), GrowArrow(proj_arrow), FadeIn(lbl_p, lbl_e, err_plate), run_time=1.6)
        self.wait(2.0)

        rec.save(self)
