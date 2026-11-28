"""Scene 2: Calculus — Limits & Derivatives: From Secant Slope to Tangent Line.

Authentic 3Blue1Brown style: glowing curves over subtle coordinate grid, clean Δx/Δy
braces, symbol-colored TransformMatchingTex equations, and floating obsidian plates.
"""

from __future__ import annotations

import numpy as np
from manim import *  # noqa: F403

from visuals.theme import (
    BLUE_3B1B,
    CORAL_3B1B,
    EMERALD_3B1B,
    GOLD_3B1B,
    SANS_FONT,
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
)


def f(x: float) -> float:
    return 0.22 * x**3 - 0.85 * x + 1.3


def df(x: float) -> float:
    return 0.66 * x**2 - 0.85


class CalcDerivativeTangent(Scene):
    def construct(self) -> None:
        apply_theme(self)
        rec = ChapterRecorder("calc-derivative-tangent")

        # ── Chapter 1: Secant line & Δy / Δx triangle ──
        rec.mark(self, "secant-slope")
        header = make_header("2WBB0 · C2 & C3", "Limits & the Derivative: Secant to Tangent")
        self.play(FadeIn(header, shift=DOWN * 0.1), run_time=0.6)

        axes = make_axes([-2.8, 3.2, 1], [-1.3, 3.8, 1], 8.2, 5.6).move_to(np.array([-1.8, -0.3, 0.0]))
        grid = make_backdrop_grid(axes, opacity=0.22)
        x_lbl = MathTex("x", font_size=24, color=TEXT_MUTED).next_to(axes.x_axis.get_end(), RIGHT, buff=0.1)
        y_lbl = MathTex("f(x)", font_size=24, color=BLUE_3B1B).next_to(axes.y_axis.get_end(), UP, buff=0.1)

        curve_core = axes.plot(f, x_range=[-2.35, 2.75], color=BLUE_3B1B, stroke_width=3.6)
        curve = add_glow(curve_core, BLUE_3B1B, factor=0.95)

        x0 = ValueTracker(0.65)
        h = ValueTracker(1.55)

        def cur_slope() -> float:
            xv, hv = x0.get_value(), h.get_value()
            return (f(xv + hv) - f(xv)) / hv if abs(hv) > 1e-4 else df(xv)

        p0 = always_redraw(
            lambda: VGroup(
                Dot(axes.c2p(x0.get_value(), f(x0.get_value())), color=GOLD_3B1B, radius=0.15, fill_opacity=0.25),
                Dot(axes.c2p(x0.get_value(), f(x0.get_value())), color=GOLD_3B1B, radius=0.075),
            )
        )
        p1 = always_redraw(
            lambda: Dot(axes.c2p(x0.get_value() + h.get_value(), f(x0.get_value() + h.get_value())), color=CORAL_3B1B, radius=0.075)
        )

        def secant_line() -> VGroup:
            xv = x0.get_value()
            sl = cur_slope()
            xa = xv - 1.55
            xb = xv + h.get_value() + 1.15
            ln = Line(axes.c2p(xa, f(xv) + sl * (xa - xv)), axes.c2p(xb, f(xv) + sl * (xb - xv)), color=GOLD_3B1B, stroke_width=2.8)
            return add_glow(ln, GOLD_3B1B, factor=0.7)

        secant = always_redraw(secant_line)
        dx_line = always_redraw(
            lambda: Line(
                axes.c2p(x0.get_value(), f(x0.get_value())),
                axes.c2p(x0.get_value() + h.get_value(), f(x0.get_value())),
                color=TEAL_3B1B,
                stroke_width=3.0,
            )
        )
        dy_line = always_redraw(
            lambda: Line(
                axes.c2p(x0.get_value() + h.get_value(), f(x0.get_value())),
                axes.c2p(x0.get_value() + h.get_value(), f(x0.get_value() + h.get_value())),
                color=CORAL_3B1B,
                stroke_width=3.0,
            )
        )
        h_lbl_tri = always_redraw(
            lambda: MathTex("h", font_size=22, color=TEAL_3B1B).next_to(dx_line, DOWN, buff=0.1)
            if h.get_value() > 0.3
            else VGroup()
        )
        dy_lbl_tri = always_redraw(
            lambda: MathTex(r"\Delta y", font_size=22, color=CORAL_3B1B).next_to(dy_line, RIGHT, buff=0.1)
            if h.get_value() > 0.3
            else VGroup()
        )

        # Floating symbol-colored equation (no heavy SaaS box!)
        eq_sec = MathTex(
            r"\frac{\Delta y}{h}", r" = ", r"\frac{f(x_0 + h) - f(x_0)}{h}",
            font_size=30,
            color=TEXT_LIGHT,
        )
        eq_sec.set_color_by_tex(r"\Delta y", CORAL_3B1B)
        eq_sec.set_color_by_tex("h", TEAL_3B1B)
        eq_sec.move_to(np.array([4.35, 1.45, 0.0]))
        eq_bg = always_redraw(lambda: BackgroundRectangle(eq_sec, color="#04060A", fill_opacity=0.82, buff=0.18))

        x0_num = DecimalNumber(x0.get_value(), num_decimal_places=2, font_size=27, color=GOLD_3B1B)
        x0_num.add_updater(lambda m: m.set_value(x0.get_value()))
        h_num = DecimalNumber(h.get_value(), num_decimal_places=2, font_size=27, color=TEAL_3B1B)
        h_num.add_updater(lambda m: m.set_value(h.get_value()))
        s_num = DecimalNumber(cur_slope(), num_decimal_places=2, include_sign=True, font_size=27, color=EMERALD_3B1B)
        s_num.add_updater(lambda m: m.set_value(cur_slope()))

        readout = VGroup(
            VGroup(MathTex("x_0 =", font_size=27, color=GOLD_3B1B), x0_num).arrange(RIGHT, buff=0.14),
            VGroup(MathTex("h =", font_size=27, color=TEAL_3B1B), h_num).arrange(RIGHT, buff=0.14),
            VGroup(MathTex(r"\text{slope} =", font_size=27, color=EMERALD_3B1B), s_num).arrange(RIGHT, buff=0.14),
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.28).move_to(np.array([4.35, -0.45, 0.0]))
        readout_plate = make_floating_plate(readout, accent=BLUE_3B1B, buff=0.22)

        self.play(FadeIn(grid), Create(axes), FadeIn(x_lbl, y_lbl), Create(curve), run_time=1.4)
        self.add(eq_bg)
        self.play(Write(eq_sec), FadeIn(readout_plate), run_time=0.9)
        self.add(dx_line, dy_line, h_lbl_tri, dy_lbl_tri, secant, p0, p1)
        self.play(FadeIn(dx_line, dy_line, secant, p0, p1), run_time=0.8)
        self.wait(0.8)

        # ── Chapter 2: Shrinking h -> 0 snaps secant to tangent ──
        rec.mark(self, "limit-to-tangent")
        eq_lim = MathTex(
            r"f'(x_0) = \lim_{h \to 0}", r"\frac{f(x_0 + h) - f(x_0)}{h}",
            font_size=28,
            color=GOLD_3B1B,
        ).move_to(eq_sec)
        eq_lim[1].set_color(TEXT_LIGHT)

        self.play(
            Transform(eq_sec, eq_lim),
            h.animate.set_value(0.005),
            run_time=4.2,
            rate_func=rate_functions.ease_in_out_cubic,
        )
        self.play(Flash(axes.c2p(x0.get_value(), f(x0.get_value())), color=GOLD_3B1B, line_length=0.25), run_time=0.6)
        self.wait(0.75)

        # ── Chapter 3: Sweeping tangent reveals f'(x) everywhere ──
        rec.mark(self, "sweep-derivative")
        self.remove(p1, dx_line, dy_line, h_lbl_tri, dy_lbl_tri)

        deriv_note = make_floating_plate(
            VGroup(
                Text("Tangent slope traces ", font=SANS_FONT, font_size=18, color=TEXT_MUTED),
                MathTex(r"f'(x)", font_size=26, color=EMERALD_3B1B),
            ).arrange(RIGHT, buff=0.12),
            accent=EMERALD_3B1B,
            buff=0.16,
        ).move_to(np.array([4.35, -2.35, 0.0]))
        self.play(FadeIn(deriv_note, shift=UP * 0.12), run_time=0.6)

        deriv_trace = TracedPath(
            lambda: axes.c2p(x0.get_value(), df(x0.get_value())),
            stroke_color=EMERALD_3B1B,
            stroke_width=3.6,
        )
        deriv_dot = always_redraw(
            lambda: VGroup(
                Dot(axes.c2p(x0.get_value(), df(x0.get_value())), color=EMERALD_3B1B, radius=0.14, fill_opacity=0.25),
                Dot(axes.c2p(x0.get_value(), df(x0.get_value())), color=EMERALD_3B1B, radius=0.07),
            )
        )
        v_guide = always_redraw(
            lambda: DashedLine(
                axes.c2p(x0.get_value(), f(x0.get_value())),
                axes.c2p(x0.get_value(), df(x0.get_value())),
                color=EMERALD_3B1B,
                stroke_width=1.5,
                stroke_opacity=0.65,
            )
        )

        self.play(x0.animate.set_value(-1.9), run_time=1.0, rate_func=rate_functions.ease_in_out_cubic)
        self.add(deriv_trace, v_guide, deriv_dot)
        self.play(x0.animate.set_value(2.1), run_time=4.6, rate_func=rate_functions.ease_in_out_cubic)
        deriv_lbl = MathTex(r"f'(x)", font_size=28, color=EMERALD_3B1B).next_to(
            axes.c2p(2.1, df(2.1)), RIGHT, buff=0.14
        )
        self.play(Write(deriv_lbl), run_time=0.5)
        self.wait(1.5)

        rec.save(self)
