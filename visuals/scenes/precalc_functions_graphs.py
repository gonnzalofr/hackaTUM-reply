"""Scene: Pre-Calculus Lecture 1 (Node 1) — Functions & Graphs: Input Machine to Curve.

3Blue1Brown-inspired obsidian style: maps inputs x through a glowing function machine
f(x) onto points (x, f(x)), sweeps the full graph while showing the vertical-line rule,
and highlights rising, flat (zero-slope), and falling regimes to set up rates of change.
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
    INDIGO_BRAND,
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


def f_quad(x: float) -> float:
    return 0.5 * x * x - 1.0


def f_wave(x: float) -> float:
    return 0.25 * x**3 - 0.9 * x + 0.8


def df_wave(x: float) -> float:
    return 0.75 * x * x - 0.9


class PrecalcFunctionsGraphs(Scene):
    def construct(self) -> None:
        apply_theme(self)
        rec = ChapterRecorder("precalc-functions-and-graphs")

        # ── Chapter 1: A function as an input -> output machine plotting (x, f(x)) ──
        rec.mark(self, "input-output-machine")
        header = make_header("Pre-Calc · Lec 1", "Functions & Graphs: Input to Curve")
        self.play(FadeIn(header, shift=DOWN * 0.1), run_time=0.55)

        # Left side: sleek Linear/Vitruvian function machine diagram
        box_center = np.array([-4.45, 0.35, 0.0])
        machine_box = RoundedRectangle(
            corner_radius=0.18,
            width=2.9,
            height=1.45,
            fill_color="#11131A",
            fill_opacity=0.95,
            stroke_color=LAVENDER_BRAND,
            stroke_width=2.2,
        ).move_to(box_center)
        machine_glow = machine_box.copy().set_stroke(INDIGO_BRAND, width=8.0, opacity=0.16).set_fill(opacity=0)
        machine_title = MathTex(r"f(x) = \tfrac{1}{2}x^2 - 1", font_size=26, color=TEXT_LIGHT).move_to(box_center)
        machine_lbl = make_tex_label("Function machine", font_size=20, color=LAVENDER_BRAND).next_to(
            machine_box, UP, buff=0.16
        )

        in_arrow = Arrow(
            box_center + LEFT * 2.4,
            machine_box.get_left() + LEFT * 0.06,
            buff=0,
            color=TEAL_3B1B,
            stroke_width=2.6,
            tip_length=0.18,
        )
        out_arrow = Arrow(
            machine_box.get_right() + RIGHT * 0.06,
            box_center + RIGHT * 2.4,
            buff=0,
            color=GOLD_3B1B,
            stroke_width=2.6,
            tip_length=0.18,
        )
        in_lbl = MathTex("x", font_size=26, color=TEAL_3B1B).next_to(in_arrow, UP, buff=0.1)
        out_lbl = MathTex("f(x)", font_size=26, color=GOLD_3B1B).next_to(out_arrow, UP, buff=0.1)
        machine_group = VGroup(machine_glow, machine_box, machine_title, machine_lbl, in_arrow, out_arrow, in_lbl, out_lbl)

        # Right side: coordinate plane
        axes = make_axes([-3.1, 3.2, 1], [-1.8, 3.8, 1], 6.8, 5.2).move_to(np.array([2.25, -0.32, 0.0]))
        grid = make_backdrop_grid(axes, opacity=0.2)
        x_ax_lbl = MathTex("x", font_size=24, color=TEAL_3B1B).next_to(axes.x_axis.get_end(), RIGHT, buff=0.1)
        y_ax_lbl = MathTex("f(x)", font_size=24, color=GOLD_3B1B).next_to(axes.y_axis.get_end(), UP, buff=0.08)

        # Live numeric readout plate under the machine
        x_val = ValueTracker(-2.0)
        x_num = DecimalNumber(x_val.get_value(), num_decimal_places=2, include_sign=True, font_size=26, color=TEAL_3B1B)
        y_num = DecimalNumber(f_quad(x_val.get_value()), num_decimal_places=2, include_sign=True, font_size=26, color=GOLD_3B1B)
        x_num.add_updater(lambda m: m.set_value(x_val.get_value()))
        y_num.add_updater(lambda m: m.set_value(f_quad(x_val.get_value())))

        readout_rows = VGroup(
            VGroup(MathTex(r"\text{input } x =", font_size=24, color=TEAL_3B1B), x_num).arrange(RIGHT, buff=0.14),
            VGroup(MathTex(r"\text{output } f(x) =", font_size=24, color=GOLD_3B1B), y_num).arrange(RIGHT, buff=0.14),
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.22).move_to(np.array([-4.55, -1.85, 0.0]))
        readout_plate = make_floating_plate(readout_rows, accent=LAVENDER_BRAND, buff=0.2)

        self.play(
            FadeIn(machine_group, shift=RIGHT * 0.12),
            FadeIn(grid),
            Create(axes),
            FadeIn(x_ax_lbl, y_ax_lbl),
            run_time=1.25,
        )
        self.play(FadeIn(readout_plate), run_time=0.5)

        sample_xs = [-2.0, -1.0, 0.0, 1.0, 2.0, 2.6]
        sample_dots = VGroup()
        for idx, sx in enumerate(sample_xs):
            sy = f_quad(sx)
            pt = axes.c2p(sx, sy)
            x_val.set_value(sx)
            dot = VGroup(
                Dot(pt, color=GOLD_3B1B, radius=0.12, fill_opacity=0.25),
                Dot(pt, color=GOLD_3B1B, radius=0.065),
            )
            sample_dots.add(dot)
            if idx < 3:
                v_dash = DashedLine(axes.c2p(sx, 0), pt, color=TEAL_3B1B, stroke_width=1.4, stroke_opacity=0.65)
                h_dash = DashedLine(axes.c2p(0, sy), pt, color=GOLD_3B1B, stroke_width=1.4, stroke_opacity=0.65)
                self.play(Create(v_dash), Create(h_dash), FadeIn(dot, scale=0.6), run_time=0.55)
                self.play(FadeOut(v_dash), FadeOut(h_dash), run_time=0.2)
            else:
                self.play(FadeIn(dot, scale=0.65), run_time=0.28)
        self.wait(0.35)

        # ── Chapter 2: Reading the continuous graph (one x -> one f(x)) ──
        rec.mark(self, "reading-the-graph")
        quad_curve_core = axes.plot(f_quad, x_range=[-2.8, 2.85], color=BLUE_3B1B, stroke_width=3.6)
        quad_curve = add_glow(quad_curve_core, BLUE_3B1B, factor=0.9)

        rule_plate = make_floating_plate(
            make_tex_label("One input x gives one output f(x)", font_size=22, color=TEXT_LIGHT),
            accent=TEAL_3B1B,
            buff=0.16,
        ).move_to(np.array([-4.55, -3.08, 0.0]))

        self.play(Create(quad_curve), FadeOut(sample_dots), FadeIn(rule_plate, shift=UP * 0.1), run_time=1.2)

        x_val.set_value(-2.4)
        v_probe = always_redraw(
            lambda: DashedLine(
                axes.c2p(x_val.get_value(), -1.7),
                axes.c2p(x_val.get_value(), 3.65),
                color=TEAL_3B1B,
                stroke_width=1.4,
                stroke_opacity=0.55,
            )
        )
        h_probe = always_redraw(
            lambda: DashedLine(
                axes.c2p(0, f_quad(x_val.get_value())),
                axes.c2p(x_val.get_value(), f_quad(x_val.get_value())),
                color=GOLD_3B1B,
                stroke_width=1.6,
                stroke_opacity=0.75,
            )
        )
        x_axis_dot = always_redraw(lambda: Dot(axes.c2p(x_val.get_value(), 0), color=TEAL_3B1B, radius=0.065))
        y_axis_dot = always_redraw(lambda: Dot(axes.c2p(0, f_quad(x_val.get_value())), color=GOLD_3B1B, radius=0.065))
        curve_dot = always_redraw(
            lambda: VGroup(
                Dot(axes.c2p(x_val.get_value(), f_quad(x_val.get_value())), color=GOLD_3B1B, radius=0.15, fill_opacity=0.25),
                Dot(axes.c2p(x_val.get_value(), f_quad(x_val.get_value())), color=GOLD_3B1B, radius=0.075),
            )
        )

        self.add(v_probe, h_probe, x_axis_dot, y_axis_dot, curve_dot)
        self.play(x_val.animate.set_value(2.4), run_time=3.3, rate_func=rate_functions.ease_in_out_cubic)
        self.wait(0.45)

        # ── Chapter 3: Reading slope regimes (rising, flat, falling) ──
        rec.mark(self, "slope-and-curvature")
        self.remove(v_probe, h_probe, x_axis_dot, y_axis_dot, curve_dot)
        y_num.clear_updaters()

        wave_core = axes.plot(f_wave, x_range=[-2.55, 2.55], color=BLUE_3B1B, stroke_width=3.6)
        wave_curve = add_glow(wave_core, BLUE_3B1B, factor=0.9)
        new_machine_title = MathTex(r"f(x) = \tfrac{1}{4}x^3 - 0.9x + 0.8", font_size=21, color=TEXT_LIGHT).move_to(
            box_center
        )

        # Regime legend card replacing readout + rule on the left (MathTex for > and < so OT1 never emits ¿/¡)
        legend_rows = VGroup(
            VGroup(
                Dot(color=EMERALD_3B1B, radius=0.07),
                MathTex(r"\text{Rising: slope} > 0", font_size=22, color=EMERALD_3B1B),
            ).arrange(RIGHT, buff=0.14),
            VGroup(
                Dot(color=GOLD_3B1B, radius=0.07),
                MathTex(r"\text{Flat peak / valley: slope} = 0", font_size=22, color=GOLD_3B1B),
            ).arrange(RIGHT, buff=0.14),
            VGroup(
                Dot(color=CORAL_3B1B, radius=0.07),
                MathTex(r"\text{Falling: slope} < 0", font_size=22, color=CORAL_3B1B),
            ).arrange(RIGHT, buff=0.14),
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.2).move_to(np.array([-4.4, -2.0, 0.0]))
        legend_plate = make_floating_plate(legend_rows, accent=BLUE_3B1B, buff=0.2)

        self.play(
            ReplacementTransform(quad_curve, wave_curve),
            ReplacementTransform(machine_title, new_machine_title),
            FadeOut(readout_plate),
            FadeOut(rule_plate),
            FadeIn(legend_plate, shift=UP * 0.12),
            run_time=1.15,
        )

        # Highlight three key points: rising (-2.0), flat peak (-1.095), falling (0.0), flat valley (1.095), rising (2.0)
        peak_x = -float(np.sqrt(1.2))
        valley_x = float(np.sqrt(1.2))
        sweep_x = ValueTracker(-2.15)

        def regime_color(xv: float) -> str:
            sl = df_wave(xv)
            if abs(sl) < 0.16:
                return GOLD_3B1B
            return EMERALD_3B1B if sl > 0 else CORAL_3B1B

        def tangent_seg() -> VGroup:
            xv = sweep_x.get_value()
            yv = f_wave(xv)
            sl = df_wave(xv)
            col = regime_color(xv)
            dx = 0.72 / float(np.hypot(1.0, sl * 0.7))
            ln = Line(
                axes.c2p(xv - dx, yv - sl * dx),
                axes.c2p(xv + dx, yv + sl * dx),
                color=col,
                stroke_width=3.2,
            )
            pt = Dot(axes.c2p(xv, yv), color=col, radius=0.085)
            return VGroup(add_glow(ln, col, factor=0.7), pt)

        probe_tan = always_redraw(tangent_seg)
        self.add(probe_tan)

        self.play(sweep_x.animate.set_value(peak_x), run_time=1.35, rate_func=rate_functions.ease_in_out_cubic)
        peak_ring = Circle(radius=0.18, color=GOLD_3B1B, stroke_width=2.2).move_to(axes.c2p(peak_x, f_wave(peak_x)))
        self.play(Create(peak_ring), run_time=0.35)
        self.play(sweep_x.animate.set_value(0.0), run_time=1.0, rate_func=rate_functions.ease_in_out_cubic)
        self.play(sweep_x.animate.set_value(valley_x), run_time=1.0, rate_func=rate_functions.ease_in_out_cubic)
        valley_ring = Circle(radius=0.18, color=GOLD_3B1B, stroke_width=2.2).move_to(axes.c2p(valley_x, f_wave(valley_x)))
        self.play(Create(valley_ring), run_time=0.35)
        self.play(sweep_x.animate.set_value(2.05), run_time=1.1, rate_func=rate_functions.ease_in_out_cubic)

        # Keep clean final frame for poster
        self.wait(1.0)
        rec.save(self)
