#!/usr/bin/env bash
set -euo pipefail

# Reproducible Manim Community render pipeline for Vitruvian pre-lecture visual assets.
# Renders all (or specified) scenes via Docker (pinned Manim Community v0.22.1 digest)
# or local `manim`, optimizes MP4s for instant web playback, extracts poster PNG frames,
# and rebuilds `public/visuals/manifest.json` with exact measured chapter timestamps.
#
# Usage:
#   ./visuals/render.sh                  # render all 7 scenes at 720p30 (-qm)
#   QUALITY=l ./visuals/render.sh        # fast 480p15 draft preview (-ql)
#   QUALITY=h ./visuals/render.sh        # full 1080p60 render (-qh)
#   ./visuals/render.sh calc-derivative-tangent   # render a single scene by id

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
QUALITY="${QUALITY:-m}"
IMAGE="${MANIM_IMAGE:-manimcommunity/manim@sha256:af29da8765a26ab1f9f1d61d401e95d50520753634ed8e343fd5c05283a459e7}"
FILTER="${1:-all}"

BUILD_DIR="$REPO_ROOT/visuals/.build"
OUT_CLIPS="$REPO_ROOT/public/visuals/clips"
OUT_POSTERS="$REPO_ROOT/public/visuals/posters"
mkdir -p "$BUILD_DIR/media" "$BUILD_DIR/timings" "$OUT_CLIPS" "$OUT_POSTERS"

# Scene registry: id|file|class|poster_seek_sec
SCENES=(
  "precalc-functions-and-graphs|visuals/scenes/precalc_functions_graphs.py|PrecalcFunctionsGraphs|14.5"
  "precalc-average-rate-of-change|visuals/scenes/precalc_average_rate.py|PrecalcAverageRateOfChange|8.0"
  "precalc-limits-intuition|visuals/scenes/precalc_limits_intuition.py|PrecalcLimitsIntuition|10.5"
  "precalc-unit-circle-euler|visuals/scenes/precalc_unit_circle.py|PrecalcUnitCircleEuler|16.8"
  "calc-derivative-tangent|visuals/scenes/calc_derivative.py|CalcDerivativeTangent|14.0"
  "calc-riemann-ftc|visuals/scenes/calc_riemann_ftc.py|CalcRiemannFTC|13.5"
  "calc-3d-gradient-surface|visuals/scenes/calc_3d_gradient.py|Calc3DGradientSurface|11.5"
  "linalg-matrix-transform|visuals/scenes/linalg_transform.py|LinalgMatrixTransform|7.4"
  "linalg-eigen-and-projection|visuals/scenes/linalg_eigen_proj.py|LinalgEigenAndProjection|16.4"
  "linalg-3d-planes|visuals/scenes/linalg_3d_planes.py|Linalg3DPlanes|8.2"
)

run_in_manim() {
  if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    docker run --rm \
      -u "$(id -u):$(id -g)" \
      -e "HOME=/tmp" \
      -e "PYTHONPATH=/manim" \
      -e "VITRUVIAN_TIMINGS_DIR=/manim/visuals/.build/timings" \
      -v "$REPO_ROOT/visuals:/manim/visuals" \
      -v "$REPO_ROOT/public/visuals:/manim/public/visuals" \
      -w /manim \
      "$IMAGE" \
      "$@"
  elif command -v manim >/dev/null 2>&1; then
    echo "Warning: Docker daemon unavailable; running local manim without container isolation." >&2
    (cd "$REPO_ROOT" && PYTHONPATH="$REPO_ROOT" VITRUVIAN_TIMINGS_DIR="$BUILD_DIR/timings" "$@")
  else
    echo "Error: neither Docker nor local manim is available." >&2
    exit 1
  fi
}

render_one() {
  local id="$1"
  local file="$2"
  local cls="$3"
  local poster_t="$4"

  echo "==> Rendering ${id} (${cls}, quality=-q${QUALITY})..."
  run_in_manim manim \
    "-q${QUALITY}" \
    --media_dir visuals/.build/media \
    --output_file "${id}.mp4" \
    "$file" "$cls"

  local raw_mp4
  raw_mp4="$(find "$BUILD_DIR/media/videos" -name "${id}.mp4" -not -path '*/partial_movie_files/*' | head -n 1)"
  if [[ -z "$raw_mp4" || ! -f "$raw_mp4" ]]; then
    echo "Error: rendered MP4 not found for ${id}" >&2
    exit 1
  fi
  local raw_rel="${raw_mp4#"$REPO_ROOT"/}"

  echo "==> Post-processing MP4 (faststart) + extracting poster for ${id}..."
  run_in_manim python3 visuals/postprocess.py \
    "$id" \
    "$raw_rel" \
    "public/visuals/clips/${id}.mp4" \
    "public/visuals/posters/${id}.png" \
    "$poster_t"
}

for row in "${SCENES[@]}"; do
  IFS='|' read -r id file cls poster_t <<< "$row"
  if [[ "$FILTER" == "all" || "$FILTER" == "$id" ]]; then
    render_one "$id" "$file" "$cls" "$poster_t"
  fi
done

python3 "$REPO_ROOT/visuals/catalog.py"
echo "Done."
