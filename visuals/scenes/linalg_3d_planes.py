"""Scene 7: Linear Algebra 3D — Systems of Equations as Intersecting Planes in R^3.

Maps to TU/e 5EZA0 Math 1 (Systems of Linear Equations, Row Reduction & Rank).
Manim Community ThreeDScene (3Blue1Brown-inspired style): clips every plane flush
against a shared bounding cube [-B, B]^3 with a z=0 reference floor and exact
BSP-split plane seams so orientation, intersections, and rank are immediately legible.
"""

from __future__ import annotations

import numpy as np
from manim import *  # noqa: F403

from visuals.plane_box import (
    cube_edges,
    plane_pair_segment_in_box,
    split_plane_fragments,
)
from visuals.theme import (
    AMBER_3B1B,
    AXIS_COLOR,
    BLUE_3B1B,
    CORAL_3B1B,
    EMERALD_3B1B,
    GOLD_3B1B,
    TEXT_LIGHT,
    TEXT_MUTED,
    VIOLET_3B1B,
    ChapterRecorder,
    apply_theme,
    make_floating_plate,
    make_header,
)

# High-contrast 3-color palette (cyan, warm amber, orchid violet) for unambiguous plane separation
PLANE_CYAN = BLUE_3B1B
PLANE_AMBER = AMBER_3B1B
PLANE_VIOLET = VIOLET_3B1B


def build_bounding_cube(axes: ThreeDAxes, box_half: float = 2.0) -> VGroup:
    """Build a crisp 3D bounding cube [-B, B]^3 with subtle z=0 floor grid and edge axis labels."""
    frame = VGroup()
    for p1, p2 in cube_edges(box_half):
        frame.add(
            Line(
                axes.c2p(*p1),
                axes.c2p(*p2),
                color=AXIS_COLOR,
                stroke_width=1.35,
                stroke_opacity=0.58,
            )
        )

    # Subtle z=0 reference plane outline & crosshairs inside the box
    for k in (-1.0, 0.0, 1.0):
        op = 0.34 if k == 0.0 else 0.16
        w = 1.1 if k == 0.0 else 0.7
        frame.add(
            Line(axes.c2p(-box_half, k, 0), axes.c2p(box_half, k, 0), color=TEXT_MUTED, stroke_width=w, stroke_opacity=op),
            Line(axes.c2p(k, -box_half, 0), axes.c2p(k, box_half, 0), color=TEXT_MUTED, stroke_width=w, stroke_opacity=op),
        )
    # Center vertical z-axis spine
    frame.add(
        Line(
            axes.c2p(0, 0, -box_half),
            axes.c2p(0, 0, box_half),
            color=AXIS_COLOR,
            stroke_width=1.2,
            stroke_opacity=0.45,
        )
    )
    return frame


def build_boxed_plane(
    axes: ThreeDAxes,
    idx: int,
    planes: list[tuple[np.ndarray, float]],
    color: str,
    box_half: float = 2.0,
    fill_opacity: float = 0.44,
) -> VGroup:
    """Build exact box-clipped BSP plane fragments plus a crisp outer border along the cube walls."""
    full_poly, frags = split_plane_fragments(idx, planes, box_half=box_half)
    group = VGroup()
    for frag in frags:
        pts = [axes.c2p(*v) for v in frag]
        group.add(
            Polygon(
                *pts,
                fill_color=color,
                fill_opacity=fill_opacity,
                stroke_width=0.0,
                stroke_opacity=0.0,
            )
        )
    if full_poly:
        border_pts = [axes.c2p(*v) for v in full_poly]
        group.add(
            Polygon(
                *border_pts,
                fill_opacity=0.0,
                stroke_color=color,
                stroke_width=2.1,
                stroke_opacity=0.92,
            )
        )
    return group


class Linalg3DPlanes(ThreeDScene):
    def construct(self) -> None:
        apply_theme(self)
        rec = ChapterRecorder("linalg-3d-planes")

        self.set_camera_orientation(phi=64 * DEGREES, theta=-42 * DEGREES, zoom=0.92)

        box_half = 2.0
        axes = ThreeDAxes(
            x_range=[-box_half, box_half, 1],
            y_range=[-box_half, box_half, 1],
            z_range=[-box_half, box_half, 1],
            x_length=4.7,
            y_length=4.7,
            z_length=4.3,
            tips=False,
            axis_config={"stroke_opacity": 0.0},
        ).shift(DOWN * 0.22)

        cube = build_bounding_cube(axes, box_half=box_half)

        # Clean diagonal 3x3 system whose 3 planes slice cleanly across all walls of [-2, 2]^3
        A = np.array([
            [1.0, 0.5, 0.45],
            [-0.45, 1.0, 0.35],
            [0.25, -0.35, 1.0],
        ])
        b = np.array([0.85, 0.55, 0.45])
        sol = np.linalg.solve(A, b)

        planes_all = [(A[i], float(b[i])) for i in range(3)]
        planes_12 = planes_all[:2]

        # Stage 1: Plane 1 alone clipped cleanly to the box
        p1_solo = build_boxed_plane(axes, 0, [planes_all[0]], PLANE_CYAN, box_half=box_half)
        # Stage 2: Planes 1 & 2 BSP-split against each other
        p1_pair = build_boxed_plane(axes, 0, planes_12, PLANE_CYAN, box_half=box_half)
        p2_pair = build_boxed_plane(axes, 1, planes_12, PLANE_AMBER, box_half=box_half)
        # Stage 3: All 3 planes BSP-split for razor-sharp intersections at every rotation angle
        p1_tri = build_boxed_plane(axes, 0, planes_all, PLANE_CYAN, box_half=box_half)
        p2_tri = build_boxed_plane(axes, 1, planes_all, PLANE_AMBER, box_half=box_half)
        p3_tri = build_boxed_plane(axes, 2, planes_all, PLANE_VIOLET, box_half=box_half)

        seg12 = plane_pair_segment_in_box(A[0], float(b[0]), A[1], float(b[1]), box_half=box_half)
        seg13 = plane_pair_segment_in_box(A[0], float(b[0]), A[2], float(b[2]), box_half=box_half)
        seg23 = plane_pair_segment_in_box(A[1], float(b[1]), A[2], float(b[2]), box_half=box_half)

        line12 = Line3D(
            start=axes.c2p(*seg12[0]),
            end=axes.c2p(*seg12[1]),
            color=GOLD_3B1B,
            thickness=0.024,
        ) if seg12 else VGroup()

        seam_lines = VGroup()
        for seg in (seg13, seg23):
            if seg is not None:
                seam_lines.add(
                    Line3D(
                        start=axes.c2p(*seg[0]),
                        end=axes.c2p(*seg[1]),
                        color=TEXT_LIGHT,
                        thickness=0.014,
                    )
                )

        # ── Chapter 1: Build planes cleanly inside the shared cube ──
        rec.mark(self, "two-planes-line")
        header = make_header("5EZA0 Math 1 · 3D Systems", "Linear Systems as Intersecting Planes")
        self.add_fixed_in_frame_mobjects(header)
        self.play(FadeIn(header), run_time=0.45)

        eq_sys = MathTex(r"A\mathbf{x} = \mathbf{b}\;\;\text{in }[-2,2]^3", font_size=24, color=PLANE_CYAN)
        plate_l = make_floating_plate(eq_sys, accent=PLANE_CYAN).to_corner(DL, buff=0.34)
        eq_one = MathTex(r"P_1:\;\text{1 equation} \;\Longrightarrow\; \text{2D plane}", font_size=23, color=PLANE_CYAN)
        plate_one = make_floating_plate(eq_one, accent=PLANE_CYAN).to_corner(DR, buff=0.34)
        eq_two = MathTex(r"P_1 \cap P_2 \;\Longrightarrow\; \text{1D line of solutions}", font_size=23, color=PLANE_AMBER)
        plate_two = make_floating_plate(eq_two, accent=PLANE_AMBER).to_corner(DR, buff=0.34)
        self.add_fixed_in_frame_mobjects(plate_l, plate_one)

        self.play(Create(cube), FadeIn(plate_l), run_time=0.8)
        self.begin_ambient_camera_rotation(rate=0.22)
        self.play(FadeIn(p1_solo), FadeIn(plate_one), run_time=0.9)
        self.wait(0.6)

        # Swap solo P1 for BSP-split P1 + P2 + glowing intersection line
        self.remove(p1_solo)
        self.add(p1_pair)
        self.add_fixed_in_frame_mobjects(plate_two)
        self.play(FadeIn(p2_pair), Create(line12), FadeOut(plate_one), FadeIn(plate_two), run_time=1.2)
        self.wait(0.9)

        # ── Chapter 2: Third plane cuts the line at unique point x* ──
        rec.mark(self, "unique-point")
        self.remove(p1_pair, p2_pair)
        self.add(p1_tri, p2_tri)

        hit = Dot3D(axes.c2p(float(sol[0]), float(sol[1]), float(sol[2])), color=GOLD_3B1B, radius=0.14)
        eq_uniq = MathTex(
            rf"\text{{rank}}(A)=3 \;\Longrightarrow\; \mathbf{{x}}^*=({sol[0]:.2f},\,{sol[1]:.2f},\,{sol[2]:.2f})^T",
            font_size=23,
            color=EMERALD_3B1B,
        )
        plate_uniq = make_floating_plate(eq_uniq, accent=EMERALD_3B1B).to_corner(DR, buff=0.34)
        self.add_fixed_in_frame_mobjects(plate_uniq)

        self.play(FadeIn(p3_tri), Create(seam_lines), FadeIn(hit), FadeOut(plate_two), FadeIn(plate_uniq), run_time=1.3)
        self.wait(2.2)

        # ── Chapter 3: Parallel third plane destroys the common intersection ──
        rec.mark(self, "parallel-inconsistent")
        planes_par = [planes_all[0], planes_all[1], (A[0], float(b[0]) - 2.15)]
        p1_par = build_boxed_plane(axes, 0, planes_par, PLANE_CYAN, box_half=box_half)
        p2_par = build_boxed_plane(axes, 1, planes_par, PLANE_AMBER, box_half=box_half)
        p3_par = build_boxed_plane(axes, 2, planes_par, CORAL_3B1B, box_half=box_half)

        eq_inc = MathTex(r"\text{Parallel planes} \;\Longrightarrow\; \text{no common point}", font_size=23, color=CORAL_3B1B)
        plate_inc = make_floating_plate(eq_inc, accent=CORAL_3B1B).to_corner(DR, buff=0.34)
        self.add_fixed_in_frame_mobjects(plate_inc)

        self.play(
            FadeOut(hit, line12, seam_lines, plate_uniq, p1_tri, p2_tri, p3_tri),
            FadeIn(p1_par, p2_par, p3_par, plate_inc),
            run_time=1.5,
        )
        self.wait(2.2)
        self.stop_ambient_camera_rotation()

        rec.save(self)
