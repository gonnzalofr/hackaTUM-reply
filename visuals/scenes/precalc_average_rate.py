"""Scene: Pre-Calculus Lecture 1 (Node 2) — Average Rate of Change & Secant Slope.

Matches the exact Lecture 1 Slide 3 & Exam Q1 example: f(x) = x^2 between x = 1 and x = 3
giving secant slope (9 - 1) / (3 - 1) = 4, then varies the interval [a, b] including [-2, 2]
to show why average rate depends on both endpoints and can be zero even on a curving graph.
"""

from __future__ import annotations

import numpy as np
from manim import *  # noqa: F403

from visuals.theme import (
    BG_COLOR,
    BLUE_3B1B,
    CORAL_3B1B,
    EMERALD_3B1B,
    GOLD_3B1B,
    LAVENDER_BRAND,
    TEAL_3B1B,
    TEXT_LIGHT,
    TEXT_MUTED,
    ChapterRecorder,
    add_glow,
    apply_theme,
    make_axes,
    make_backdrop_grid,
    make_floating_plate,
    make_header,
    make_tex_label,
)


def f(x: float) -> float:
    return x * x


class PrecalcAverageRateOfChange(Scene):
    def construct(self) -> None:
        apply_theme(self)
        rec = ChapterRecorder("precalc-average-rate-of-change")

        # ── Chapter 1: Two points (a, f(a)) & (b, f(b)) with rise Δy and run Δx ──
        rec.mark(self, "two-points-rise-run")
        header = make_header("Pre-Calc · Lec 1", "Average Rate of Change: Secant Slope")
        self.play(FadeIn(header, shift=DOWN * 0.1), run_time=0.55)

        axes = make_axes([-2.6, 3.6, 1], [-0.8, 10.2, 2], 7.4, 5.5).move_to(np.array([-2.15, -0.3, 0.0]))
        grid = make_backdrop_grid(axes, opacity=0.2)
        x_lbl = MathTex("x", font_size=24, color=TEXT_MUTED).next_to(axes.x_axis.get_end(), RIGHT, buff=0.1)
        y_lbl = MathTex("f(x) = x^2", font_size=24, color=BLUE_3B1B).next_to(axes.y_axis.get_end(), UP, buff=0.08)

        curve = add_glow(axes.plot(f, x_range=[-2.45, 3.16], color=BLUE_3B1B, stroke_width=3.6), BLUE_3B1B, factor=0.9)

        a_val = ValueTracker(1.0)
        b_val = ValueTracker(3.0)

        def avg_slope() -> float:
            av, bv = a_val.get_value(), b_val.get_value()
            return (f(bv) - f(av)) / (bv - av) if abs(bv - av) > 1e-4 else 2.0 * av

        dot_a = always_redraw(
            lambda: VGroup(
                Dot(axes.c2p(a_val.get_value(), f(a_val.get_value())), color=GOLD_3B1B, radius=0.15, fill_opacity=0.25),
                Dot(axes.c2p(a_val.get_value(), f(a_val.get_value())), color=GOLD_3B1B, radius=0.075),
            )
        )
        dot_b = always_redraw(
            lambda: VGroup(
                Dot(axes.c2p(b_val.get_value(), f(b_val.get_value())), color=CORAL_3B1B, radius=0.15, fill_opacity=0.25),
                Dot(axes.c2p(b_val.get_value(), f(b_val.get_value())), color=CORAL_3B1B, radius=0.075),
            )
        )

        run_seg = always_redraw(
            lambda: Line(
                axes.c2p(a_val.get_value(), f(a_val.get_value())),
                axes.c2p(b_val.get_value(), f(a_val.get_value())),
                color=TEAL_3B1B,
                stroke_width=3.2,
            )
        )
        rise_seg = always_redraw(
            lambda: Line(
                axes.c2p(b_val.get_value(), f(a_val.get_value())),
                axes.c2p(b_val.get_value(), f(b_val.get_value())),
                color=CORAL_3B1B,
                stroke_width=3.2,
            )
        )

        a_tag = MathTex(r"(1, 1)", font_size=24, color=GOLD_3B1B).next_to(axes.c2p(1, 1), UL, buff=0.14)
        b_tag = MathTex(r"(3, 9)", font_size=24, color=CORAL_3B1B).next_to(axes.c2p(3, 9), UL, buff=0.14)
        dx_tag = MathTex(r"\Delta x = 2", font_size=24, color=TEAL_3B1B).next_to(
            axes.c2p(2.0, 1.0), DOWN, buff=0.16
        )
        dy_tag = MathTex(r"\Delta y = 8", font_size=24, color=CORAL_3B1B).next_to(
            axes.c2p(3.0, 5.0), RIGHT, buff=0.14
        )

        self.play(FadeIn(grid), Create(axes), FadeIn(x_lbl, y_lbl), Create(curve), run_time=1.35)
        self.add(dot_a, dot_b)
        self.play(FadeIn(dot_a, dot_b, a_tag, b_tag), run_time=0.8)
        self.add(run_seg, rise_seg)
        self.play(Create(run_seg), Write(dx_tag), run_time=0.8)
        self.play(Create(rise_seg), Write(dy_tag), run_time=0.8)
        self.wait(0.6)

        # ── Chapter 2: Secant line & average slope formula ──
        rec.mark(self, "secant-line-slope")

        def secant_line() -> VGroup:
            av, bv = a_val.get_value(), b_val.get_value()
            sl = avg_slope()
            xa = max(-2.5, min(av, bv) - 0.65)
            xb = min(3.45, max(av, bv) + 0.45)
            ln = Line(
                axes.c2p(xa, f(av) + sl * (xa - av)),
                axes.c2p(xb, f(av) + sl * (xb - av)),
                color=GOLD_3B1B,
                stroke_width=2.8,
            )
            return add_glow(ln, GOLD_3B1B, factor=0.72)

        secant = always_redraw(secant_line)

        # Subtle area between secant chord and parabola on [1, 3]
        chord_gap = Polygon(
            *[axes.c2p(t, f(t)) for t in np.linspace(1.0, 3.0, 28)],
            axes.c2p(3.0, 9.0),
            axes.c2p(1.0, 1.0),
            fill_color=GOLD_3B1B,
            fill_opacity=0.11,
            stroke_width=0,
        )

        eq_general = MathTex(
            r"\frac{\Delta y}{\Delta x}", r" = ", r"\frac{f(b) - f(a)}{b - a}",
            font_size=32,
            color=TEXT_LIGHT,
        )
        eq_general[0].set_color(GOLD_3B1B)
        eq_general.move_to(np.array([4.05, 1.85, 0.0]))
        eq_plate = make_floating_plate(eq_general, accent=GOLD_3B1B, buff=0.2)

        eq_example = MathTex(
            r"\frac{9 - 1}{3 - 1}", r" = ", r"\frac{8}{2}", r" = ", r"4",
            font_size=32,
            color=TEXT_LIGHT,
        )
        eq_example[0].set_color(CORAL_3B1B)
        eq_example[4].set_color(EMERALD_3B1B)
        eq_example.move_to(np.array([4.05, 0.35, 0.0]))
        ex_plate = make_floating_plate(eq_example, accent=EMERALD_3B1B, buff=0.18)

        avg_note = make_floating_plate(
            make_tex_label("Constant speed matching total change", font_size=21, color=TEXT_MUTED),
            accent=LAVENDER_BRAND,
            buff=0.15,
        ).move_to(np.array([4.05, -0.95, 0.0]))

        self.add(secant)
        self.play(FadeIn(secant), FadeIn(chord_gap), run_time=0.9)
        self.play(FadeIn(eq_plate, shift=LEFT * 0.12), run_time=0.8)
        self.play(FadeIn(ex_plate, shift=UP * 0.1), FadeIn(avg_note, shift=UP * 0.1), run_time=0.95)
        self.wait(1.1)

        # ── Chapter 3: Changing [a, b] changes the average rate (including slope = 0 on [-2, 2]) ──
        rec.mark(self, "changing-interval")
        self.play(FadeOut(a_tag, b_tag, dx_tag, dy_tag, chord_gap, ex_plate, avg_note), run_time=0.65)

        a_num = DecimalNumber(a_val.get_value(), num_decimal_places=1, include_sign=True, font_size=26, color=GOLD_3B1B)
        b_num = DecimalNumber(b_val.get_value(), num_decimal_places=1, include_sign=True, font_size=26, color=CORAL_3B1B)
        sl_num = DecimalNumber(avg_slope(), num_decimal_places=2, include_sign=True, font_size=28, color=EMERALD_3B1B)
        a_num.add_updater(lambda m: m.set_value(a_val.get_value()))
        b_num.add_updater(lambda m: m.set_value(b_val.get_value()))
        sl_num.add_updater(lambda m: m.set_value(avg_slope()))

        live_rows = VGroup(
            VGroup(MathTex("a =", font_size=26, color=GOLD_3B1B), a_num).arrange(RIGHT, buff=0.14),
            VGroup(MathTex("b =", font_size=26, color=CORAL_3B1B), b_num).arrange(RIGHT, buff=0.14),
            VGroup(MathTex(r"\text{avg rate} =", font_size=26, color=EMERALD_3B1B), sl_num).arrange(RIGHT, buff=0.14),
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.26).move_to(np.array([4.05, -0.3, 0.0]))
        live_plate = make_floating_plate(live_rows, accent=BLUE_3B1B, buff=0.22)
        self.play(FadeIn(live_plate), run_time=0.55)

        # Shrink [1, 3] -> [1, 2]
        self.play(b_val.animate.set_value(2.0), run_time=1.35, rate_func=rate_functions.ease_in_out_cubic)
        self.wait(0.35)

        # Slide a -> -2.0 so [a, b] = [-2, 2]: horizontal secant, average rate = 0!
        self.play(a_val.animate.set_value(-2.0), run_time=1.8, rate_func=rate_functions.ease_in_out_cubic)

        zero_note = make_floating_plate(
            VGroup(
                make_tex_label("Symmetric interval", font_size=21, color=TEXT_LIGHT),
                MathTex(r"[-2,\,2] \Rightarrow \text{avg rate} = 0", font_size=23, color=GOLD_3B1B),
            ).arrange(DOWN, buff=0.1),
            accent=GOLD_3B1B,
            buff=0.16,
        ).move_to(np.array([4.05, -2.35, 0.0]))
        self.play(FadeIn(zero_note, shift=UP * 0.1), run_time=0.6)
        self.play(
            Flash(axes.c2p(-2, 4), color=GOLD_3B1B, line_length=0.22),
            Flash(axes.c2p(2, 4), color=CORAL_3B1B, line_length=0.22),
            run_time=0.55,
        )
        self.wait(1.1)

        rec.save(self)
