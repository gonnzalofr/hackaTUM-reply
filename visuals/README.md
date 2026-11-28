# Vitruvian Visual Asset Pipeline (Manim Community)

This directory generates the 3Blue1Brown-style pre-lecture mathematical visualizations (2D + 3D Manim animations) and their synchronized metadata manifest consumed by the React app (`public/visuals/manifest.json`).

For **what & when to use each resource during a student session** (5-minute lecture recipes, misconception triggers, React drop-in card, and Bedrock agent tool schema), see [`docs/visual-cookbook.md`](../docs/visual-cookbook.md).

## Curriculum Coverage (TU/e Yr1 Q1 & Q2)

| Asset ID | Course | Render | Concept |
|---|---|---|---|
| `precalc-unit-circle-euler` | `2WBB0` Calculus Variant 2 (C1/C14) | 2D Manim | Unit circle, sine/cosine waves, and Euler's formula $e^{i\theta}$ |
| `calc-derivative-tangent` | `2WBB0` Calculus Variant 2 (C2/C3) | 2D Manim | Limits, secant-to-tangent collapse, and tracing $f'(x)$ |
| `calc-riemann-ftc` | `2WBB0` Calculus Variant 2 (C5) | 2D Manim | Riemann rectangles refining into $\int_a^b f(t)\,dt$ and the FTC |
| `calc-3d-gradient-surface` | `2WBB0 → 5EZA0` Bridge | 3D Manim (`ThreeDScene`) | 3D surface $z=f(x,y)$, partial slice curves, tangent plane, and $\nabla f$ |
| `linalg-matrix-transform` | `5EZA0` Math 1 (Matrices) | 2D Manim | Basis vector image, grid morph, $|\det(A)|$ area scaling, singular collapse |
| `linalg-eigen-and-projection` | `5EZA0` Math 1 (Eigen & Orthogonality) | 2D Manim | Invariant eigenvector spans $A\mathbf{v}=\lambda\mathbf{v}$ and orthogonal projection |

## Rendering Assets

Requires Docker (`manimcommunity/manim:stable`, includes full TeX + ffmpeg + Cairo + Pango) or a local `manim` + `ffmpeg` install:

```bash
# Render all 6 scenes at 720p30 (default) + extract posters + rebuild manifest.json
./visuals/render.sh

# Fast 480p15 preview
QUALITY=l ./visuals/render.sh

# Full 1080p60 release build
QUALITY=h ./visuals/render.sh

# Re-render a single scene by ID
./visuals/render.sh linalg-matrix-transform
```

Each scene automatically records exact chapter timestamps via `ChapterRecorder` (`visuals/theme.py`) into `visuals/.build/timings/<id>.json`. `visuals/catalog.py` merges those timings with course skeleton metadata into `public/visuals/manifest.json`.
