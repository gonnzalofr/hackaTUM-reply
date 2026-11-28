"""Scene 1: Pre-Calculus & Complex Prep — Unit Circle, Trig Waves & Euler's Formula.

Authentic 3Blue1Brown obsidian aesthetic: glowing unit circle, translucent golden angle
sector, color-matched sin/cos projections, and symbol-colored Euler's formula.
"""

from __future__ import annotations

import numpy as np
from manim import *  # noqa: F403

from visuals.theme import (
    BLUE_3B1B,
    BLUE_DEEP,
    CORAL_3B1B,
    GOLD_3B1B,
    TEAL_3B1B,
    TEXT_LIGHT,
    TEXT_MUTED,
    VIOLET_3B1B,
    ChapterRecorder,
    add_glow,
    apply_theme,
    make_axes,
    make_backdrop_grid,
    make_floating_plate,
    make_header,
)


class PrecalcUnitCircleEuler(Scene):
    def construct(self) -> None:
        apply_theme(self)
        rec = ChapterRecorder("precalc-unit-circle-euler")

        # ── Chapter 1: Circular motion defines cos(theta) and sin(theta) ──
        rec.mark(self, "unit-circle")
        header = make_header("2WBB0 · Pre-Calc & C14", "Unit Circle, Trig Waves & Euler's Formula")
        self.play(FadeIn(header, shift=DOWN * 0.1), run_time=0.6)

        circle_origin = np.array([-3.85, -0.25, 0.0])
        radius = 1.9

        c_axes = make_axes([-1.35, 1.35, 1], [-1.35, 1.35, 1], 2.7 * radius, 2.7 * radius).move_to(circle_origin)
        c_grid = make_backdrop_grid(c_axes, opacity=0.18)
        unit_circle = add_glow(Circle(radius=radius, color=BLUE_3B1B, stroke_width=2.6).move_to(circle_origin), BLUE_3B1B)

        re_lbl = MathTex(r"\text{Re}\;(\cos\theta)", font_size=22, color=TEAL_3B1B).next_to(
            c_axes.x_axis.get_end(), DOWN, buff=0.14
        )
        im_lbl = MathTex(r"\text{Im}\;(\sin\theta)", font_size=22, color=CORAL_3B1B).next_to(
            c_axes.y_axis.get_end(), RIGHT, buff=0.14
        )

        wave_axes = make_axes([0, TAU + 0.3, PI / 2], [-1.35, 1.35, 1], 6.3, 2.7 * radius).move_to(
            np.array([2.75, -0.25, 0.0])
        )
        wave_grid = make_backdrop_grid(wave_axes, opacity=0.18)
        pi_ticks = VGroup(
            MathTex(r"\frac{\pi}{2}", font_size=19, color=TEXT_MUTED).next_to(wave_axes.c2p(PI / 2, 0), DOWN, buff=0.14),
            MathTex(r"\pi", font_size=22, color=TEXT_MUTED).next_to(wave_axes.c2p(PI, 0), DOWN, buff=0.16),
            MathTex(r"2\pi", font_size=22, color=TEXT_MUTED).next_to(wave_axes.c2p(TAU, 0), DOWN, buff=0.16),
            MathTex(r"\theta", font_size=24, color=GOLD_3B1B).next_to(wave_axes.x_axis.get_end(), RIGHT, buff=0.1),
        )

        theta = ValueTracker(0.01)

        def circle_point(angle: float) -> np.ndarray:
            return circle_origin + np.array([radius * np.cos(angle), radius * np.sin(angle), 0.0])

        angle_sector = always_redraw(
            lambda: Sector(
                radius=0.52,
                start_angle=0,
                angle=min(theta.get_value(), TAU - 0.005),
                arc_center=circle_origin,
                fill_color=GOLD_3B1B,
                fill_opacity=0.22,
                stroke_color=GOLD_3B1B,
                stroke_width=1.8,
            )
        )
        cos_seg = always_redraw(
            lambda: Line(
                circle_origin,
                circle_origin + np.array([radius * np.cos(theta.get_value()), 0.0, 0.0]),
                color=TEAL_3B1B,
                stroke_width=4.6,
            )
        )
        sin_seg = always_redraw(
            lambda: Line(
                circle_origin + np.array([radius * np.cos(theta.get_value()), 0.0, 0.0]),
                circle_point(theta.get_value()),
                color=CORAL_3B1B,
                stroke_width=4.6,
            )
        )
        radius_vec = always_redraw(
            lambda: Arrow(
                circle_origin,
                circle_point(theta.get_value()),
                buff=0,
                color=GOLD_3B1B,
                stroke_width=3.2,
                tip_length=0.2,
            )
        )
        dot_glow = always_redraw(
            lambda: VGroup(
                Dot(circle_point(theta.get_value()), color=GOLD_3B1B, radius=0.16, fill_opacity=0.25),
                Dot(circle_point(theta.get_value()), color=GOLD_3B1B, radius=0.075),
            )
        )

        self.play(FadeIn(c_grid), Create(c_axes), Create(unit_circle), FadeIn(re_lbl, im_lbl), run_time=1.3)
        self.add(angle_sector, cos_seg, sin_seg, radius_vec, dot_glow)
        self.play(theta.animate.set_value(PI / 3), run_time=1.4, rate_func=rate_functions.ease_in_out_cubic)

        coord_tag = MathTex(r"(", r"\cos\theta", r",\, ", r"\sin\theta", r")", font_size=26, color=TEXT_LIGHT)
        coord_tag[1].set_color(TEAL_3B1B)
        coord_tag[3].set_color(CORAL_3B1B)
        coord_tag.next_to(circle_point(PI / 3), UR, buff=0.14)
        self.play(Write(coord_tag), run_time=0.65)
        self.wait(0.55)

        # ── Chapter 2: Unwinding circular height into sine & cosine waves ──
        rec.mark(self, "trig-waves")
        self.play(FadeOut(coord_tag), FadeIn(wave_grid), Create(wave_axes), FadeIn(pi_ticks), run_time=1.0)

        sin_curve = always_redraw(
            lambda: add_glow(
                wave_axes.plot(np.sin, x_range=[0, max(theta.get_value(), 0.02)], color=CORAL_3B1B, stroke_width=3.4),
                CORAL_3B1B,
                factor=0.8,
            )
        )
        cos_curve = always_redraw(
            lambda: wave_axes.plot(
                np.cos,
                x_range=[0, max(theta.get_value(), 0.02)],
                color=TEAL_3B1B,
                stroke_width=2.6,
                stroke_opacity=0.85,
            )
        )
        connector = always_redraw(
            lambda: DashedLine(
                circle_point(theta.get_value()),
                wave_axes.c2p(theta.get_value(), np.sin(theta.get_value())),
                color=CORAL_3B1B,
                stroke_width=1.6,
                dash_length=0.1,
                stroke_opacity=0.78,
            )
        )
        wave_dot = always_redraw(
            lambda: VGroup(
                Dot(wave_axes.c2p(theta.get_value(), np.sin(theta.get_value())), color=CORAL_3B1B, radius=0.14, fill_opacity=0.25),
                Dot(wave_axes.c2p(theta.get_value(), np.sin(theta.get_value())), color=CORAL_3B1B, radius=0.07),
            )
        )

        legend = VGroup(
            MathTex(r"\sin\theta", font_size=26, color=CORAL_3B1B),
            MathTex(r"\cos\theta", font_size=26, color=TEAL_3B1B),
        ).arrange(RIGHT, buff=0.45)
        legend.next_to(wave_axes, UP, buff=0.12).shift(RIGHT * 1.5)

        self.play(theta.animate.set_value(0.02), run_time=0.4)
        self.add(cos_curve, sin_curve, connector, wave_dot)
        self.play(FadeIn(legend), run_time=0.4)
        self.play(theta.animate.set_value(TAU), run_time=4.8, rate_func=linear)
        self.wait(0.6)

        # ── Chapter 3: Symbol-colored Euler's formula on the complex plane ──
        rec.mark(self, "euler-rotation")
        euler_eq = MathTex(
            r"e^{i", r"\theta", r"}", r" = ", r"\cos\theta", r" + i", r"\sin\theta",
            font_size=36,
            color=TEXT_LIGHT,
        )
        euler_eq[0].set_color(VIOLET_3B1B)
        euler_eq[1].set_color(GOLD_3B1B)
        euler_eq[2].set_color(VIOLET_3B1B)
        euler_eq[4].set_color(TEAL_3B1B)
        euler_eq[6].set_color(CORAL_3B1B)
        euler_plate = make_floating_plate(euler_eq, accent=VIOLET_3B1B, buff=0.2).to_edge(DOWN, buff=0.35).shift(RIGHT * 2.4)

        self.play(FadeIn(euler_plate, shift=UP * 0.15), run_time=0.85)
        self.play(theta.animate.set_value(PI), run_time=1.8, rate_func=rate_functions.ease_in_out_cubic)

        id_eq = MathTex(r"\theta = \pi", r"\;\Longrightarrow\;", r"e^{i\pi} + 1 = 0", font_size=30, color=TEXT_LIGHT)
        id_eq[0].set_color(GOLD_3B1B)
        id_eq[2].set_color(GOLD_3B1B)
        id_plate = make_floating_plate(id_eq, accent=GOLD_3B1B, buff=0.16).next_to(euler_plate, UP, buff=0.24)
        pi_ring = add_glow(Circle(radius=0.2, color=GOLD_3B1B, stroke_width=2.6).move_to(circle_point(PI)), GOLD_3B1B)

        self.play(Create(pi_ring), FadeIn(id_plate, shift=UP * 0.12), run_time=0.95)
        self.play(Flash(circle_point(PI), color=GOLD_3B1B, line_length=0.26, num_lines=12), run_time=0.7)
        self.wait(1.6)

        rec.save(self)
