#!/usr/bin/env python3
"""Hardened, headless parameterized Manim template renderer for the Vitruvian Agent Harness.

Security & reliability guardrails:
- Strict payload validation + AST-only math evaluation (zero eval/raw LaTeX injection).
- Hardened Docker execution sandbox: --network=none, --cap-drop=ALL, --read-only,
  --security-opt=no-new-privileges, --memory=1g, --cpus=2, --pids-limit=128.
- Wall-clock timeout with forced container cleanup to prevent zombie renders.
- Content-addressed SHA-256 caching + LRU disk eviction cap.

Examples:
  python3 visuals/render_template.py visuals/examples/5eza0_symmetric_eigen.json
  python3 visuals/render_template.py visuals/examples/2wbb0_expr_discontinuous.json --format png
  python3 visuals/render_template.py --json '{"templateId":"expr_2d_plot","params":{"expr":"sin(2*x)/(x^2+1)"}}'
"""

from __future__ import annotations

import argparse
import json
import os
import secrets
import shutil
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))

from visuals.templates.validation import (  # noqa: E402
    TEMPLATE_CLASS_MAP,
    payload_hash,
    validate_payload,
    validate_slug,
)

MANIM_IMAGE = os.environ.get("MANIM_IMAGE", "manimcommunity/manim:stable")
CACHE_ROOT = REPO_ROOT / "public" / "visuals" / "generated"
BUILD_ROOT = REPO_ROOT / "visuals" / ".build" / "templates"
DEFAULT_TIMEOUT_SEC = int(os.environ.get("VITRUVIAN_RENDER_TIMEOUT", "60"))
MAX_CACHE_ENTRIES = int(os.environ.get("VITRUVIAN_MAX_CACHE_ENTRIES", "80"))


def evict_lru_cache(max_entries: int = MAX_CACHE_ENTRIES) -> None:
    """Cap generated cache artifacts by mtime so on-demand renders never exhaust disk."""
    if not CACHE_ROOT.exists():
        return
    metas = sorted(CACHE_ROOT.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)
    for stale in metas[max_entries:]:
        stem = stale.stem
        for ext in (".json", ".mp4", ".png"):
            target = CACHE_ROOT / f"{stem}{ext}"
            if target.exists():
                target.unlink(missing_ok=True)


def run_manim_cmd(args: list[str], extra_env: dict[str, str], timeout_sec: int = DEFAULT_TIMEOUT_SEC) -> None:
    use_docker = (
        shutil.which("docker") is not None
        and subprocess.run(["docker", "info"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
    )

    container_name = f"vitruvian-render-{secrets.token_hex(6)}"
    if use_docker:
        cmd = [
            "docker", "run", "--rm",
            "--name", container_name,
            "--network=none",
            "--cap-drop=ALL",
            "--security-opt=no-new-privileges",
            "--read-only",
            "--tmpfs", "/tmp:rw,noexec,nosuid,size=256m",
            "--memory=1g",
            "--memory-swap=1g",
            "--cpus=2",
            "--pids-limit=128",
            "-u", f"{os.getuid()}:{os.getgid()}",
            "-e", "HOME=/tmp",
            "-e", "PYTHONPATH=/manim",
        ]
        for k, v in extra_env.items():
            cmd.extend(["-e", f"{k}={v}"])
        # Mount repo read-only except the narrow build + generated cache dirs
        cmd.extend([
            "-v", f"{REPO_ROOT}:/manim:ro",
            "-v", f"{BUILD_ROOT}:/manim/visuals/.build/templates:rw",
            "-v", f"{CACHE_ROOT}:/manim/public/visuals/generated:rw",
            "-w", "/manim",
            MANIM_IMAGE,
            *args,
        ])
    elif shutil.which("manim") is not None:
        cmd = args
    else:
        raise RuntimeError("Neither Docker nor local manim is available.")

    env = os.environ.copy()
    env["PYTHONPATH"] = str(REPO_ROOT)
    env.update(extra_env)
    try:
        proc = subprocess.run(cmd, env=env, capture_output=True, text=True, timeout=timeout_sec)
    except subprocess.TimeoutExpired as exc:
        if use_docker:
            subprocess.run(["docker", "rm", "-f", container_name], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        raise RuntimeError(f"Manim render timed out after {timeout_sec}s and was terminated.") from exc

    if proc.returncode != 0:
        raise RuntimeError(f"Manim command failed ({proc.returncode}):\n{proc.stderr[-1500:]}\n{proc.stdout[-800:]}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Render a parameterized Manim visual template safely.")
    parser.add_argument("example_file", nargs="?", help="Path to a JSON example file")
    parser.add_argument("--json", dest="json_str", help="Inline JSON payload string")
    parser.add_argument("--format", choices=("mp4", "png"), default="mp4", help="Output format: full mp4 or fast last-frame png")
    parser.add_argument("--quality", choices=("l", "m", "h"), default="m", help="Manim quality flag (default: m = 720p30)")
    parser.add_argument("--timeout", type=int, default=DEFAULT_TIMEOUT_SEC, help="Hard render timeout in seconds")
    parser.add_argument("--force", action="store_true", help="Ignore cache and re-render")
    args = parser.parse_args()

    if args.json_str:
        if len(args.json_str) > 8192:
            raise SystemExit("Payload exceeds 8 KB safety cap")
        raw = json.loads(args.json_str)
    elif args.example_file:
        p = Path(args.example_file)
        if p.stat().st_size > 16384:
            raise SystemExit("Example JSON exceeds 16 KB safety cap")
        raw = json.loads(p.read_text(encoding="utf-8"))
    else:
        raise SystemExit("Provide either an example JSON file path or --json '{...}'")

    canonical = validate_payload(raw)
    tid = canonical["templateId"]
    cls_name = TEMPLATE_CLASS_MAP[tid]
    h = payload_hash(canonical)
    slug = validate_slug(f"{tid}-{h}")

    CACHE_ROOT.mkdir(parents=True, exist_ok=True)
    BUILD_ROOT.mkdir(parents=True, exist_ok=True)

    out_mp4 = CACHE_ROOT / f"{slug}.mp4"
    out_png = CACHE_ROOT / f"{slug}.png"
    out_meta = CACHE_ROOT / f"{slug}.json"

    cache_hit = (
        not args.force
        and out_meta.exists()
        and ((args.format == "png" and out_png.exists()) or (args.format == "mp4" and out_mp4.exists() and out_png.exists()))
    )

    if cache_hit:
        out_meta.touch()
        meta = json.loads(out_meta.read_text(encoding="utf-8"))
        meta["cacheHit"] = True
        print(json.dumps(meta, indent=2))
        return

    params_file = BUILD_ROOT / f"{slug}.params.json"
    meta_tmp = BUILD_ROOT / f"{slug}.computed.json"
    params_file.write_text(json.dumps(canonical, indent=2) + "\n", encoding="utf-8")

    in_container_params = f"/manim/{params_file.relative_to(REPO_ROOT)}"
    in_container_meta = f"/manim/{meta_tmp.relative_to(REPO_ROOT)}"
    extra_env = {
        "VITRUVIAN_PARAMS_FILE": in_container_params if shutil.which("docker") else str(params_file),
        "VITRUVIAN_META_OUT": in_container_meta if shutil.which("docker") else str(meta_tmp),
    }

    manim_args = [
        "manim",
        f"-q{args.quality}",
        "--media_dir", "visuals/.build/templates/media",
        "--output_file", slug,
    ]
    if args.format == "png":
        manim_args.append("-s")
    manim_args.extend(["visuals/templates/scenes.py", cls_name])

    run_manim_cmd(manim_args, extra_env, timeout_sec=args.timeout)

    if args.format == "png":
        matches = list((BUILD_ROOT / "media" / "images").rglob(f"{slug}*.png"))
        if not matches:
            raise RuntimeError(f"Rendered PNG not found for {slug}")
        shutil.copy2(matches[0], out_png)
    else:
        matches = [p for p in (BUILD_ROOT / "media" / "videos").rglob(f"{slug}.mp4") if "partial_movie_files" not in p.parts]
        if not matches:
            raise RuntimeError(f"Rendered MP4 not found for {slug}")
        raw_rel = str(matches[0].relative_to(REPO_ROOT))
        run_manim_cmd(
            [
                "python3", "visuals/postprocess.py",
                slug, raw_rel,
                f"public/visuals/generated/{slug}.mp4",
                f"public/visuals/generated/{slug}.png",
                "99.0",
            ],
            {},
            timeout_sec=30,
        )

    computed = json.loads(meta_tmp.read_text(encoding="utf-8")) if meta_tmp.exists() else {}
    result = {
        "cacheHit": False,
        "slug": slug,
        "templateId": tid,
        "hash": h,
        "format": args.format,
        "videoUrl": f"/visuals/generated/{slug}.mp4" if out_mp4.exists() else None,
        "posterUrl": f"/visuals/generated/{slug}.png" if out_png.exists() else None,
        "params": canonical["params"],
        "computedMath": computed,
    }
    out_meta.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    evict_lru_cache()
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
