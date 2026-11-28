"""Scene 3: Calculus — Integration: Riemann Sums to Fundamental Theorem of Calculus.

Authentic 3Blue1Brown style: glowing curve above gradient Riemann rectangles, Brace
calling out Δt width, gold slice dA ≈ f(x)dx linked to accumulation curve F(x).
"""

from __future__ import annotations

import numpy as np
from manim import *  # noqa: F403

from visuals.theme import (
    BLUE_3B1B,
    BLUE_DEEP,
    GOLD_3B1B,
    GREEN_3B1B,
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


def g(x: float) -> float:
    return 0.65 + 0.55 * np.sin(1.25 * x) + 0.14 * x


def G(x: float, a: float = 0.4) -> float:
    def anti(u: float) -> float:
        return 0.65 * u - (0.55 / 1.25) * np.cos(1.25 * u) + 0.07 * u * u

    return float(anti(x) - anti(a))


class CalcRiemannFTC(Scene):
    def construct(self) -> None:
        apply_theme(self)
        rec = ChapterRecorder("calc-riemann-ftc")

        # ── Chapter 1: Discrete Riemann rectangles with Δt brace ──
        rec.mark(self, "riemann-rectangles")
        header = make_header("2WBB0 · C5 Integration", "Riemann Sums to the Fundamental Theorem")
        self.play(FadeIn(header, shift=DOWN * 0.1), run_time=0.6)

        a, b = 0.4, 4.4

        top_axes = make_axes([0, 5.0, 1], [0, 2.2, 1], 7.6, 2.75).move_to(np.array([-2.1, 1.15, 0.0]))
        top_grid = make_backdrop_grid(top_axes, opacity=0.18)
        f_lbl = MathTex(r"f(t)", font_size=25, color=BLUE_3B1B).next_to(top_axes.y_axis.get_end(), RIGHT, buff=0.12)
        curve_core = top_axes.plot(g, x_range=[0.1, 4.75], color=BLUE_3B1B, stroke_width=3.6)
        curve = add_glow(curve_core, BLUE_3B1B, factor=0.9).set_z_index(5)

        a_lbl = MathTex("a", font_size=22, color=TEXT_MUTED).next_to(top_axes.c2p(a, 0), DOWN, buff=0.12)
        b_lbl = MathTex("b", font_size=22, color=TEXT_MUTED).next_to(top_axes.c2p(b, 0), DOWN, buff=0.12)

        def make_rects(n: int) -> VGroup:
            return top_axes.get_riemann_rectangles(
                curve_core,
                x_range=[a, b],
                dx=(b - a) / n,
                input_sample_type="center",
                color=(BLUE_DEEP, TEAL_3B1B, GREEN_3B1B),
                fill_opacity=0.66,
                stroke_width=1.0 if n <= 16 else 0.35,
                stroke_color=TEXT_LIGHT,
            ).set_z_index(2)

        rects = make_rects(4)
        dt_brace = Brace(rects[1], DOWN, buff=0.06, color=GOLD_3B1B)
        dt_lbl = MathTex(r"\Delta t", font_size=22, color=GOLD_3B1B).next_to(dt_brace, DOWN, buff=0.06)

        sum_eq = MathTex(r"\sum_{i=1}^{n}", r"\,f(t_i)\,", r"\Delta t", font_size=34, color=TEXT_LIGHT)
        sum_eq[1].set_color(BLUE_3B1B)
        sum_eq[2].set_color(GOLD_3B1B)
        sum_plate = make_floating_plate(sum_eq, accent=TEAL_3B1B).move_to(np.array([4.35, 1.55, 0.0]))
        n_badge = MathTex(r"n = 4", font_size=30, color=GOLD_3B1B).next_to(sum_plate, DOWN, buff=0.35)

        self.play(FadeIn(top_grid), Create(top_axes), FadeIn(f_lbl, a_lbl, b_lbl), Create(curve), run_time=1.3)
        self.play(FadeIn(rects, lag_ratio=0.12), GrowFromCenter(dt_brace), Write(dt_lbl), FadeIn(sum_plate, n_badge), run_time=1.3)
        self.wait(0.6)

        # ── Chapter 2: Refining Δt -> 0 converges to exact integral ──
        rec.mark(self, "limit-integral")
        self.play(FadeOut(dt_brace, dt_lbl), run_time=0.35)
        for n in (8, 16, 40):
            new_rects = make_rects(n)
            new_n = MathTex(rf"n = {n}", font_size=30, color=GOLD_3B1B).move_to(n_badge)
            self.play(Transform(rects, new_rects), Transform(n_badge, new_n), run_time=1.1, rate_func=rate_functions.ease_in_out_cubic)

        smooth_area = top_axes.get_area(curve_core, x_range=[a, b], color=(BLUE_DEEP, TEAL_3B1B), opacity=0.52).set_z_index(2)
        int_eq = MathTex(r"\int_a^b", r"\,f(t)\,", r"dt", font_size=38, color=TEXT_LIGHT)
        int_eq[1].set_color(BLUE_3B1B)
        int_eq[2].set_color(GOLD_3B1B)
        int_plate = make_floating_plate(int_eq, accent=BLUE_3B1B).move_to(sum_plate)
        inf_badge = MathTex(r"n \to \infty,\;\;\Delta t \to 0", font_size=24, color=GOLD_3B1B).move_to(n_badge)
        self.play(FadeOut(rects), FadeIn(smooth_area), FadeTransform(sum_plate, int_plate), Transform(n_badge, inf_badge), run_time=1.15)
        self.wait(0.7)

        # ── Chapter 3: Fundamental Theorem — slice dA ≈ f(x)dx builds F(x) ──
        rec.mark(self, "ftc-accumulation")
        bot_axes = make_axes([0, 5.0, 1], [0, 5.5, 2], 7.6, 2.45).move_to(np.array([-2.1, -2.1, 0.0]))
        bot_grid = make_backdrop_grid(bot_axes, opacity=0.18)
        F_lbl = MathTex(r"F(x) = \int_a^x f(t)\,dt", font_size=24, color=VIOLET_3B1B).next_to(
            bot_axes.y_axis.get_end(), RIGHT, buff=0.14
        )
        self.play(FadeOut(smooth_area), FadeIn(bot_grid), Create(bot_axes), Write(F_lbl), run_time=1.0)

        x_end = ValueTracker(a + 0.05)

        dynamic_area = always_redraw(
            lambda: top_axes.get_area(
                curve_core,
                x_range=[a, max(x_end.get_value(), a + 0.02)],
                color=(BLUE_DEEP, TEAL_3B1B),
                opacity=0.45,
            ).set_z_index(2)
        )
        slice_strip = always_redraw(
            lambda: Polygon(
                top_axes.c2p(x_end.get_value(), 0),
                top_axes.c2p(x_end.get_value() + 0.14, 0),
                top_axes.c2p(x_end.get_value() + 0.14, g(x_end.get_value())),
                top_axes.c2p(x_end.get_value(), g(x_end.get_value())),
                fill_color=GOLD_3B1B,
                fill_opacity=0.88,
                stroke_color=GOLD_3B1B,
                stroke_width=1.4,
            ).set_z_index(4)
        )
        acc_curve = always_redraw(
            lambda: add_glow(
                bot_axes.plot(lambda u: G(u, a), x_range=[a, max(x_end.get_value(), a + 0.02)], color=VIOLET_3B1B, stroke_width=3.8),
                VIOLET_3B1B,
                factor=0.85,
            )
        )
        acc_dot = always_redraw(
            lambda: VGroup(
                Dot(bot_axes.c2p(x_end.get_value(), G(x_end.get_value(), a)), color=GOLD_3B1B, radius=0.14, fill_opacity=0.28),
                Dot(bot_axes.c2p(x_end.get_value(), G(x_end.get_value(), a)), color=GOLD_3B1B, radius=0.075),
            )
        )
        link_line = always_redraw(
            lambda: DashedLine(
                top_axes.c2p(x_end.get_value(), 0),
                bot_axes.c2p(x_end.get_value(), G(x_end.get_value(), a)),
                color=GOLD_3B1B,
                stroke_width=1.5,
                stroke_opacity=0.72,
            )
        )

        ftc_eq = MathTex(r"\frac{d}{dx}", r"\int_a^x f(t)\,dt", r" = ", r"f(x)", font_size=30, color=TEXT_LIGHT)
        ftc_eq[1].set_color(VIOLET_3B1B)
        ftc_eq[3].set_color(BLUE_3B1B)
        ftc_plate = make_floating_plate(ftc_eq, accent=GOLD_3B1B).move_to(np.array([4.35, -1.85, 0.0]))
        slice_caption = MathTex(r"dA", r" \approx ", r"f(x)", r"\,dx", font_size=26, color=TEXT_LIGHT).next_to(ftc_plate, UP, buff=0.3)
        slice_caption[0].set_color(GOLD_3B1B)
        slice_caption[2].set_color(BLUE_3B1B)

        self.add(dynamic_area, slice_strip, acc_curve, link_line, acc_dot)
        self.play(FadeIn(ftc_plate, slice_caption), run_time=0.8)
        self.play(x_end.animate.set_value(b - 0.14), run_time=4.4, rate_func=rate_functions.ease_in_out_cubic)
        self.wait(1.6)

        rec.save(self)
