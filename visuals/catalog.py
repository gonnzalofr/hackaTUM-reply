"""Visual asset catalog & manifest builder for Vitruvian pre-lecture readiness.

Maps each Manim scene to the TU/e Yr1 Q1 (2WBB0 Calculus Variant 2) and
Yr1 Q2 (5EZA0 Math 1) prerequisite skeleton, merges exact chapter timings
recorded during Manim rendering, and writes `public/visuals/manifest.json`.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
TIMINGS_DIR = ROOT / "visuals" / ".build" / "timings"
PUBLIC_DIR = ROOT / "public" / "visuals"

CATALOG: list[dict[str, Any]] = [
    {
        "id": "precalc-unit-circle-euler",
        "sceneFile": "visuals/scenes/precalc_unit_circle.py",
        "sceneClass": "PrecalcUnitCircleEuler",
        "title": "Unit Circle, Trig Waves & Euler's Formula",
        "shortTitle": "Unit Circle & Euler",
        "trackId": "precalc",
        "trackName": "Pre-Calculus Foundations",
        "courseCode": "2WBB0",
        "courseName": "Calculus Variant 2",
        "term": "Yr1 · Q1",
        "lectureTarget": "Before Lecture 1 (Functions, Trig & Complex Numbers C1/C14)",
        "renderType": "2D Manim",
        "interactiveLab": "unit-circle",
        "prerequisites": [],
        "summary": "See sine and cosine as vertical and horizontal projections of circular motion, then lift rotation onto the complex plane via Euler's formula.",
        "keyFormula": "e^{iθ} = cos(θ) + i·sin(θ)",
        "professorGoal": "Students must read phase angles θ on the unit circle and convert between polar and Cartesian complex form before tackling limits and phasors.",
        "chapters": [
            {
                "id": "unit-circle",
                "title": "Circular projection",
                "startSec": 0.0,
                "formula": "(x, y) = (cos θ, sin θ)",
                "note": "A radius rotating counter-clockwise traces cos(θ) along the horizontal axis and sin(θ) vertically.",
            },
            {
                "id": "trig-waves",
                "title": "Unwinding into waves",
                "startSec": 4.5,
                "formula": "y(θ) = sin θ,  x(θ) = cos θ",
                "note": "Unrolling the angle θ horizontally turns circular height directly into the periodic sine and cosine waveforms.",
            },
            {
                "id": "euler-rotation",
                "title": "Euler's complex rotation",
                "startSec": 12.0,
                "formula": "e^{iπ} + 1 = 0",
                "note": "Interpreting the axes as Re and Im makes e^{iθ} pure rotation on the unit circle — at θ = π you land on -1.",
            },
        ],
        "quickCheck": {
            "prompt": "Why does multiplying any complex number z by e^{iπ/2} rotate it 90° counter-clockwise without changing its length?",
            "hint": "Check both the magnitude |e^{iπ/2}| and what cos(π/2) + i·sin(π/2) simplifies to.",
            "takeaway": "|e^{iθ}| = √(cos²θ + sin²θ) = 1, and e^{iπ/2} = i. Multiplication adds angles and multiplies magnitudes, so length is preserved while angle increases by +π/2.",
        },
    },
    {
        "id": "calc-derivative-tangent",
        "sceneFile": "visuals/scenes/calc_derivative.py",
        "sceneClass": "CalcDerivativeTangent",
        "title": "Limits & Derivatives: Secant to Tangent",
        "shortTitle": "Secant → Tangent",
        "trackId": "calculus",
        "trackName": "Calculus Core",
        "courseCode": "2WBB0",
        "courseName": "Calculus Variant 2",
        "term": "Yr1 · Q1",
        "lectureTarget": "Before Lecture 3 (Limits C2 & Differentiation C3)",
        "renderType": "2D Manim",
        "interactiveLab": "derivative",
        "prerequisites": ["precalc-unit-circle-euler"],
        "summary": "Watch the average slope over a finite step h collapse into the instantaneous tangent line as h → 0, then trace out the full derivative curve f'(x).",
        "keyFormula": "f'(x₀) = lim_{h→0} [f(x₀+h) - f(x₀)] / h",
        "professorGoal": "Students should recognize the derivative as the best local linear approximation—not just a symbolic power rule—before chain rule and Taylor series.",
        "chapters": [
            {
                "id": "secant-slope",
                "title": "Average rate (secant)",
                "startSec": 0.0,
                "formula": "Δy / Δx = (f(x₀+h) - f(x₀)) / h",
                "note": "With finite step h, the secant line connects two distinct points and measures average slope across the interval.",
            },
            {
                "id": "limit-to-tangent",
                "title": "Taking the limit h → 0",
                "startSec": 4.6,
                "formula": "f'(x₀) = lim_{h→0} Δy / Δx",
                "note": "Shrinking h pulls the second point onto x₀; the secant locks into the tangent line touching the curve smoothly.",
            },
            {
                "id": "sweep-derivative",
                "title": "Tracing f'(x) everywhere",
                "startSec": 10.2,
                "formula": "f'(x) = 0 at local extrema",
                "note": "Sliding x₀ across the domain plots the tangent slope at each point—zero wherever the curve flattens out.",
            },
        ],
        "quickCheck": {
            "prompt": "Why can't we simply substitute h = 0 into (f(x₀ + h) - f(x₀)) / h, yet the limit still has a well-defined finite slope?",
            "hint": "Think about what happens to both numerator and denominator as h shrinks.",
            "takeaway": "Direct substitution yields 0/0 (indeterminate), because a single point doesn't determine a line. The limit tracks the ratio of two vanishingly small changes, which converges to the local linear zoom slope.",
        },
    },
    {
        "id": "calc-riemann-ftc",
        "sceneFile": "visuals/scenes/calc_riemann_ftc.py",
        "sceneClass": "CalcRiemannFTC",
        "title": "Riemann Sums & the Fundamental Theorem",
        "shortTitle": "Riemann Sums & FTC",
        "trackId": "calculus",
        "trackName": "Calculus Core",
        "courseCode": "2WBB0",
        "courseName": "Calculus Variant 2",
        "term": "Yr1 · Q1",
        "lectureTarget": "Before Lecture 6 (Integration & Antiderivatives C5)",
        "renderType": "2D Manim",
        "interactiveLab": "riemann",
        "prerequisites": ["calc-derivative-tangent"],
        "summary": "Refine discrete midpoint rectangles from n = 4 to 40 into an exact integral, then see why the accumulation rate dA/dx equals the curve height f(x).",
        "keyFormula": "d/dx ∫_a^x f(t) dt = f(x)",
        "professorGoal": "Before integration techniques and ODEs, students must grasp why differentiation and integration undo each other geometrically.",
        "chapters": [
            {
                "id": "riemann-rectangles",
                "title": "Discrete rectangle sum",
                "startSec": 0.0,
                "formula": "Σ f(tᵢ) Δt  (n = 4)",
                "note": "Start by slicing the interval [a, b] into wide rectangles of width Δt and summing their areas.",
            },
            {
                "id": "limit-integral",
                "title": "Refining Δt → 0",
                "startSec": 3.8,
                "formula": "lim_{n→∞} Σ f(tᵢ) Δt = ∫_a^b f(t) dt",
                "note": "Doubling n shrinks the corner approximation error until the sum locks onto the smooth signed area.",
            },
            {
                "id": "ftc-accumulation",
                "title": "Fundamental Theorem link",
                "startSec": 9.2,
                "formula": "dA ≈ f(x)·dx  ⇒  F'(x) = f(x)",
                "note": "Nudging the right boundary by dx adds a gold strip of height f(x), so the slope of the area curve F(x) is literally f(x).",
            },
        ],
        "quickCheck": {
            "prompt": "If f(x) stays positive on [a, b] but decreases toward zero, is the accumulated area F(x) = ∫_a^x f(t) dt increasing or decreasing?",
            "hint": "Look at the sign of the added gold strip dA = f(x) dx.",
            "takeaway": "F(x) is still strictly increasing—just more slowly—because F'(x) = f(x) > 0. The curve F(x) becomes concave down since F''(x) = f'(x) < 0.",
        },
    },
    {
        "id": "calc-3d-gradient-surface",
        "sceneFile": "visuals/scenes/calc_3d_gradient.py",
        "sceneClass": "Calc3DGradientSurface",
        "title": "3D Surface, Partial Derivatives & Gradient",
        "shortTitle": "3D Surface & Gradient",
        "trackId": "calculus",
        "trackName": "Calculus Core",
        "courseCode": "2WBB0 → 5EZA0",
        "courseName": "Calculus to Vector Space Bridge",
        "term": "Yr1 · Q1→Q2",
        "lectureTarget": "Before Multivariable / Vector Geometry Intro",
        "renderType": "3D Manim",
        "interactiveLab": "surface-3d",
        "prerequisites": ["calc-derivative-tangent"],
        "summary": "Orbit a 3D surface z = f(x, y), slice along constant-y and constant-x curves for partial derivatives, build the tangent plane, and project the steepest-ascent gradient vector.",
        "keyFormula": "∇f(x, y) = [∂f/∂x, ∂f/∂y]ᵀ",
        "professorGoal": "Bridge 1D tangent lines into 3D tangent planes and vector-valued slopes ahead of vector spaces, planes, and optimization.",
        "chapters": [
            {
                "id": "surface-3d",
                "title": "3D scalar height field",
                "startSec": 0.0,
                "formula": "z = 2.2·exp(-0.34(x² + y²))",
                "note": "A function of two variables lifts every point (x, y) in the floor plane up to height z = f(x, y).",
            },
            {
                "id": "partial-slices",
                "title": "Directional slice curves",
                "startSec": 5.0,
                "formula": "∂f/∂x (fix y),  ∂f/∂y (fix x)",
                "note": "Holding one coordinate constant slices the 3D hill into ordinary 1D curves whose slopes are the partial derivatives.",
            },
            {
                "id": "tangent-plane-gradient",
                "title": "Tangent plane & ∇f",
                "startSec": 8.8,
                "formula": "z ≈ z₀ + fₓ(x-x₀) + fᵧ(y-y₀)",
                "note": "Both partial slopes span the local tangent plane, while the 2D gradient vector ∇f on the floor always points straight uphill.",
            },
        ],
        "quickCheck": {
            "prompt": "Why does the gradient vector ∇f(x₀, y₀) live in the 2D input plane (x, y) rather than pointing diagonally up into 3D space?",
            "hint": "Count the components of [∂f/∂x, ∂f/∂y]ᵀ and ask what direction you can walk in the domain.",
            "takeaway": "∇f tells you which direction to step in the input domain (x, y) to increase z fastest—its length |∇f| encodes how steep that climb is.",
        },
    },
    {
        "id": "linalg-matrix-transform",
        "sceneFile": "visuals/scenes/linalg_transform.py",
        "sceneClass": "LinalgMatrixTransform",
        "title": "Matrix Transformations, Basis & Determinant",
        "shortTitle": "Matrices & Determinant",
        "trackId": "linalg",
        "trackName": "Math 1 · Linear Algebra Prep",
        "courseCode": "5EZA0",
        "courseName": "Math 1 (Linear Algebra for EE)",
        "term": "Yr1 · Q2",
        "lectureTarget": "Before Lecture 2 (Matrix Algebra & Determinants)",
        "renderType": "2D Manim",
        "interactiveLab": "matrix-2d",
        "prerequisites": ["precalc-unit-circle-euler"],
        "summary": "Read a 2×2 matrix geometrically: its columns record where the basis vectors i-hat and j-hat land, det(A) measures area scaling, and det(B) = 0 collapses 2D space onto a line.",
        "keyFormula": "Area(A·□) = |det(A)| = |ad - bc|",
        "professorGoal": "Students who see matrices as space deformations immediately understand why det(A) = 0 means non-invertible, rank collapse, and dependent columns.",
        "chapters": [
            {
                "id": "basis-vectors",
                "title": "Columns = transformed basis",
                "startSec": 0.0,
                "formula": "A = [A·î  A·ĵ]",
                "note": "Because linearity preserves grids, knowing where just two basis vectors land fixes the fate of every vector in ℝ².",
            },
            {
                "id": "apply-matrix",
                "title": "Grid morph & det(A) area",
                "startSec": 2.8,
                "formula": "det(A) = 2.0(1.5) - 1.0(0.5) = 2.5",
                "note": "The unit square stretches into a parallelogram of area 2.5—every region in the plane scales by the exact same factor |det(A)|.",
            },
            {
                "id": "singular-collapse",
                "title": "Singular matrix (det = 0)",
                "startSec": 8.2,
                "formula": "det(B) = 0  ⇒  rank(B) = 1",
                "note": "When the columns become collinear, area collapses to zero; multiple inputs land on the same output, so no inverse B⁻¹ can undo it.",
            },
        ],
        "quickCheck": {
            "prompt": "Geometrically, why does det(A) = 0 guarantee that A⁻¹ cannot exist?",
            "hint": "Think about what happens to the dimension of the output space when the unit square flattens to zero area.",
            "takeaway": "Zero area means 2D space got squashed onto a 1D line (or a point). Infinitely many distinct input vectors collide onto the same output, making reversal impossible.",
        },
    },
    {
        "id": "linalg-eigen-and-projection",
        "sceneFile": "visuals/scenes/linalg_eigen_proj.py",
        "sceneClass": "LinalgEigenAndProjection",
        "title": "Eigenvectors & Orthogonal Projection",
        "shortTitle": "Eigen & Projection",
        "trackId": "linalg",
        "trackName": "Math 1 · Linear Algebra Prep",
        "courseCode": "5EZA0",
        "courseName": "Math 1 (Linear Algebra for EE)",
        "term": "Yr1 · Q2",
        "lectureTarget": "Before Lecture 5 (Eigenvalues & Orthogonality)",
        "renderType": "2D Manim",
        "interactiveLab": "eigen-proj",
        "prerequisites": ["linalg-matrix-transform"],
        "summary": "Contrast ordinary vectors knocked off their span with eigenvectors that purely stretch by λ, then visualize orthogonal projection and its perpendicular least-squares residual.",
        "keyFormula": "Av = λv   |   proj_u(v) = (v·u / u·u) u",
        "professorGoal": "Lock in geometric intuition for invariant eigenspaces (crucial for EE coupled ODEs) and orthogonal projections (crucial for Gram-Schmidt and least squares).",
        "chapters": [
            {
                "id": "non-eigenvectors",
                "title": "Typical vectors rotate",
                "startSec": 0.0,
                "formula": "Av not parallel to v",
                "note": "Under a matrix transformation A, a generic vector gets knocked off its original dashed span line.",
            },
            {
                "id": "eigenvector-spans",
                "title": "Invariant eigen-directions",
                "startSec": 4.4,
                "formula": "Av₁ = 2.5 v₁,  Av₂ = 1.0 v₂",
                "note": "Eigenvectors are the special axes that stay locked on their own span lines—A acts on them like simple scalar multiplication.",
            },
            {
                "id": "orthogonal-projection",
                "title": "Orthogonal projection & error",
                "startSec": 10.4,
                "formula": "e = v - v̂,  e · u = 0",
                "note": "Dropping a 90° perpendicular onto span(u) finds the unique closest approximation v̂—the geometric core of least-squares fitting.",
            },
        ],
        "quickCheck": {
            "prompt": "Why must the residual error vector e = v - v̂ be perpendicular to the subspace u for v̂ to be the closest point to v?",
            "hint": "Apply the Pythagorean theorem to any other candidate point w along the line span(u).",
            "takeaway": "For any other point w on the line, ‖v - w‖² = ‖e‖² + ‖v̂ - w‖² ≥ ‖e‖². The hypotenuse is always strictly longer than the perpendicular leg.",
        },
    },
    {
        "id": "linalg-3d-planes",
        "sceneFile": "visuals/scenes/linalg_3d_planes.py",
        "sceneClass": "Linalg3DPlanes",
        "title": "3D Linear Systems: Intersecting Planes in ℝ³",
        "shortTitle": "3D Intersecting Planes",
        "trackId": "linalg",
        "trackName": "Math 1 · Linear Algebra Prep",
        "courseCode": "5EZA0",
        "courseName": "Math 1 (Linear Algebra for EE)",
        "term": "Yr1 · Q2",
        "lectureTarget": "Before Lecture 1 (Systems of Linear Equations & Rank)",
        "renderType": "3D Manim",
        "interactiveLab": "planes-3d",
        "prerequisites": ["linalg-matrix-transform"],
        "summary": "Visualize a 3×3 linear system Ax = b as three planes in 3D space: two planes meet in a line, a third independent plane pins down a unique point, while parallel planes leave no solution.",
        "keyFormula": "Ax = b  (rank A = 3 ⇒ unique x* ∈ ℝ³)",
        "professorGoal": "Give students a concrete 3D mental model of unique, infinitely many, and inconsistent systems before Gaussian elimination and RREF.",
        "chapters": [
            {
                "id": "two-planes-line",
                "title": "Two planes meet in a line",
                "startSec": 0.0,
                "formula": "2 equations in 3 unknowns ⇒ 1D line",
                "note": "Two non-parallel planes in ℝ³ always cut across each other along a full line (one free variable).",
            },
            {
                "id": "unique-point",
                "title": "Third plane locks x*",
                "startSec": 4.8,
                "formula": "rank(A) = 3 ⇒ unique x*",
                "note": "A third plane whose normal isn't a combination of the first two slices that line at a single golden point.",
            },
            {
                "id": "parallel-inconsistent",
                "title": "Parallel planes (no solution)",
                "startSec": 8.6,
                "formula": "rank(A) < rank([A|b]) ⇒ inconsistent",
                "note": "Shifting a parallel plane removes any point lying on all three surfaces simultaneously—showing up as [0 0 0 | c] in RREF.",
            },
        ],
        "quickCheck": {
            "prompt": "If a 3×3 system has rank(A) = 2 and rank([A|b]) = 2, what geometric shape is its solution set in ℝ³?",
            "hint": "Recall the rank-nullity theorem: how many free variables remain out of 3?",
            "takeaway": "There is 3 - 2 = 1 free variable, so all three planes intersect along a common 1D line in ℝ³ (infinitely many solutions).",
        },
    },
]


def build_manifest() -> dict[str, Any]:
    items: list[dict[str, Any]] = []
    for entry in CATALOG:
        item = dict(entry)
        scene_id = entry["id"]
        timings_path = TIMINGS_DIR / f"{scene_id}.json"

        chapters = [dict(c) for c in entry["chapters"]]
        duration_sec = 18.0
        if timings_path.exists():
            tdata = json.loads(timings_path.read_text(encoding="utf-8"))
            duration_sec = float(tdata.get("durationSec", duration_sec))
            by_id = {c["id"]: float(c["startSec"]) for c in tdata.get("chapters", [])}
            for ch in chapters:
                if ch["id"] in by_id:
                    ch["startSec"] = by_id[ch["id"]]

        clip_rel = f"/visuals/clips/{scene_id}.mp4"
        poster_rel = f"/visuals/posters/{scene_id}.png"
        clip_abs = PUBLIC_DIR / "clips" / f"{scene_id}.mp4"
        poster_abs = PUBLIC_DIR / "posters" / f"{scene_id}.png"

        item["chapters"] = chapters
        item["durationSec"] = round(duration_sec, 2)
        item["videoUrl"] = clip_rel
        item["posterUrl"] = poster_rel
        item["ready"] = clip_abs.exists() and poster_abs.exists()
        item["sizeKb"] = round(clip_abs.stat().st_size / 1024, 1) if clip_abs.exists() else 0
        items.append(item)

    return {
        "version": 1,
        "courseSkeleton": {
            "title": "TU/e Electrical Engineering · Pre-Lecture Math Readiness",
            "courses": [
                {"code": "2WBB0", "name": "Calculus Variant 2", "term": "Yr1 · Q1"},
                {"code": "5EZA0", "name": "Math 1 (Linear Algebra)", "term": "Yr1 · Q2"},
            ],
        },
        "assets": items,
    }


def main() -> None:
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    manifest = build_manifest()
    out_path = PUBLIC_DIR / "manifest.json"
    out_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    ready_count = sum(1 for a in manifest["assets"] if a["ready"])
    print(f"Wrote {out_path} ({ready_count}/{len(manifest['assets'])} rendered clips ready)")


if __name__ == "__main__":
    main()
