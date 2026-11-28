"""Scene 4: 3D Render — Surfaces, Partial Derivatives, Tangent Plane & Gradient.

Authentic 3Blue1Brown 3D craft: multi-stop height-colored Gaussian surface
(`set_fill_by_value`), glowing partial slice curves, translucent golden tangent
plane, 3D floor gradient vector, and floating obsidian equations.
"""

from __future__ import annotations

import numpy as np
from manim import *  # noqa: F403

from visuals.theme import (
    AXIS_COLOR,
    BLUE_3B1B,
    BLUE_DEEP,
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


def surf_z(x: float, y: float) -> float:
    return float(2.2 * np.exp(-0.34 * (x * x + y * y)))


def grad_surf(x: float, y: float) -> tuple[float, float]:
    val = surf_z(x, y)
    return (-0.68 * x * val, -0.68 * y * val)


class Calc3DGradientSurface(ThreeDScene):
    def construct(self) -> None:
        apply_theme(self)
        rec = ChapterRecorder("calc-3d-gradient-surface")

        self.set_camera_orientation(phi=64 * DEGREES, theta=-48 * DEGREES, zoom=0.92)

        # ── Chapter 1: Height-colored 3D scalar surface z = f(x, y) ──
        rec.mark(self, "surface-3d")
        header = make_header("2WBB0 → 5EZA0 · 3D", "3D Surface, Partial Derivatives & Gradient")
        self.add_fixed_in_frame_mobjects(header)
        self.play(FadeIn(header), run_time=0.6)

        axes = ThreeDAxes(
            x_range=[-2.6, 2.6, 1],
            y_range=[-2.6, 2.6, 1],
            z_range=[0, 2.6, 1],
            x_length=5.8,
            y_length=5.8,
            z_length=3.5,
            axis_config={"color": AXIS_COLOR, "stroke_width": 1.4, "tip_width": 0.14, "tip_height": 0.18},
        ).shift(DOWN * 0.45)

        surface = Surface(
            lambda u, v: axes.c2p(u, v, surf_z(u, v)),
            u_range=[-2.2, 2.2],
            v_range=[-2.2, 2.2],
            resolution=(26, 26),
            fill_opacity=0.82,
            stroke_color=BLUE_3B1B,
            stroke_width=0.35,
            stroke_opacity=0.45,
        )
        surface.set_fill_by_value(
            axes=axes,
            colorscale=[(BLUE_DEEP, 0.08), (BLUE_3B1B, 0.8), (TEAL_3B1B, 1.55), (GOLD_3B1B, 2.2)],
            axis=2,
        )

        eq_surf = MathTex(r"z = f(x,y) = 2.2\,e^{-0.34(x^2+y^2)}", font_size=26, color=TEXT_LIGHT)
        eq_surf_plate = make_floating_plate(eq_surf, accent=BLUE_3B1B).to_corner(DL, buff=0.34)
        self.add_fixed_in_frame_mobjects(eq_surf_plate)

        self.play(Create(axes), Create(surface), FadeIn(eq_surf_plate), run_time=2.2)
        self.begin_ambient_camera_rotation(rate=0.22)
        self.wait(2.2)

        # ── Chapter 2: Partial derivative slice curves ──
        rec.mark(self, "partial-slices")
        x0, y0 = 0.85, -0.75
        z0 = surf_z(x0, y0)
        fx, fy = grad_surf(x0, y0)

        x_slice = ParametricFunction(
            lambda t: axes.c2p(t, y0, surf_z(t, y0) + 0.015),
            t_range=[-2.1, 2.1],
            color=TEAL_3B1B,
            stroke_width=5.2,
        )
        y_slice = ParametricFunction(
            lambda t: axes.c2p(x0, t, surf_z(x0, t) + 0.015),
            t_range=[-2.1, 2.1],
            color=CORAL_3B1B,
            stroke_width=5.2,
        )
        pt = Dot3D(point=axes.c2p(x0, y0, z0), color=GOLD_3B1B, radius=0.11)

        partials_eq = MathTex(r"\frac{\partial f}{\partial x}", r",\;\;", r"\frac{\partial f}{\partial y}", r"\;\text{= slice slopes}", font_size=26, color=TEXT_LIGHT)
        partials_eq[0].set_color(TEAL_3B1B)
        partials_eq[2].set_color(CORAL_3B1B)
        partials_plate = make_floating_plate(partials_eq, accent=TEAL_3B1B).to_corner(DR, buff=0.34)
        self.add_fixed_in_frame_mobjects(partials_plate)

        self.play(Create(x_slice), Create(y_slice), FadeIn(pt), FadeIn(partials_plate), run_time=2.0)
        self.wait(1.8)

        # ── Chapter 3: Tangent plane & steepest-ascent floor gradient ──
        rec.mark(self, "tangent-plane-gradient")
        tangent_plane = Surface(
            lambda u, v: axes.c2p(x0 + u, y0 + v, z0 + fx * u + fy * v),
            u_range=[-0.85, 0.85],
            v_range=[-0.85, 0.85],
            resolution=(6, 6),
            fill_opacity=0.52,
            checkerboard_colors=[GOLD_3B1B, "#EAB308"],
            stroke_color=GOLD_3B1B,
            stroke_width=1.0,
        )

        base_pt = axes.c2p(x0, y0, 0.02)
        grad_end_base = axes.c2p(x0 + 0.95 * fx, y0 + 0.95 * fy, 0.02)
        drop_line = DashedLine(axes.c2p(x0, y0, z0), base_pt, color=GOLD_3B1B, stroke_width=2.0)
        grad_arrow = Arrow3D(start=base_pt, end=grad_end_base, color=EMERALD_3B1B, thickness=0.042)

        grad_eq = MathTex(
            r"\nabla f = \begin{bmatrix}\partial f/\partial x \\ \partial f/\partial y\end{bmatrix}",
            r"\;\text{(steepest ascent)}",
            font_size=25,
            color=TEXT_LIGHT,
        )
        grad_eq[0].set_color(EMERALD_3B1B)
        grad_plate = make_floating_plate(grad_eq, accent=EMERALD_3B1B).to_corner(DR, buff=0.34)
        self.add_fixed_in_frame_mobjects(grad_plate)

        self.play(
            FadeOut(partials_plate),
            Create(tangent_plane),
            Create(drop_line),
            Create(grad_arrow),
            FadeIn(grad_plate),
            run_time=2.0,
        )
        self.wait(4.2)
        self.stop_ambient_camera_rotation()
        self.wait(0.8)

        rec.save(self)
