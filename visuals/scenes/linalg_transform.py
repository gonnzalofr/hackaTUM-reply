"""Scene 5: Linear Algebra (Math 1) — Matrix Transformations, Basis & Determinant Area.

Iconic 3Blue1Brown Essence-of-Linear-Algebra look: full-bleed transforming cyan grid,
green i-hat & coral j-hat with live column-colored matrix floating cleanly over obsidian plates.
"""

from __future__ import annotations

import numpy as np
from manim import *  # noqa: F403

from visuals.theme import (
    BLUE_3B1B,
    CORAL_3B1B,
    GOLD_3B1B,
    GRID_MUTED,
    GRID_SUBTLE,
    TEAL_3B1B,
    TEXT_LIGHT,
    TEXT_MUTED,
    VIOLET_3B1B,
    ChapterRecorder,
    apply_theme,
    make_colored_matrix_2x2,
    make_floating_plate,
    make_header,
)


def lerp_matrix(t: float, m0: np.ndarray, m1: np.ndarray) -> np.ndarray:
    return (1.0 - t) * m0 + t * m1


class LinalgMatrixTransform(Scene):
    def construct(self) -> None:
        apply_theme(self)
        rec = ChapterRecorder("linalg-matrix-transform")

        # ── Chapter 1: Full-bleed grid & column-colored basis vectors ──
        rec.mark(self, "basis-vectors")
        center = np.array([-0.5, -0.25, 0.0])
        scale = 0.92

        ghost_grid = NumberPlane(
            x_range=[-9, 9, 1],
            y_range=[-5, 5, 1],
            x_length=18 * scale,
            y_length=10 * scale,
            background_line_style={"stroke_color": GRID_MUTED, "stroke_width": 1.0, "stroke_opacity": 0.55},
            axis_config={"stroke_color": GRID_SUBTLE, "stroke_width": 1.3},
        ).move_to(center)

        active_grid = NumberPlane(
            x_range=[-7, 7, 1],
            y_range=[-5, 5, 1],
            x_length=14 * scale,
            y_length=10 * scale,
            background_line_style={"stroke_color": BLUE_3B1B, "stroke_width": 1.45, "stroke_opacity": 0.52},
            axis_config={"stroke_color": BLUE_3B1B, "stroke_width": 2.1},
        ).move_to(center)

        def to_scene(vec2: np.ndarray) -> np.ndarray:
            return center + np.array([vec2[0] * scale, vec2[1] * scale, 0.0])

        M_I = np.eye(2)
        M_A = np.array([[2.0, 1.0], [0.5, 1.5]])
        M_SING = np.array([[1.8, 0.9], [0.9, 0.45]])

        m_tracker = ValueTracker(0.0)
        cur_start = [M_I]
        cur_end = [M_A]
        current_M = lambda: lerp_matrix(m_tracker.get_value(), cur_start[0], cur_end[0])

        unit_poly = always_redraw(
            lambda: Polygon(
                to_scene(np.array([0.0, 0.0])),
                to_scene(current_M() @ np.array([1.0, 0.0])),
                to_scene(current_M() @ np.array([1.0, 1.0])),
                to_scene(current_M() @ np.array([0.0, 1.0])),
                fill_color=GOLD_3B1B,
                fill_opacity=0.34,
                stroke_color=GOLD_3B1B,
                stroke_width=2.4,
            )
        )
        i_vec = always_redraw(
            lambda: Arrow(
                to_scene(np.zeros(2)),
                to_scene(current_M() @ np.array([1.0, 0.0])),
                buff=0,
                color=TEAL_3B1B,
                stroke_width=4.8,
                tip_length=0.22,
            )
        )
        j_vec = always_redraw(
            lambda: Arrow(
                to_scene(np.zeros(2)),
                to_scene(current_M() @ np.array([0.0, 1.0])),
                buff=0,
                color=CORAL_3B1B,
                stroke_width=4.8,
                tip_length=0.22,
            )
        )
        v_vec = always_redraw(
            lambda: Arrow(
                to_scene(np.zeros(2)),
                to_scene(current_M() @ np.array([1.0, 1.0])),
                buff=0,
                color=VIOLET_3B1B,
                stroke_width=4.0,
                tip_length=0.2,
            )
        )
        i_lbl = always_redraw(
            lambda: MathTex(r"\hat{\imath}", font_size=26, color=TEAL_3B1B).next_to(
                to_scene(current_M() @ np.array([1.0, 0.0])), DR, buff=0.08
            )
        )
        j_lbl = always_redraw(
            lambda: MathTex(r"\hat{\jmath}", font_size=26, color=CORAL_3B1B).next_to(
                to_scene(current_M() @ np.array([0.0, 1.0])), UL, buff=0.08
            )
        )

        header = make_header("5EZA0 Math 1 · Matrices", "Linear Transformations & Determinant as Area")
        header_bg = BackgroundRectangle(header, color="#04060A", fill_opacity=0.82, buff=0.14)

        mat_A_grp = make_colored_matrix_2x2(2.0, 1.0, 0.5, 1.5, label="A", font_size=34)
        mat_plate = make_floating_plate(mat_A_grp, accent=BLUE_3B1B, buff=0.2).to_corner(UR, buff=0.38)

        det_lbl = MathTex(r"\det(M) =", font_size=30, color=GOLD_3B1B)
        det_num = DecimalNumber(1.0, num_decimal_places=2, font_size=30, color=GOLD_3B1B)

        def update_det(m: DecimalNumber) -> None:
            val = float(np.linalg.det(current_M()))
            m.set_value(val)
            m.set_color(GOLD_3B1B if abs(val) > 0.08 else CORAL_3B1B)

        det_num.add_updater(update_det)
        det_row = VGroup(det_lbl, det_num).arrange(RIGHT, buff=0.16)
        det_plate = make_floating_plate(det_row, accent=GOLD_3B1B, buff=0.18).next_to(mat_plate, DOWN, buff=0.28, aligned_edge=RIGHT)

        col_hint = MathTex(r"A\hat{\imath}", r",\;\;", r"A\hat{\jmath}", font_size=26, color=TEXT_MUTED)
        col_hint[0].set_color(TEAL_3B1B)
        col_hint[2].set_color(CORAL_3B1B)
        col_plate = make_floating_plate(col_hint, buff=0.14).to_corner(DL, buff=0.34)

        self.play(FadeIn(ghost_grid, active_grid), run_time=0.9)
        self.add(unit_poly, i_vec, j_vec, v_vec, i_lbl, j_lbl)
        self.play(FadeIn(header_bg, header, mat_plate, det_plate, col_plate), run_time=0.9)
        self.wait(0.8)

        # ── Chapter 2: Apply matrix A — parallel grid morph & area = |det(A)| ──
        rec.mark(self, "apply-matrix")
        self.play(
            ApplyMatrix(M_A, active_grid, about_point=center),
            m_tracker.animate.set_value(1.0),
            run_time=3.4,
            rate_func=rate_functions.ease_in_out_cubic,
        )
        area_eq = MathTex(r"\text{Area} = |\det(A)| = 2.50", font_size=28, color=GOLD_3B1B)
        area_plate = make_floating_plate(area_eq, accent=GOLD_3B1B, buff=0.18).to_corner(DR, buff=0.36)
        self.play(FadeIn(area_plate, shift=UP * 0.14), run_time=0.7)
        self.wait(1.3)

        # ── Chapter 3: Singular matrix (det = 0) squashes 2D plane onto a 1D line ──
        rec.mark(self, "singular-collapse")
        mat_B_grp = make_colored_matrix_2x2(1.8, 0.9, 0.9, 0.45, label="B", font_size=34)
        mat_B_plate = make_floating_plate(mat_B_grp, accent=CORAL_3B1B, buff=0.2).move_to(mat_plate)

        cur_start[0] = M_A
        cur_end[0] = M_SING
        m_tracker.set_value(0.0)
        rel_mat = M_SING @ np.linalg.inv(M_A)

        collapse_eq = MathTex(r"\det(B)=0 \;\Rightarrow\; \text{rank } 1\text{ (not invertible)}", font_size=26, color=CORAL_3B1B)
        collapse_plate = make_floating_plate(collapse_eq, accent=CORAL_3B1B, buff=0.18).to_corner(DR, buff=0.36)

        self.play(
            FadeTransform(mat_plate, mat_B_plate),
            ApplyMatrix(rel_mat, active_grid, about_point=center),
            m_tracker.animate.set_value(1.0),
            run_time=3.5,
            rate_func=rate_functions.ease_in_out_cubic,
        )
        self.play(FadeTransform(area_plate, collapse_plate), run_time=0.7)
        self.wait(1.8)

        rec.save(self)
