"""Scene: Pre-Calculus Lecture 1 (Node 3) — Limits: What a Value Approaches.

Matches Lecture 1 Slide 4 & Slide 6: plots g(x) = (x^2 - 1)/(x - 1) with its removable
hole at (1, 2) where direct substitution gives 0/0, animates left/right probes converging
to L = 2, and contrasts a jump discontinuity where left limit != right limit (DNE).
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


def g_hole(x: float) -> float:
    return x + 1.0


def g_jump_left(x: float) -> float:
    return 0.65 * x + 0.55


def g_jump_right(x: float) -> float:
    return 0.45 * x + 2.35


class PrecalcLimitsIntuition(Scene):
    def construct(self) -> None:
        apply_theme(self)
        rec = ChapterRecorder("precalc-limits-intuition")

        # ── Chapter 1: Removable hole at x = 1 where g(1) = 0/0 is undefined ──
        rec.mark(self, "hole-at-c")
        header = make_header("Pre-Calc · Lec 1", "Limits: What a Value Approaches")
        self.play(FadeIn(header, shift=DOWN * 0.1), run_time=0.55)

        axes = make_axes([-0.9, 3.3, 1], [-0.4, 4.4, 1], 7.1, 5.4).move_to(np.array([-2.2, -0.32, 0.0]))
        grid = make_backdrop_grid(axes, opacity=0.2)
        x_lbl = MathTex("x", font_size=24, color=TEXT_MUTED).next_to(axes.x_axis.get_end(), RIGHT, buff=0.1)
        y_lbl = MathTex("g(x)", font_size=24, color=BLUE_3B1B).next_to(axes.y_axis.get_end(), UP, buff=0.08)

        c_tick = MathTex("1", font_size=22, color=GOLD_3B1B).next_to(axes.c2p(1, 0), DOWN, buff=0.16)
        l_tick = MathTex("2", font_size=22, color=EMERALD_3B1B).next_to(axes.c2p(0, 2), LEFT, buff=0.16)
        v_guide = DashedLine(axes.c2p(1, 0), axes.c2p(1, 2), color=GOLD_3B1B, stroke_width=1.4, stroke_opacity=0.6)
        h_guide = DashedLine(axes.c2p(0, 2), axes.c2p(1, 2), color=EMERALD_3B1B, stroke_width=1.4, stroke_opacity=0.6)

        # Two segments split around the removable hole at (1, 2)
        seg_l = add_glow(axes.plot(g_hole, x_range=[-0.65, 0.91], color=BLUE_3B1B, stroke_width=3.6), BLUE_3B1B, factor=0.85)
        seg_r = add_glow(axes.plot(g_hole, x_range=[1.09, 2.95], color=BLUE_3B1B, stroke_width=3.6), BLUE_3B1B, factor=0.85)
        hole_ring = VGroup(
            Circle(radius=0.11, color=GOLD_3B1B, stroke_width=3.0, fill_color=BG_COLOR, fill_opacity=1.0).move_to(
                axes.c2p(1, 2)
            ),
            Circle(radius=0.19, color=GOLD_3B1B, stroke_width=1.4, stroke_opacity=0.35).move_to(axes.c2p(1, 2)),
        )
        hole_tag = make_tex_label("hole at (1, 2)", font_size=21, color=GOLD_3B1B).next_to(
            axes.c2p(1, 2), UL, buff=0.2
        )

        fn_eq = MathTex(r"g(x) = \frac{x^2 - 1}{x - 1}", font_size=34, color=TEXT_LIGHT).move_to(
            np.array([4.05, 1.9, 0.0])
        )
        fn_plate = make_floating_plate(fn_eq, accent=BLUE_3B1B, buff=0.2)

        plug_eq = VGroup(
            MathTex(r"g(1) = \frac{1^2 - 1}{1 - 1} = \frac{0}{0}", font_size=26, color=CORAL_3B1B),
            make_tex_label("undefined — cannot plug in!", font_size=21, color=CORAL_3B1B),
        ).arrange(DOWN, buff=0.12).move_to(np.array([4.05, 0.3, 0.0]))
        plug_plate = make_floating_plate(plug_eq, accent=CORAL_3B1B, buff=0.18)

        self.play(FadeIn(grid), Create(axes), FadeIn(x_lbl, y_lbl, c_tick, l_tick), run_time=1.0)
        self.play(Create(seg_l), Create(seg_r), Create(hole_ring), FadeIn(v_guide, h_guide, hole_tag), run_time=1.15)
        self.play(FadeIn(fn_plate, shift=LEFT * 0.12), run_time=0.65)
        self.play(FadeIn(plug_plate, shift=UP * 0.1), run_time=0.75)
        self.play(Flash(axes.c2p(1, 2), color=GOLD_3B1B, line_length=0.22), run_time=0.5)
        self.wait(0.55)

        # ── Chapter 2: Two-sided approach x -> 1- and x -> 1+ squeezes onto L = 2 ──
        rec.mark(self, "two-sided-approach")
        self.play(FadeOut(plug_plate, hole_tag), run_time=0.5)

        delta = ValueTracker(0.95)

        eps_band = always_redraw(
            lambda: Rectangle(
                width=axes.x_length,
                height=max(0.06, abs(axes.c2p(0, 2 + delta.get_value())[1] - axes.c2p(0, 2 - delta.get_value())[1])),
                fill_color=LAVENDER_BRAND,
                fill_opacity=0.11,
                stroke_color=LAVENDER_BRAND,
                stroke_width=1.0,
                stroke_opacity=0.35,
            ).move_to(axes.c2p(1.2, 2.0))
        )

        left_dot = always_redraw(
            lambda: VGroup(
                Dot(axes.c2p(1 - delta.get_value(), g_hole(1 - delta.get_value())), color=TEAL_3B1B, radius=0.14, fill_opacity=0.25),
                Dot(axes.c2p(1 - delta.get_value(), g_hole(1 - delta.get_value())), color=TEAL_3B1B, radius=0.075),
            )
        )
        right_dot = always_redraw(
            lambda: VGroup(
                Dot(axes.c2p(1 + delta.get_value(), g_hole(1 + delta.get_value())), color=CORAL_3B1B, radius=0.14, fill_opacity=0.25),
                Dot(axes.c2p(1 + delta.get_value(), g_hole(1 + delta.get_value())), color=CORAL_3B1B, radius=0.075),
            )
        )
        left_x_dot = always_redraw(lambda: Dot(axes.c2p(1 - delta.get_value(), 0), color=TEAL_3B1B, radius=0.055))
        right_x_dot = always_redraw(lambda: Dot(axes.c2p(1 + delta.get_value(), 0), color=CORAL_3B1B, radius=0.055))

        xl_num = DecimalNumber(1 - delta.get_value(), num_decimal_places=3, font_size=23, color=TEAL_3B1B)
        yl_num = DecimalNumber(g_hole(1 - delta.get_value()), num_decimal_places=3, font_size=23, color=TEAL_3B1B)
        xr_num = DecimalNumber(1 + delta.get_value(), num_decimal_places=3, font_size=23, color=CORAL_3B1B)
        yr_num = DecimalNumber(g_hole(1 + delta.get_value()), num_decimal_places=3, font_size=23, color=CORAL_3B1B)
        xl_num.add_updater(lambda m: m.set_value(1 - delta.get_value()))
        yl_num.add_updater(lambda m: m.set_value(g_hole(1 - delta.get_value())))
        xr_num.add_updater(lambda m: m.set_value(1 + delta.get_value()))
        yr_num.add_updater(lambda m: m.set_value(g_hole(1 + delta.get_value())))

        approach_rows = VGroup(
            VGroup(
                MathTex(r"x \to 1^-:", font_size=23, color=TEAL_3B1B),
                xl_num,
                MathTex(r"\Rightarrow", font_size=21, color=TEXT_MUTED),
                yl_num,
            ).arrange(RIGHT, buff=0.12),
            VGroup(
                MathTex(r"x \to 1^+:", font_size=23, color=CORAL_3B1B),
                xr_num,
                MathTex(r"\Rightarrow", font_size=21, color=TEXT_MUTED),
                yr_num,
            ).arrange(RIGHT, buff=0.12),
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.22).move_to(np.array([4.05, 0.2, 0.0]))
        approach_plate = make_floating_plate(approach_rows, accent=LAVENDER_BRAND, buff=0.2)

        self.add(eps_band, left_dot, right_dot, left_x_dot, right_x_dot)
        self.play(FadeIn(approach_plate), run_time=0.55)
        self.play(delta.animate.set_value(0.02), run_time=3.3, rate_func=rate_functions.ease_in_out_cubic)

        lim_eq = MathTex(r"\lim_{x \to 1} g(x) = 2", font_size=34, color=EMERALD_3B1B)
        lim_sub = make_tex_label("Both sides agree — g(1) doesn't matter", font_size=20, color=TEXT_LIGHT)
        lim_plate = make_floating_plate(
            VGroup(lim_eq, lim_sub).arrange(DOWN, buff=0.12),
            accent=EMERALD_3B1B,
            buff=0.18,
        ).move_to(np.array([4.05, -1.75, 0.0]))
        self.play(FadeIn(lim_plate, shift=UP * 0.12), Flash(axes.c2p(1, 2), color=EMERALD_3B1B, line_length=0.25), run_time=0.85)
        self.wait(0.85)

        # ── Chapter 3: Jump discontinuity — left limit != right limit (DNE) ──
        rec.mark(self, "jump-discontinuity")
        self.remove(eps_band, left_dot, right_dot, left_x_dot, right_x_dot)
        for num in (xl_num, yl_num, xr_num, yr_num):
            num.clear_updaters()

        jump_l = add_glow(axes.plot(g_jump_left, x_range=[-0.65, 0.94], color=TEAL_3B1B, stroke_width=3.6), TEAL_3B1B, factor=0.8)
        jump_r = add_glow(axes.plot(g_jump_right, x_range=[1.0, 2.95], color=CORAL_3B1B, stroke_width=3.6), CORAL_3B1B, factor=0.8)
        jump_open = Circle(radius=0.1, color=TEAL_3B1B, stroke_width=2.8, fill_color=BG_COLOR, fill_opacity=1.0).move_to(
            axes.c2p(1, g_jump_left(1.0))
        )
        jump_solid = Dot(axes.c2p(1, g_jump_right(1.0)), color=CORAL_3B1B, radius=0.09)

        jump_title = make_floating_plate(
            make_tex_label("Contrast: Jump discontinuity", font_size=24, color=TEXT_LIGHT),
            accent=CORAL_3B1B,
            buff=0.18,
        ).move_to(np.array([4.05, 1.9, 0.0]))

        self.play(
            FadeOut(seg_l, seg_r, hole_ring, h_guide, l_tick, fn_plate, approach_plate, lim_plate),
            Create(jump_l),
            Create(jump_r),
            FadeIn(jump_open, jump_solid, jump_title),
            run_time=1.05,
        )

        delta_j = ValueTracker(0.95)
        jl_dot = always_redraw(
            lambda: Dot(axes.c2p(1 - delta_j.get_value(), g_jump_left(1 - delta_j.get_value())), color=TEAL_3B1B, radius=0.085)
        )
        jr_dot = always_redraw(
            lambda: Dot(axes.c2p(1 + delta_j.get_value(), g_jump_right(1 + delta_j.get_value())), color=CORAL_3B1B, radius=0.085)
        )
        jl_val = DecimalNumber(g_jump_left(1 - delta_j.get_value()), num_decimal_places=2, font_size=25, color=TEAL_3B1B)
        jr_val = DecimalNumber(g_jump_right(1 + delta_j.get_value()), num_decimal_places=2, font_size=25, color=CORAL_3B1B)
        jl_val.add_updater(lambda m: m.set_value(g_jump_left(1 - delta_j.get_value())))
        jr_val.add_updater(lambda m: m.set_value(g_jump_right(1 + delta_j.get_value())))

        jump_rows = VGroup(
            VGroup(MathTex(r"\lim_{x \to 1^-} =", font_size=25, color=TEAL_3B1B), jl_val).arrange(RIGHT, buff=0.14),
            VGroup(MathTex(r"\lim_{x \to 1^+} =", font_size=25, color=CORAL_3B1B), jr_val).arrange(RIGHT, buff=0.14),
        ).arrange(DOWN, aligned_edge=LEFT, buff=0.22).move_to(np.array([4.05, 0.25, 0.0]))
        jump_readout = make_floating_plate(jump_rows, accent=CORAL_3B1B, buff=0.2)

        self.add(jl_dot, jr_dot)
        self.play(FadeIn(jump_readout), run_time=0.45)
        self.play(delta_j.animate.set_value(0.004), run_time=2.4, rate_func=rate_functions.ease_in_out_cubic)

        gap_arrow = DoubleArrow(
            axes.c2p(1, g_jump_left(1.0) + 0.12),
            axes.c2p(1, g_jump_right(1.0) - 0.12),
            buff=0,
            color=GOLD_3B1B,
            stroke_width=2.6,
            tip_length=0.16,
        )
        dne_plate = make_floating_plate(
            VGroup(
                MathTex(r"1.20 \neq 2.80", font_size=28, color=CORAL_3B1B),
                make_tex_label("Two-sided limit does not exist", font_size=21, color=TEXT_LIGHT),
            ).arrange(DOWN, buff=0.1),
            accent=CORAL_3B1B,
            buff=0.18,
        ).move_to(np.array([4.05, -1.75, 0.0]))
        self.play(Create(gap_arrow), FadeIn(dne_plate, shift=UP * 0.1), run_time=0.75)
        self.wait(1.1)

        rec.save(self)
