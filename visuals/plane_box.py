"""Exact 3D bounding-cube polygon clipping and 3-plane BSP splitting for Manim scenes.

Clips every plane `n · x = rhs` flush against the shared bounding cube `[-B, B]^3`
(consistent xy/z domain) and splits intersecting planes cleanly along their exact
intersection lines so Cairo depth sorting renders razor-sharp seams at every angle.
"""

from __future__ import annotations

import math
from typing import Sequence

import numpy as np


def clip_polygon_halfspace(
    verts: Sequence[np.ndarray],
    normal: np.ndarray,
    rhs: float,
    keep_ge: bool = True,
    eps: float = 1e-7,
) -> list[np.ndarray]:
    """Sutherland-Hodgman clip of a convex 3D polygon against `normal · x >= rhs` (or `<=`)."""
    if len(verts) < 3:
        return []
    sign = 1.0 if keep_ge else -1.0

    def dist(p: np.ndarray) -> float:
        return sign * (float(np.dot(normal, p)) - rhs)

    out: list[np.ndarray] = []
    n = len(verts)
    for i in range(n):
        a = verts[i]
        b = verts[(i + 1) % n]
        da = dist(a)
        db = dist(b)
        a_in = da >= -eps
        b_in = db >= -eps
        if a_in and b_in:
            out.append(b)
        elif a_in and not b_in:
            denom = da - db
            if abs(denom) > 1e-12:
                t = max(0.0, min(1.0, da / denom))
                out.append(a + t * (b - a))
        elif not a_in and b_in:
            denom = da - db
            if abs(denom) > 1e-12:
                t = max(0.0, min(1.0, da / denom))
                out.append(a + t * (b - a))
            out.append(b)

    # Deduplicate consecutive near-identical vertices
    cleaned: list[np.ndarray] = []
    for v in out:
        if not cleaned or float(np.linalg.norm(v - cleaned[-1])) > 1e-5:
            cleaned.append(v)
    if len(cleaned) >= 2 and float(np.linalg.norm(cleaned[0] - cleaned[-1])) <= 1e-5:
        cleaned.pop()
    return cleaned if len(cleaned) >= 3 else []


def polygon_area_3d(verts: Sequence[np.ndarray]) -> float:
    if len(verts) < 3:
        return 0.0
    origin = verts[0]
    total = 0.0
    for i in range(1, len(verts) - 1):
        total += 0.5 * float(np.linalg.norm(np.cross(verts[i] - origin, verts[i + 1] - origin)))
    return total


def clip_plane_to_box(
    normal: np.ndarray,
    rhs: float,
    box_half: float = 2.0,
) -> list[np.ndarray]:
    """Return the exact convex 3D polygon of `normal · x = rhs` inside `[-box_half, box_half]^3`."""
    n = np.asarray(normal, dtype=float)
    n_len2 = float(np.dot(n, n))
    if n_len2 < 1e-10:
        return []
    n_hat = n / math.sqrt(n_len2)
    p0 = (rhs / n_len2) * n
    ref = np.array([1.0, 0.0, 0.0]) if abs(n_hat[0]) < 0.8 else np.array([0.0, 1.0, 0.0])
    e1 = np.cross(n_hat, ref)
    e1 /= float(np.linalg.norm(e1))
    e2 = np.cross(n_hat, e1)

    big = box_half * 6.0
    poly: list[np.ndarray] = [
        p0 - big * e1 - big * e2,
        p0 + big * e1 - big * e2,
        p0 + big * e1 + big * e2,
        p0 - big * e1 + big * e2,
    ]
    # Clip against all 6 faces of [-box_half, box_half]^3
    box_planes = (
        (np.array([1.0, 0.0, 0.0]), -box_half),
        (np.array([-1.0, 0.0, 0.0]), -box_half),
        (np.array([0.0, 1.0, 0.0]), -box_half),
        (np.array([0.0, -1.0, 0.0]), -box_half),
        (np.array([0.0, 0.0, 1.0]), -box_half),
        (np.array([0.0, 0.0, -1.0]), -box_half),
    )
    for bn, brhs in box_planes:
        poly = clip_polygon_halfspace(poly, bn, brhs, keep_ge=True)
        if not poly:
            return []
    return poly if polygon_area_3d(poly) > 1e-4 else []


def split_plane_fragments(
    target_idx: int,
    planes: Sequence[tuple[np.ndarray, float]],
    box_half: float = 2.0,
) -> tuple[list[np.ndarray], list[list[np.ndarray]]]:
    """Return (full_box_polygon, bsp_sub_polygons) for plane `target_idx` split by all other planes."""
    n_t, b_t = planes[target_idx]
    full_poly = clip_plane_to_box(n_t, b_t, box_half=box_half)
    if not full_poly:
        return [], []

    frags: list[list[np.ndarray]] = [full_poly]
    for j, (n_o, b_o) in enumerate(planes):
        if j == target_idx:
            continue
        next_frags: list[list[np.ndarray]] = []
        for frag in frags:
            pos = clip_polygon_halfspace(frag, n_o, b_o, keep_ge=True)
            neg = clip_polygon_halfspace(frag, n_o, b_o, keep_ge=False)
            if pos and polygon_area_3d(pos) > 1e-4:
                next_frags.append(pos)
            if neg and polygon_area_3d(neg) > 1e-4:
                next_frags.append(neg)
        if next_frags:
            frags = next_frags
    return full_poly, frags


def plane_pair_segment_in_box(
    n1: np.ndarray,
    b1: float,
    n2: np.ndarray,
    b2: float,
    box_half: float = 2.0,
) -> tuple[np.ndarray, np.ndarray] | None:
    """Intersect two planes and clip the resulting 3D line strictly to `[-box_half, box_half]^3`."""
    d = np.cross(n1, n2)
    d_len2 = float(np.dot(d, d))
    if d_len2 < 1e-8:
        return None
    n1n1 = float(np.dot(n1, n1))
    n2n2 = float(np.dot(n2, n2))
    n1n2 = float(np.dot(n1, n2))
    c1 = (b1 * n2n2 - b2 * n1n2) / d_len2
    c2 = (b2 * n1n1 - b1 * n1n2) / d_len2
    p0 = c1 * n1 + c2 * n2
    d_hat = d / math.sqrt(d_len2)

    t_min, t_max = -1e6, 1e6
    for axis in range(3):
        o = float(p0[axis])
        comp = float(d_hat[axis])
        if abs(comp) < 1e-9:
            if o < -box_half - 1e-6 or o > box_half + 1e-6:
                return None
        else:
            t1 = (-box_half - o) / comp
            t2 = (box_half - o) / comp
            t_min = max(t_min, min(t1, t2))
            t_max = min(t_max, max(t1, t2))
    if t_max - t_min <= 1e-5:
        return None
    return (p0 + t_min * d_hat, p0 + t_max * d_hat)


def cube_edges(box_half: float = 2.0) -> list[tuple[np.ndarray, np.ndarray]]:
    """Return the 12 edges of the bounding cube `[-box_half, box_half]^3`."""
    b = box_half
    corners = [
        np.array([sx * b, sy * b, sz * b])
        for sx in (-1.0, 1.0)
        for sy in (-1.0, 1.0)
        for sz in (-1.0, 1.0)
    ]
    # Index mapping: 0:(-,-,-), 1:(-,-,+), 2:(-,+,-), 3:(-,+,+), 4:(+,-,-), 5:(+,-,+), 6:(+,+,-), 7:(+,+,+)
    pairs = [
        (0, 1), (2, 3), (4, 5), (6, 7),  # z-edges
        (0, 2), (1, 3), (4, 6), (5, 7),  # y-edges
        (0, 4), (1, 5), (2, 6), (3, 7),  # x-edges
    ]
    return [(corners[i], corners[j]) for i, j in pairs]
