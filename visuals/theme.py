"""Manim Community visual design system (3Blue1Brown-inspired style) for Vitruvian scenes.

Design principles:
- Deep obsidian chalkboard canvas (#04060A) so luminous strokes pop with clarity.
- Signature high-contrast palette: cyan-blue (#58C4DD), yellow-gold (#F9DC5C), i-hat green-teal
  (#5CD0B3), j-hat coral-red (#FC6255), violet (#C78DFF).
- Unified native LaTeX Computer Modern (Tex / MathTex) typography everywhere—no mixed sans-serif fonts.
- Floating equations over subtle obsidian BackgroundRectangles instead of heavy UI cards.
- Layered soft glow halos on primary curves/vectors and slim, delicate axis tips.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from manim import *  # noqa: F403

from visuals.templates.validation import escape_tex_text

# Obsidian canvas & subtle plate tones (aligned with branding/#29 dark ground #08090A)
BG_COLOR = "#08090A"
SURFACE_COLOR = "#0E1015"
GRID_MUTED = "#1C1D21"
GRID_SUBTLE = "#2A2C33"
AXIS_COLOR = "#8A8F98"

# Vitruvian brand chrome accents (from branding/README.md)
INDIGO_BRAND = "#5E6AD2"
LAVENDER_BRAND = "#828FFF"

# Signature 3Blue1Brown semantic math-role palette (aligned with ManimGL constants)
BLUE_3B1B = "#58C4DD"
BLUE_LIGHT = "#9CDCEB"
BLUE_MID = "#29ABCA"
BLUE_DEEP = "#1C758A"
GOLD_3B1B = "#F9DC5C"
AMBER_3B1B = "#F0AC5F"
TEAL_3B1B = "#5CD0B3"
GREEN_3B1B = "#83C167"
CORAL_3B1B = "#FC6255"
PINK_3B1B = "#EC92AB"
VIOLET_3B1B = "#C78DFF"
EMERALD_3B1B = "#68E39A"
TEXT_LIGHT = "#F7F8F8"
TEXT_MUTED = "#8A8F98"


def make_tex_label(
    text: str,
    font_size: int = 24,
    color: str = TEXT_LIGHT,
    bold: bool = False,
) -> Tex:
    """Render plain text in native LaTeX / 3Blue1Brown Computer Modern serif."""
    safe = escape_tex_text(text)
    body = rf"\textbf{{{safe}}}" if bold else safe
    return Tex(body, font_size=font_size, color=color)


def apply_theme(scene: Scene) -> None:
    """Apply deep obsidian background."""
    scene.camera.background_color = BG_COLOR


def add_glow(mob: VMobject, color: str | None = None, factor: float = 1.0) -> VGroup:
    """Wrap a stroked VMobject with soft layered 3B1B chalk-glow halos behind it."""
    c = color or str(mob.get_stroke_color())
    w = float(mob.get_stroke_width()) or 3.0
    outer = mob.copy().set_stroke(c, width=w * 4.2 * factor, opacity=0.07).set_fill(opacity=0)
    inner = mob.copy().set_stroke(c, width=w * 2.1 * factor, opacity=0.18).set_fill(opacity=0)
    return VGroup(outer, inner, mob)


def make_axes(
    x_range: list[float],
    y_range: list[float],
    x_length: float,
    y_length: float,
    include_ticks: bool = True,
) -> Axes:
    """Create sleek 3Blue1Brown-proportioned axes (slim tips, crisp ticks)."""
    return Axes(
        x_range=x_range,
        y_range=y_range,
        x_length=x_length,
        y_length=y_length,
        tips=True,
        axis_config={
            "color": AXIS_COLOR,
            "stroke_width": 1.6,
            "include_ticks": include_ticks,
            "tick_size": 0.06,
            "tip_width": 0.14,
            "tip_height": 0.18,
        },
    )


def make_backdrop_grid(axes: Axes, opacity: float = 0.24) -> VGroup:
    """Create a delicate 3B1B coordinate grid aligned cleanly to an Axes instance."""
    lines = VGroup()
    x_min, x_max, x_step = axes.x_range[0], axes.x_range[1], axes.x_range[2]
    y_min, y_max, y_step = axes.y_range[0], axes.y_range[1], axes.y_range[2]

    x = x_min
    while x <= x_max + 1e-6:
        if abs(x) > 1e-4:
            lines.add(
                Line(
                    axes.c2p(x, y_min),
                    axes.c2p(x, y_max),
                    stroke_color=BLUE_DEEP,
                    stroke_width=0.9,
                    stroke_opacity=opacity,
                )
            )
        x += x_step

    y = y_min
    while y <= y_max + 1e-6:
        if abs(y) > 1e-4:
            lines.add(
                Line(
                    axes.c2p(x_min, y),
                    axes.c2p(x_max, y),
                    stroke_color=BLUE_DEEP,
                    stroke_width=0.9,
                    stroke_opacity=opacity,
                )
            )
        y += y_step
    return lines


def make_header(course_badge: str, title_text: str, max_width: float = 9.2) -> VGroup:
    """Native LaTeX / 3Blue1Brown Computer Modern header: small-caps kicker + serif title + hairline."""
    kicker = Tex(rf"\textsc{{{escape_tex_text(course_badge)}}}", font_size=22, color=BLUE_3B1B)
    dot = Dot(radius=0.034, color=GOLD_3B1B)
    title = Tex(escape_tex_text(title_text), font_size=31, color=TEXT_LIGHT)
    row = VGroup(kicker, dot, title).arrange(RIGHT, buff=0.16, aligned_edge=ORIGIN)
    if row.width > max_width:
        row.scale_to_fit_width(max_width)
    underline = Line(
        LEFT * (row.width * 0.5),
        RIGHT * (row.width * 0.5),
        stroke_width=1.2,
        stroke_opacity=0.45,
    ).set_color_by_gradient(BLUE_3B1B, BLUE_DEEP, BG_COLOR)
    underline.next_to(row, DOWN, buff=0.12, aligned_edge=LEFT)
    header = VGroup(row, underline)
    header.to_corner(UL, buff=0.32)
    return header


def make_floating_plate(mobj: Mobject, accent: str | None = None, buff: float = 0.18) -> VGroup:
    """Float an equation over a soft translucent obsidian backdrop (no heavy SaaS box)."""
    bg = BackgroundRectangle(mobj, color=BG_COLOR, fill_opacity=0.82, buff=buff)
    if accent:
        rule = Line(
            bg.get_corner(DL) + RIGHT * 0.08,
            bg.get_corner(DR) + LEFT * 0.08,
            stroke_color=accent,
            stroke_width=2.0,
            stroke_opacity=0.85,
        )
        return VGroup(bg, rule, mobj)
    return VGroup(bg, mobj)


def make_formula_pill(tex_str: str, accent: str = BLUE_3B1B, font_size: int = 34) -> VGroup:
    """Luminous floating 3B1B equation backed by a soft obsidian plate & delicate accent underline."""
    eq = MathTex(tex_str, font_size=font_size, color=TEXT_LIGHT)
    return make_floating_plate(eq, accent=accent, buff=0.18)


def make_colored_matrix_2x2(
    a: float,
    b: float,
    c: float,
    d: float,
    label: str = "A",
    font_size: int = 34,
) -> VGroup:
    """3Blue1Brown-inspired 2x2 matrix: column 1 in teal (i-hat), column 2 in coral (j-hat)."""
    from visuals.templates.safe_expr import fmt_tex_num

    lhs = MathTex(rf"{label} =", font_size=font_size, color=TEXT_LIGHT)
    mat = Matrix(
        [[fmt_tex_num(a), fmt_tex_num(b)], [fmt_tex_num(c), fmt_tex_num(d)]],
        h_buff=1.15,
        v_buff=0.72,
        bracket_h_buff=0.16,
        bracket_v_buff=0.16,
    ).scale(font_size / 48.0)
    entries = mat.get_entries()
    entries[0].set_color(TEAL_3B1B)
    entries[2].set_color(TEAL_3B1B)
    entries[1].set_color(CORAL_3B1B)
    entries[3].set_color(CORAL_3B1B)
    mat.get_brackets().set_color(TEXT_LIGHT)
    return VGroup(lhs, mat).arrange(RIGHT, buff=0.22)


def make_hud_panel(width: float, height: float) -> RoundedRectangle:
    """Minimal translucent chalkboard backing for side-by-side readouts when needed."""
    return RoundedRectangle(
        corner_radius=0.14,
        width=width,
        height=height,
        fill_color=BG_COLOR,
        fill_opacity=0.82,
        stroke_color=BLUE_DEEP,
        stroke_opacity=0.45,
        stroke_width=1.1,
    )


class ChapterRecorder:
    """Records exact scene timestamps for synchronized chapter navigation in the web player."""

    def __init__(self, scene_id: str) -> None:
        self.scene_id = scene_id
        self.chapters: list[dict[str, object]] = []

    def mark(self, scene: Scene, chapter_id: str) -> None:
        t = round(float(getattr(scene.renderer, "time", 0.0)), 2)
        self.chapters.append({"id": chapter_id, "startSec": t})

    def save(self, scene: Scene) -> None:
        out_dir = Path(os.environ.get("VITRUVIAN_TIMINGS_DIR", "visuals/.build/timings"))
        out_dir.mkdir(parents=True, exist_ok=True)
        total = round(float(getattr(scene.renderer, "time", 0.0)), 2)
        payload = {
            "sceneId": self.scene_id,
            "durationSec": total,
            "chapters": self.chapters,
        }
        (out_dir / f"{self.scene_id}.json").write_text(
            json.dumps(payload, indent=2) + "\n",
            encoding="utf-8",
        )
