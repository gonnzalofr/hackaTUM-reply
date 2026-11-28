"""Post-process rendered Manim MP4 clips using PyAV + Pillow (bundled in Manim v0.19+).

- Remuxes MP4 with `movflags=+faststart` for instant browser scrubbing & streaming.
- Extracts a crisp PNG poster frame at the requested timestamp.
- Updates the scene timing JSON with the real encoded video duration.
"""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import av


def faststart_copy(src: Path, dst: Path) -> float:
    dst.parent.mkdir(parents=True, exist_ok=True)
    duration = 0.0
    try:
        with av.open(str(src)) as inp:
            in_stream = inp.streams.video[0]
            if inp.duration is not None:
                duration = float(inp.duration) / float(av.time_base)
            elif in_stream.duration is not None and in_stream.time_base is not None:
                duration = float(in_stream.duration * in_stream.time_base)

            with av.open(str(dst), mode="w", options={"movflags": "faststart"}) as out:
                out_stream = out.add_stream_from_template(in_stream)
                for packet in inp.demux(in_stream):
                    if packet.dts is None:
                        continue
                    packet.stream = out_stream
                    out.mux(packet)
    except Exception:
        shutil.copy2(src, dst)
        with av.open(str(dst)) as inp:
            if inp.duration is not None:
                duration = float(inp.duration) / float(av.time_base)
    return round(duration, 2)


def extract_poster(video_path: Path, poster_path: Path, target_sec: float) -> None:
    poster_path.parent.mkdir(parents=True, exist_ok=True)
    best_frame = None
    with av.open(str(video_path)) as container:
        stream = container.streams.video[0]
        tb = float(stream.time_base) if stream.time_base is not None else 1.0 / 30.0
        for frame in container.decode(stream):
            best_frame = frame
            pts_sec = float(frame.pts) * tb if frame.pts is not None else 0.0
            if pts_sec >= target_sec:
                break
    if best_frame is None:
        raise RuntimeError(f"No video frames decoded from {video_path}")
    best_frame.to_image().save(str(poster_path), format="PNG", optimize=True)


def main() -> None:
    if len(sys.argv) != 6:
        raise SystemExit(
            "Usage: postprocess.py <scene_id> <raw_mp4> <out_mp4> <out_poster_png> <poster_sec>"
        )
    scene_id, raw_mp4, out_mp4, out_poster, poster_sec_s = sys.argv[1:6]
    src = Path(raw_mp4)
    dst_mp4 = Path(out_mp4)
    dst_png = Path(out_poster)
    poster_sec = float(poster_sec_s)

    duration = faststart_copy(src, dst_mp4)
    extract_poster(dst_mp4, dst_png, min(poster_sec, max(0.5, duration - 0.5)))

    timings_path = Path("visuals/.build/timings") / f"{scene_id}.json"
    if timings_path.exists() and duration > 0:
        data = json.loads(timings_path.read_text(encoding="utf-8"))
        data["durationSec"] = duration
        timings_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")

    size_kb = round(dst_mp4.stat().st_size / 1024, 1)
    print(f"    -> {dst_mp4} ({size_kb} KB, {duration:.2f}s) + {dst_png}")


if __name__ == "__main__":
    main()
