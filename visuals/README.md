# Vitruvian Visual Asset Pipeline (Manim Community)

This directory generates pre-lecture mathematical visualizations (2D + 3D animations made with Manim Community, in a 3Blue1Brown-inspired style) and their synchronized metadata manifest consumed by the React app (`public/visuals/manifest.json`).

For **what & when to use each resource during a student session** (5-minute lecture recipes, misconception triggers, React drop-in card, and Bedrock agent tool schema), see [`docs/agent-harness/visual/cookbook.md`](../docs/agent-harness/visual/cookbook.md).

## Curriculum Coverage (TU/e Yr1 Q1 & Q2)

| Asset ID | Course | Render | Concept |
|---|---|---|---|
| `precalc-unit-circle-euler` | `2WBB0` Calculus Variant 2 (C1/C14) | 2D Manim | Unit circle, sine/cosine waves, and Euler's formula $e^{i\theta}$ |
| `calc-derivative-tangent` | `2WBB0` Calculus Variant 2 (C2/C3) | 2D Manim | Limits, secant-to-tangent collapse, and tracing $f'(x)$ |
| `calc-riemann-ftc` | `2WBB0` Calculus Variant 2 (C5) | 2D Manim | Riemann rectangles refining into $\int_a^b f(t)\,dt$ and the FTC |
| `calc-3d-gradient-surface` | `2WBB0 → 5EZA0` Bridge | 3D Manim (`ThreeDScene`) | 3D surface $z=f(x,y)$, partial slice curves, tangent plane, and $\nabla f$ |
| `linalg-matrix-transform` | `5EZA0` Math 1 (Matrices) | 2D Manim | Basis vector image, grid morph, $|\det(A)|$ area scaling, singular collapse |
| `linalg-eigen-and-projection` | `5EZA0` Math 1 (Eigen & Orthogonality) | 2D Manim | Invariant eigenvector spans $A\mathbf{v}=\lambda\mathbf{v}$ and orthogonal projection |
| `linalg-3d-planes` | `5EZA0` Math 1 (3D Systems) | 3D Manim (`ThreeDScene`) | Three intersecting planes in $\mathbb{R}^3$, rank, unique point, and parallel collapse |

## Rendering Pre-Rendered Core Assets

Requires Docker (pinned Manim Community v0.22.1 image digest with full TeX + PyAV + Pillow + Cairo + Pango) or a local `manim` install:

```bash
# Render all 7 scenes at 720p30 (default) + extract posters + rebuild manifest.json
./visuals/render.sh

# Fast 480p15 preview
QUALITY=l ./visuals/render.sh

# Full 1080p60 release build
QUALITY=h ./visuals/render.sh

# Re-render a single scene by ID
./visuals/render.sh linalg-3d-planes
```

Each scene automatically records exact chapter timestamps via `ChapterRecorder` (`visuals/theme.py`) into `visuals/.build/timings/<id>.json`. `visuals/catalog.py` merges those timings with course skeleton metadata into `public/visuals/manifest.json`.

## Parameterized Prototype CLI (`visuals/render_template.py`)

`visuals/render_template.py` is a **standalone prototype CLI** (not yet wired into `server/`) for rendering any of the 14 parameterized templates in a hardened Docker sandbox (`--network=none`, `--cap-drop=ALL`, `--read-only`, mounts only `visuals/` read-only). Outputs are written to `public/visuals/generated/` (git-ignored) for local dev preview; production serving requires a follow-up `server/` route or S3 upload.
