"""Scene 7: Linear Algebra 3D — Systems of Equations as Intersecting Planes in R^3.

Maps to TU/e 5EZA0 Math 1 (Systems of Linear Equations, Row Reduction & Rank).
Authentic 3Blue1Brown ThreeDScene: native LaTeX Computer Modern headers, translucent
colored planes, glowing intersection line & unique point, then parallel collapse.
"""

from __future__ import annotations

import numpy as np
from manim import *  # noqa: F403

from visuals.theme import (
    AXIS_COLOR,
    BLUE_3B1B,
    CORAL_3B1B,
    EMERALD_3B1B,
    GOLD_3B1B,
    TEAL_3B1B,
    TEXT_LIGHT,
    ChapterRecorder,
    apply_theme,
    make_floating_plate,
    make_header,
)


def make_plane_surface(axes: ThreeDAxes, normal: np.ndarray, rhs: float, col: str, span: float = 2.05) -> Surface:
    n = normal / np.linalg.norm(normal)
    p0 = (rhs / float(np.dot(normal, normal))) * normal
    ref = np.array([1.0, 0.0, 0.0]) if abs(n[0]) < 0.8 else np.array([0.0, 1.0, 0.0])
    e1 = np.cross(n, ref)
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(n, e1)
    return Surface(
        lambda u, v: axes.c2p(*(p0 + u * e1 + v * e2)),
        u_range=[-span, span],
        v_range=[-span, span],
        resolution=(8, 8),
        fill_opacity=0.44,
        checkerboard_colors=[col, col],
        stroke_color=col,
        stroke_width=0.7,
        stroke_opacity=0.75,
    )


class Linalg3DPlanes(ThreeDScene):
    def construct(self) -> None:
        apply_theme(self)
        rec = ChapterRecorder("linalg-3d-planes")

        self.set_camera_orientation(phi=64 * DEGREES, theta=-44 * DEGREES, zoom=0.9)

        # ── Chapter 1: Two planes intersect along a 1D line in R^3 ──
        rec.mark(self, "two-planes-line")
        header = make_header("5EZA0 Math 1 · 3D Systems", "Linear Systems as Intersecting Planes")
        self.add_fixed_in_frame_mobjects(header)
        self.play(FadeIn(header), run_time=0.55)

        axes = ThreeDAxes(
            x_range=[-2.8, 2.8, 1],
            y_range=[-2.8, 2.8, 1],
            z_range=[-2.8, 2.8, 1],
            x_length=5.6,
            y_length=5.6,
            z_length=4.5,
            axis_config={"color": AXIS_COLOR, "stroke_width": 1.4, "tip_width": 0.14, "tip_height": 0.18},
        ).shift(DOWN * 0.25)

        A = np.array([[1.0, 0.5, 0.4], [-0.4, 1.0, 0.3], [0.2, -0.3, 1.0]])
        b = np.array([1.2, 0.8, 0.7])
        sol = np.linalg.solve(A, b)

        p1 = make_plane_surface(axes, A[0], float(b[0]), BLUE_3B1B)
        p2 = make_plane_surface(axes, A[1], float(b[1]), TEAL_3B1B)
        p3 = make_plane_surface(axes, A[2], float(b[2]), CORAL_3B1B)

        line_dir = np.cross(A[0], A[1])
        line_dir /= np.linalg.norm(line_dir)
        inter_line = Line3D(
            start=axes.c2p(*(sol - 2.1 * line_dir)),
            end=axes.c2p(*(sol + 2.1 * line_dir)),
            color=GOLD_3B1B,
            thickness=0.025,
        )

        eq_two = MathTex(r"\text{2 planes} \;\Longrightarrow\; \text{1D line of solutions}", font_size=24, color=TEXT_LIGHT)
        plate_r = make_floating_plate(eq_two, accent=TEAL_3B1B).to_corner(DR, buff=0.34)
        eq_sys = MathTex(r"A\mathbf{x} = \mathbf{b}\;\;\text{in }\mathbb{R}^3", font_size=26, color=BLUE_3B1B)
        plate_l = make_floating_plate(eq_sys, accent=BLUE_3B1B).to_corner(DL, buff=0.34)
        self.add_fixed_in_frame_mobjects(plate_l, plate_r)

        self.play(Create(axes), FadeIn(plate_l), run_time=0.9)
        self.begin_ambient_camera_rotation(rate=0.22)
        self.play(Create(p1), Create(p2), run_time=1.4)
        self.play(Create(inter_line), FadeIn(plate_r), run_time=1.0)
        self.wait(1.0)

        # ── Chapter 2: Third independent plane pins down a unique 3D point ──
        rec.mark(self, "unique-point")
        hit = Dot3D(axes.c2p(float(sol[0]), float(sol[1]), float(sol[2])), color=GOLD_3B1B, radius=0.14)
        eq_uniq = MathTex(
            rf"\text{{rank}}(A)=3 \;\Longrightarrow\; \mathbf{{x}}^*=({sol[0]:.2f},\,{sol[1]:.2f},\,{sol[2]:.2f})^T",
            font_size=24,
            color=EMERALD_3B1B,
        )
        plate_uniq = make_floating_plate(eq_uniq, accent=EMERALD_3B1B).to_corner(DR, buff=0.34)
        self.add_fixed_in_frame_mobjects(plate_uniq)

        self.play(Create(p3), FadeIn(hit), FadeOut(plate_r), FadeIn(plate_uniq), run_time=1.6)
        self.wait(2.2)

        # ── Chapter 3: Parallel third plane yields inconsistent system (no solution) ──
        rec.mark(self, "parallel-inconsistent")
        p3_parallel = make_plane_surface(axes, A[0], float(b[0]) - 2.1, CORAL_3B1B)
        eq_inc = MathTex(r"\text{Parallel planes} \;\Longrightarrow\; \text{no common point}", font_size=24, color=CORAL_3B1B)
        plate_inc = make_floating_plate(eq_inc, accent=CORAL_3B1B).to_corner(DR, buff=0.34)
        self.add_fixed_in_frame_mobjects(plate_inc)

        self.play(
            FadeOut(hit, inter_line, plate_uniq),
            Transform(p3, p3_parallel),
            FadeIn(plate_inc),
            run_time=1.8,
        )
        self.wait(2.5)
        self.stop_ambient_camera_rotation()

        rec.save(self)
